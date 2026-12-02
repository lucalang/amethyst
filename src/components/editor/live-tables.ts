import { redo, undo } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { EditorSelection, StateEffect, StateField, type EditorState, type Extension, type Range } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, runScopeHandlers, type DecorationSet } from "@codemirror/view";
import {
  addColumn,
  addRow,
  cellFromEditable,
  cellToEditable,
  columnAt,
  columnWidths,
  deleteColumn,
  deleteRow,
  emptyTable,
  layoutTable,
  MAX_COLUMN_WIDTH,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  MIN_COLUMN_WIDTH,
  parseTable,
  readWidths,
  splitRow,
  widthsLine,
  type Align,
  type TableModel,
} from "./markdown-tables";

// GFM tables in the editor, edited like a Word table. The document stays Markdown text, but a table always shows as a
// grid: every cell is typed into directly and each keystroke is written back into that cell's Markdown. Tab and the
// arrow keys move between cells, + handles and a right-click menu add and remove rows and columns, and column borders
// drag to resize (widths are kept in a hidden comment above the table, see markdown-tables.ts).

/** A top-level table as whole-line ranges, with its hidden column-widths comment when it has one. */
export type TableRange = { from: number; to: number; startLine: number; endLine: number; widths: { from: number; to: number; values: number[] } | null };

/** The document's top-level tables. (Tables inside quotes or lists stay plain text.) */
export function findTables(state: EditorState): TableRange[] {
  const tables: TableRange[] = [];
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== "Table") return node.name === "Document";
      if (node.node.parent?.name === "Document") {
        const first = state.doc.lineAt(node.from);
        const last = state.doc.lineAt(node.to);
        const above = first.number > 1 ? state.doc.line(first.number - 1) : null;
        const values = above ? readWidths(above.text) : null;
        tables.push({
          from: first.from,
          to: last.to,
          startLine: first.number,
          endLine: last.number,
          widths: above && values ? { from: above.from, to: above.to, values } : null,
        });
      }
      return false;
    },
  });
  return tables;
}

/** Where a table's block starts: its widths comment, or its header row. */
const blockFrom = (table: TableRange) => table.widths?.from ?? table.from;
const linesOf = (state: EditorState, startLine: number, endLine: number) => Array.from({ length: endLine - startLine + 1 }, (_, index) => state.doc.line(startLine + index).text);
const tableAt = (state: EditorState, from: number) => findTables(state).find((table) => table.from === from) ?? null;

/** Whether the table at this range shows as a grid (it parses as a table). */
export function isRenderedTable(state: EditorState, from: number, to: number) {
  return parseTable(linesOf(state, state.doc.lineAt(from).number, state.doc.lineAt(to).number)) !== null;
}

/* ------------------------------------------------------------------------------------------- Active cell */

/** The cell being edited: its table (by the header row's position), row (0 = header) and column. */
export type CellRef = { from: number; row: number; column: number };
export const setActiveCell = StateEffect.define<CellRef | null>();

/** Follows the focused grid cell; moving the caret anywhere in the text clears it. */
export const activeCell = StateField.define<CellRef | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(setActiveCell)) return effect.value;
    if (transaction.selection) return null;
    return value && transaction.docChanged ? { ...value, from: transaction.changes.mapPos(value.from, -1) } : value;
  },
});

/* ------------------------------------------------------------------------------------------- Rendering */

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*\s][^*]*\*)|(\[[^\]]*\]\([^)\s]*\))|(<br\s*\/?>)|\\([|\\`*_~[\]])/gi;

/** A cell's text with the inline Markdown that matters in tables (code, bold, italic, strike, links, line breaks). */
function appendInline(parent: HTMLElement, text: string) {
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) parent.append(text.slice(last, index));
    const [token, code, strong, strike, emphasis, link, lineBreak, escaped] = match;
    if (code) {
      const element = document.createElement("code");
      element.textContent = code.slice(1, -1);
      parent.append(element);
    } else if (strong) {
      const element = document.createElement("strong");
      appendInline(element, strong.slice(2, -2));
      parent.append(element);
    } else if (strike) {
      const element = document.createElement("s");
      appendInline(element, strike.slice(2, -2));
      parent.append(element);
    } else if (emphasis) {
      const element = document.createElement("em");
      appendInline(element, emphasis.slice(1, -1));
      parent.append(element);
    } else if (link) {
      const [, label, url] = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(link) ?? [];
      if (/^(https?:\/\/|mailto:)/i.test(url ?? "")) {
        const element = document.createElement("a");
        element.href = url;
        element.target = "_blank";
        element.rel = "noopener noreferrer";
        element.title = "Ctrl-click to open";
        element.textContent = label || url;
        parent.append(element);
      } else {
        parent.append(token);
      }
    } else if (lineBreak) {
      parent.append(document.createElement("br"));
    } else if (escaped) {
      parent.append(escaped);
    }
    last = index + token.length;
  }
  if (last < text.length) parent.append(text.slice(last));
}

const rowsOf = (model: TableModel) => [model.header, ...model.body];
const cellName = (row: number, column: number) => `${row}:${column}`;
function cellIndex(cell: HTMLElement): [number, number] {
  const [row, column] = (cell.dataset.cell ?? "0:0").split(":").map(Number);
  return [row, column];
}

/** The widget currently drawn by each table block (a block's DOM is kept and patched while its table changes). */
const widgets = new WeakMap<HTMLElement, TableWidget>();
/** The editable cell elements of each table block, [row][column]. */
const grids = new WeakMap<HTMLElement, HTMLElement[][]>();

function makeEditable(element: HTMLElement) {
  try {
    element.contentEditable = "plaintext-only";
  } catch {
    element.contentEditable = "true";
  }
  if (element.contentEditable !== "plaintext-only") element.contentEditable = "true";
}

/** A cell shows its formatting until it is focused; then it holds its Markdown as plain, typeable text. */
function showFormatted(cell: HTMLElement, markdown: string) {
  if (cell.dataset.md === markdown && cell.dataset.raw !== "1") return;
  cell.replaceChildren();
  appendInline(cell, markdown);
  cell.dataset.md = markdown;
  delete cell.dataset.raw;
}

function showEditable(cell: HTMLElement, markdown: string) {
  if (cell.dataset.raw === "1") return;
  const editable = cellToEditable(markdown);
  const plain = [...cell.childNodes].every((node) => node.nodeType === Node.TEXT_NODE);
  cell.dataset.raw = "1";
  // Plain text looks the same both ways: keep the nodes, so the caret stays where the click put it.
  if (plain && cell.textContent === editable) return;
  cell.textContent = editable;
  placeCaret(cell, "end");
}

/** What a cell holds as Markdown: its typed text, trailing line breaks and outer spaces dropped. */
const typedMarkdown = (cell: HTMLElement) => cellFromEditable((cell.textContent ?? "").trim()).trim();

function placeCaret(cell: HTMLElement, at: "start" | "end" | "all") {
  const selection = cell.ownerDocument.getSelection();
  if (!selection) return;
  const range = cell.ownerDocument.createRange();
  range.selectNodeContents(cell);
  if (at !== "all") range.collapse(at === "start");
  selection.removeAllRanges();
  selection.addRange(range);
}

class TableWidget extends WidgetType {
  private readonly key: string;
  constructor(
    readonly model: TableModel,
    /** Where the table's header row starts in the document. */
    readonly from: number,
    readonly widths: number[] | null,
  ) {
    super();
    this.key = JSON.stringify([model, from, widths]);
  }
  eq(other: TableWidget) {
    return other.key === this.key;
  }
  get estimatedHeight() {
    return (this.model.body.length + 1) * 38 + 40;
  }
  toDOM(view: EditorView) {
    const block = document.createElement("div");
    block.className = "cm-md-table-block";
    block.contentEditable = "false";
    const wrap = document.createElement("div");
    wrap.className = "cm-md-table-wrap";
    const table = document.createElement("table");
    table.className = "cm-md-table";
    wrap.append(table);
    const addRowButton = handle("row", "Insert row");
    const addColumnButton = handle("column", "Insert column");
    block.append(wrap, addRowButton, addColumnButton);
    widgets.set(block, this);
    this.draw(block, null);
    wire(block, view);
    return block;
  }
  updateDOM(dom: HTMLElement) {
    const previous = widgets.get(dom) ?? null;
    widgets.set(dom, this);
    this.draw(dom, previous);
    return true;
  }
  /** Builds the grid (or, when only cell text changed, patches it without touching the cell being typed in). */
  private draw(block: HTMLElement, previous: TableWidget | null) {
    block.dataset.from = String(this.from);
    const table = block.querySelector("table")!;
    const rows = rowsOf(this.model);
    const columns = this.model.align.length;
    let grid = grids.get(block);
    if (!grid || !previous || previous.model.align.length !== columns || previous.model.body.length !== this.model.body.length) {
      grid = [];
      const colgroup = document.createElement("colgroup");
      for (let column = 0; column < columns; column += 1) colgroup.append(document.createElement("col"));
      const head = document.createElement("thead");
      const body = document.createElement("tbody");
      rows.forEach((_, row) => {
        const tr = document.createElement("tr");
        const line: HTMLElement[] = [];
        for (let column = 0; column < columns; column += 1) {
          const cell = document.createElement(row === 0 ? "th" : "td") as HTMLTableCellElement;
          if (row === 0) cell.scope = "col";
          const edit = document.createElement("div");
          edit.className = "cm-md-cell";
          edit.dataset.cell = cellName(row, column);
          edit.spellcheck = true;
          makeEditable(edit);
          cell.append(edit);
          if (row === 0) {
            const grip = document.createElement("span");
            grip.className = "cm-md-table-resize";
            grip.dataset.column = String(column);
            grip.title = "Drag to resize · double-click to fit";
            cell.append(grip);
          }
          tr.append(cell);
          line.push(edit);
        }
        (row === 0 ? head : body).append(tr);
        grid!.push(line);
      });
      table.replaceChildren(colgroup, head, body);
      grids.set(block, grid);
    }
    const focused = block.ownerDocument.activeElement;
    rows.forEach((cells, row) =>
      cells.forEach((markdown, column) => {
        const cell = grid![row][column];
        const align = this.model.align[column];
        (cell.parentElement as HTMLElement).style.textAlign = align === "none" ? "" : align;
        if (cell !== focused) showFormatted(cell, markdown);
        else if (typedMarkdown(cell) !== markdown) {
          // Changed from outside the cell (undo, redo): show the new text.
          delete cell.dataset.raw;
          showEditable(cell, markdown);
        }
      }),
    );
    const widths = columnWidths(this.widths, columns);
    table.querySelectorAll("col").forEach((col, column) => {
      col.style.width = widths ? `${widths[column]}px` : "";
    });
    table.classList.toggle("is-sized", widths !== null);
    table.style.width = widths ? `${widths.reduce((sum, width) => sum + width, 0)}px` : "";
  }
  ignoreEvent() {
    return true;
  }
  destroy() {
    closeMenu();
  }
}

function handle(kind: "row" | "column", label: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cm-md-table-add";
  button.dataset.kind = kind;
  button.tabIndex = -1;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.textContent = "+";
  return button;
}

function widgetFor(state: EditorState, table: TableRange): TableWidget | null {
  const model = parseTable(linesOf(state, table.startLine, table.endLine));
  return model ? new TableWidget(model, table.from, table.widths?.values ?? null) : null;
}

const PIPE = Decoration.mark({ class: "cm-md-table-pipe" });
const LINE = Decoration.line({ class: "cm-md-table-line cm-md-table-row" });
const TAIL_LINE = Decoration.line({ class: "cm-md-table-line cm-md-table-row cm-md-table-tail" });
const HEAD_LINE = Decoration.line({ class: "cm-md-table-line cm-md-table-head" });
const SEPARATOR_LINE = Decoration.line({ class: "cm-md-table-line cm-md-table-sep" });

function build(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = [];
  for (const table of findTables(state)) {
    const widget = widgetFor(state, table);
    if (widget) {
      decorations.push(Decoration.replace({ widget, block: true }).range(blockFrom(table), table.to));
      continue;
    }
    // Not a well-formed table: aligned, editable text.
    for (let number = table.startLine; number <= table.endLine; number += 1) {
      const line = state.doc.line(number);
      decorations.push((number === table.startLine ? HEAD_LINE : number === table.startLine + 1 ? SEPARATOR_LINE : number === table.endLine ? TAIL_LINE : LINE).range(line.from));
      for (let i = 0; i < line.text.length; i += 1) {
        if (line.text[i] === "\\") i += 1;
        else if (line.text[i] === "|") decorations.push(PIPE.range(line.from + i, line.from + i + 1));
      }
    }
  }
  return Decoration.set(decorations, true);
}

const tableDecorations = StateField.define<DecorationSet>({
  create: build,
  update(value, transaction) {
    if (transaction.docChanged || syntaxTree(transaction.state) !== syntaxTree(transaction.startState)) return build(transaction.state);
    return value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export const liveTables: Extension = [activeCell, tableDecorations];

/* ------------------------------------------------------------------------------------------- Grid events */

function focusCell(view: EditorView, from: number, row: number, column: number, at: "start" | "end" | "all" = "all") {
  const block = (view.dom as HTMLElement | undefined)?.querySelector<HTMLElement>(`.cm-md-table-block[data-from="${from}"]`);
  const cell = block ? grids.get(block)?.[row]?.[column] : undefined;
  const widget = block ? widgets.get(block) : undefined;
  if (!cell || !widget) return false;
  cell.focus({ preventScroll: true });
  showEditable(cell, rowsOf(widget.model)[row][column]);
  placeCaret(cell, at);
  cell.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

/** Writes what was typed into one cell back into that cell's Markdown. */
function writeCell(view: EditorView, block: HTMLElement, cell: HTMLElement) {
  const widget = widgets.get(block);
  const table = widget && tableAt(view.state, widget.from);
  if (!widget || !table) return;
  const [row, column] = cellIndex(cell);
  const text = typedMarkdown(cell);
  const number = table.startLine + (row === 0 ? 0 : row + 1);
  if (number > table.endLine) return;
  const line = view.state.doc.line(number);
  const target = splitRow(line.text)[column];
  let changes;
  if (target) {
    let insert = text;
    if (insert && line.text[target.from - 1] === "|") insert = ` ${insert}`;
    if (insert && line.text[target.to] === "|") insert = `${insert} `;
    changes = { from: line.from + target.from, to: line.from + target.to, insert };
  } else {
    // A short row (fewer cells than the header): lay the whole table out again.
    const model = parseTable(linesOf(view.state, table.startLine, table.endLine));
    if (!model) return;
    rowsOf(model)[row][column] = text;
    changes = { from: table.from, to: table.to, insert: layoutTable(model).lines.join("\n") };
  }
  view.dispatch({ changes, effects: setActiveCell.of({ from: table.from, row, column }), userEvent: "input.type" });
}

/** Leaves the grid for the text just before or after the table (adding an empty line when there is none). */
function leaveTable(view: EditorView, from: number, side: "before" | "after") {
  const table = tableAt(view.state, from);
  if (!table) return;
  const { doc } = view.state;
  if (side === "before") {
    const start = blockFrom(table);
    if (start === 0) view.dispatch({ changes: { from: 0, insert: "\n" }, selection: EditorSelection.cursor(0), effects: setActiveCell.of(null), scrollIntoView: true });
    else view.dispatch({ selection: EditorSelection.cursor(start - 1), effects: setActiveCell.of(null), scrollIntoView: true });
  } else if (table.to >= doc.length) {
    view.dispatch({ changes: { from: doc.length, insert: "\n" }, selection: EditorSelection.cursor(doc.length + 1), effects: setActiveCell.of(null), scrollIntoView: true });
  } else {
    view.dispatch({ selection: EditorSelection.cursor(table.to + 1), effects: setActiveCell.of(null), scrollIntoView: true });
  }
  view.focus();
}

/** Whether the caret sits on the first (or last) visual line of a cell. */
function caretOnEdgeLine(cell: HTMLElement, edge: "first" | "last") {
  const selection = cell.ownerDocument.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return false;
  const range = selection.getRangeAt(0);
  const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
  if (!rect || (rect.top === 0 && rect.bottom === 0)) return true;
  const box = cell.getBoundingClientRect();
  const lineHeight = Number.parseFloat(getComputedStyle(cell).lineHeight) || 20;
  return edge === "first" ? rect.top - box.top < lineHeight * 0.75 : box.bottom - rect.bottom < lineHeight * 0.75;
}

function caretOffsets(cell: HTMLElement) {
  const selection = cell.ownerDocument.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!cell.contains(range.startContainer)) return null;
  const measure = (node: Node, offset: number) => {
    const before = cell.ownerDocument.createRange();
    before.selectNodeContents(cell);
    before.setEnd(node, offset);
    return before.toString().length;
  };
  return { start: measure(range.startContainer, range.startOffset), end: measure(range.endContainer, range.endOffset) };
}

/**
 * Inserts plain text at the caret, then fires `input` (which writes the cell). Done by hand rather than through the
 * browser: its line breaks are <br> elements, and a cell's text must stay plain "\n" characters.
 */
function insertText(cell: HTMLElement, text: string) {
  const selection = cell.ownerDocument.getSelection();
  if (!selection?.rangeCount || !cell.contains(selection.getRangeAt(0).startContainer)) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const node = cell.ownerDocument.createTextNode(text);
  range.insertNode(node);
  // A line break at the very end needs one more to show its empty line; trailing breaks aren't saved (typedMarkdown).
  const after = cell.ownerDocument.createRange();
  after.selectNodeContents(cell);
  after.setStartAfter(node);
  if (text.endsWith("\n") && after.toString() === "") node.after(cell.ownerDocument.createTextNode("\n"));
  range.setStartAfter(node);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  cell.normalize();
  cell.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

/** Ctrl/Cmd-B and -I inside a cell: wrap (or unwrap) the selected text. */
function toggleCellInline(cell: HTMLElement, marker: string) {
  const offsets = caretOffsets(cell);
  if (!offsets) return;
  const text = cell.textContent ?? "";
  const { start, end } = offsets;
  const wrapped = text.slice(start - marker.length, start) === marker && text.slice(end, end + marker.length) === marker;
  const next = wrapped
    ? text.slice(0, start - marker.length) + text.slice(start, end) + text.slice(end + marker.length)
    : text.slice(0, start) + marker + text.slice(start, end) + marker + text.slice(end);
  cell.textContent = next;
  const shift = wrapped ? -marker.length : marker.length;
  const node = cell.firstChild ?? cell;
  const range = cell.ownerDocument.createRange();
  range.setStart(node, Math.max(0, start + shift));
  range.setEnd(node, Math.max(0, end + shift));
  const selection = cell.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  cell.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

/** Makes this cell the active one, so the table commands act on it. */
function activate(view: EditorView, from: number, row: number, column: number) {
  const current = view.state.field(activeCell, false);
  if (current && current.from === from && current.row === row && current.column === column) return;
  view.dispatch({ effects: setActiveCell.of({ from, row, column }) });
}

function onKeyDown(view: EditorView, block: HTMLElement, cell: HTMLElement, event: KeyboardEvent) {
  const widget = widgets.get(block);
  if (!widget) return;
  const [row, column] = cellIndex(cell);
  const lastRow = widget.model.body.length;
  const lastColumn = widget.model.align.length - 1;
  const mod = event.metaKey || event.ctrlKey;
  const plain = !mod && !event.altKey && !event.shiftKey;
  const take = () => {
    event.preventDefault();
    event.stopPropagation();
  };
  const key = event.key.toLowerCase();
  if (event.key === "Tab" && !mod && !event.altKey) {
    take();
    activate(view, widget.from, row, column);
    tableTab(view, event.shiftKey);
  } else if (event.key === "Enter" && !mod && !event.altKey) {
    take();
    insertText(cell, "\n");
  } else if (event.key === "Escape") {
    take();
    leaveTable(view, widget.from, "after");
  } else if (event.key === "ArrowUp" && plain && caretOnEdgeLine(cell, "first")) {
    take();
    if (row > 0) focusCell(view, widget.from, row - 1, column, "end");
    else leaveTable(view, widget.from, "before");
  } else if (event.key === "ArrowDown" && plain && caretOnEdgeLine(cell, "last")) {
    take();
    if (row < lastRow) focusCell(view, widget.from, row + 1, column, "end");
    else leaveTable(view, widget.from, "after");
  } else if (event.key === "ArrowLeft" && plain && caretOffsets(cell)?.end === 0) {
    take();
    if (column > 0) focusCell(view, widget.from, row, column - 1, "end");
    else if (row > 0) focusCell(view, widget.from, row - 1, lastColumn, "end");
  } else if (event.key === "ArrowRight" && plain && caretOffsets(cell)?.start === (cell.textContent ?? "").length) {
    take();
    if (column < lastColumn) focusCell(view, widget.from, row, column + 1, "start");
    else if (row < lastRow) focusCell(view, widget.from, row + 1, 0, "start");
  } else if (mod && !event.altKey && key === "z") {
    take();
    if (event.shiftKey) redo(view);
    else undo(view);
  } else if (mod && !event.altKey && key === "y") {
    take();
    redo(view);
  } else if (mod && !event.altKey && !event.shiftKey && (key === "b" || key === "i")) {
    take();
    toggleCellInline(cell, key === "b" ? "**" : "*");
  } else if (mod && key === "s") {
    // Saving still works from inside a cell.
    if (runScopeHandlers(view, event, "editor")) take();
  }
}

/* ------------------------------------------------------------------------------------------- Resizing */

function headerWidths(block: HTMLElement) {
  return [...block.querySelectorAll<HTMLElement>("thead th")].map((th) => Math.round(th.getBoundingClientRect().width));
}

function previewWidths(block: HTMLElement, widths: number[]) {
  const table = block.querySelector("table")!;
  table.querySelectorAll("col").forEach((col, column) => {
    col.style.width = `${widths[column]}px`;
  });
  table.classList.add("is-sized");
  table.style.width = `${widths.reduce((sum, width) => sum + width, 0)}px`;
}

function commitWidths(view: EditorView, block: HTMLElement, widths: number[] | null) {
  const widget = widgets.get(block);
  const table = widget && tableAt(view.state, widget.from);
  if (!table) return;
  const insert = widths ? widthsLine(widths) : "";
  let changes;
  let shift;
  if (table.widths) {
    // Removing the comment takes its line break with it.
    changes = widths ? { from: table.widths.from, to: table.widths.to, insert } : { from: table.widths.from, to: table.from };
    shift = widths ? insert.length - (table.widths.to - table.widths.from) : -(table.from - table.widths.from);
  } else if (widths) {
    changes = { from: table.from, insert: `${insert}\n` };
    shift = insert.length + 1;
  } else return;
  const active = view.state.field(activeCell, false);
  view.dispatch({ changes, effects: active && active.from === table.from ? setActiveCell.of({ ...active, from: table.from + shift }) : [], userEvent: "input.format" });
}

function startResize(view: EditorView, block: HTMLElement, grip: HTMLElement, event: PointerEvent) {
  event.preventDefault();
  const column = Number(grip.dataset.column);
  const widths = headerWidths(block);
  const startX = event.clientX;
  const startWidth = widths[column];
  grip.setPointerCapture(event.pointerId);
  block.classList.add("is-resizing");
  previewWidths(block, widths);
  const move = (moveEvent: PointerEvent) => {
    widths[column] = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.round(startWidth + moveEvent.clientX - startX)));
    previewWidths(block, widths);
  };
  const end = () => {
    grip.removeEventListener("pointermove", move);
    grip.removeEventListener("pointerup", end);
    grip.removeEventListener("pointercancel", end);
    block.classList.remove("is-resizing");
    commitWidths(view, block, widths);
  };
  grip.addEventListener("pointermove", move);
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
}

/** Double-click on a border: the column becomes as wide as its longest line (within limits). */
function fitColumn(view: EditorView, block: HTMLElement, column: number) {
  const grid = grids.get(block);
  if (!grid) return;
  const widths = headerWidths(block);
  let widest = 0;
  for (const line of grid) {
    const cell = line[column];
    const holder = cell.parentElement as HTMLElement;
    const probe = document.createElement("span");
    probe.className = "cm-md-table-measure";
    probe.append(...[...cell.childNodes].map((node) => node.cloneNode(true)));
    holder.append(probe);
    widest = Math.max(widest, probe.getBoundingClientRect().width);
    probe.remove();
  }
  const style = getComputedStyle(grid[0][column].parentElement as HTMLElement);
  const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight) + 2;
  widths[column] = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.ceil(widest + padding)));
  commitWidths(view, block, widths);
}

/* ------------------------------------------------------------------------------------------- Context menu */

type MenuItem = { label: string; run: () => void; disabled?: boolean; danger?: boolean } | "separator";
let openMenu: { element: HTMLElement; close: () => void } | null = null;

function closeMenu() {
  openMenu?.close();
}

function showMenu(x: number, y: number, items: MenuItem[], restore: HTMLElement) {
  closeMenu();
  const menu = document.createElement("div");
  menu.className = "cm-md-table-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "Table");
  const buttons: HTMLButtonElement[] = [];
  for (const item of items) {
    if (item === "separator") {
      const rule = document.createElement("div");
      rule.className = "cm-md-table-menu-sep";
      rule.setAttribute("role", "separator");
      menu.append(rule);
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "menuitem");
    button.textContent = item.label;
    button.disabled = Boolean(item.disabled);
    if (item.danger) button.dataset.danger = "true";
    button.addEventListener("click", () => {
      close(false);
      item.run();
    });
    menu.append(button);
    buttons.push(button);
  }
  const onPointer = (event: PointerEvent) => {
    if (!menu.contains(event.target as Node)) close(false);
  };
  const onKey = (event: KeyboardEvent) => {
    const enabled = buttons.filter((button) => !button.disabled);
    const index = enabled.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close(true);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      enabled[(index + step + enabled.length) % enabled.length]?.focus();
    }
  };
  const onScroll = (event: Event) => {
    if (!menu.contains(event.target as Node)) close(false);
  };
  function close(refocus: boolean) {
    if (openMenu?.element !== menu) return;
    openMenu = null;
    menu.remove();
    document.removeEventListener("pointerdown", onPointer, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("blur", onBlur);
    if (refocus) restore.focus({ preventScroll: true });
  }
  const onBlur = () => close(false);
  document.body.append(menu);
  const rect = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("blur", onBlur);
  openMenu = { element: menu, close: () => close(false) };
  buttons.find((button) => !button.disabled)?.focus();
}

function cellMenu(view: EditorView, block: HTMLElement, cell: HTMLElement): MenuItem[] {
  const widget = widgets.get(block)!;
  const [row, column] = cellIndex(cell);
  const columns = widget.model.align.length;
  const rows = widget.model.body.length;
  const on = (command: (view: EditorView) => unknown) => () => {
    activate(view, widget.from, row, column);
    command(view);
  };
  const align = widget.model.align[column];
  const fullRows = rows >= MAX_TABLE_ROWS;
  const fullColumns = columns >= MAX_TABLE_COLUMNS;
  return [
    { label: "Insert row above", run: on((v) => tableAddRow(v, false)), disabled: row === 0 || fullRows },
    { label: "Insert row below", run: on((v) => tableAddRow(v, true)), disabled: fullRows },
    { label: "Insert column left", run: on((v) => tableAddColumn(v, false)), disabled: fullColumns },
    { label: "Insert column right", run: on((v) => tableAddColumn(v, true)), disabled: fullColumns },
    "separator",
    { label: `Align left${align === "left" || align === "none" ? " ✓" : ""}`, run: on((v) => tableAlign(v, "left")) },
    { label: `Align center${align === "center" ? " ✓" : ""}`, run: on((v) => tableAlign(v, "center")) },
    { label: `Align right${align === "right" ? " ✓" : ""}`, run: on((v) => tableAlign(v, "right")) },
    ...(widget.widths ? (["separator", { label: "Reset column widths", run: () => commitWidths(view, block, null) }] as MenuItem[]) : []),
    "separator",
    { label: "Delete row", run: on(tableDeleteRow), disabled: row === 0 || rows <= 1 },
    { label: "Delete column", run: on(tableDeleteColumn), disabled: columns <= 1 },
    { label: "Delete table", run: on(deleteTable), danger: true },
  ];
}

/* ------------------------------------------------------------------------------------------- Wiring */

function placeHandles(block: HTMLElement, target: HTMLElement | null) {
  const cell = target?.closest<HTMLTableCellElement>("th, td");
  if (!cell || !block.contains(cell)) {
    block.removeAttribute("data-hover");
    return;
  }
  const tr = cell.parentElement as HTMLTableRowElement;
  const row = tr.parentElement?.tagName === "THEAD" ? 0 : tr.sectionRowIndex + 1;
  const box = block.getBoundingClientRect();
  const rowBox = tr.getBoundingClientRect();
  const cellBox = cell.getBoundingClientRect();
  const wrapBox = block.querySelector(".cm-md-table-wrap")!.getBoundingClientRect();
  const rowButton = block.querySelector<HTMLElement>('.cm-md-table-add[data-kind="row"]')!;
  const columnButton = block.querySelector<HTMLElement>('.cm-md-table-add[data-kind="column"]')!;
  const rowY = Math.min(rowBox.bottom, wrapBox.bottom) - box.top;
  const columnX = Math.min(cellBox.right, wrapBox.right) - box.left;
  rowButton.style.top = `${rowY}px`;
  rowButton.dataset.row = String(row);
  rowButton.dataset.column = String(cell.cellIndex);
  columnButton.style.left = `${columnX}px`;
  columnButton.dataset.row = String(row);
  columnButton.dataset.column = String(cell.cellIndex);
  block.dataset.hover = "true";
}

function wire(block: HTMLElement, view: EditorView) {
  const cellOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(".cm-md-cell") : null);
  const markdownOf = (cell: HTMLElement) => {
    const widget = widgets.get(block)!;
    const [row, column] = cellIndex(cell);
    return rowsOf(widget.model)[row]?.[column] ?? "";
  };

  block.addEventListener("focusin", (event) => {
    const cell = cellOf(event.target);
    if (!cell) return;
    block.classList.add("is-editing");
    const [row, column] = cellIndex(cell);
    showEditable(cell, markdownOf(cell));
    activate(view, widgets.get(block)!.from, row, column);
  });
  block.addEventListener("focusout", (event) => {
    const cell = cellOf(event.target);
    if (cell) showFormatted(cell, markdownOf(cell));
    if (!block.contains(event.relatedTarget as Node | null)) block.classList.remove("is-editing");
  });
  block.addEventListener("input", (event) => {
    const cell = cellOf(event.target);
    if (cell) writeCell(view, block, cell);
  });
  block.addEventListener("keydown", (event) => {
    const cell = cellOf(event.target);
    if (cell) onKeyDown(view, block, cell, event);
  });
  block.addEventListener("paste", (event) => {
    const cell = cellOf(event.target);
    if (!cell) return;
    event.preventDefault();
    insertText(cell, event.clipboardData?.getData("text/plain") ?? "");
  });
  block.addEventListener("click", (event) => {
    const link = (event.target as Element).closest?.("a");
    if (link && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      window.open(link.href, "_blank", "noopener,noreferrer");
    } else if (link) {
      event.preventDefault();
    }
  });
  block.addEventListener("contextmenu", (event) => {
    const cell = cellOf(event.target) ?? (event.target as Element).closest?.("th, td")?.querySelector<HTMLElement>(".cm-md-cell") ?? null;
    if (!cell) return;
    event.preventDefault();
    if (block.ownerDocument.activeElement !== cell) cell.focus({ preventScroll: true });
    showMenu(event.clientX, event.clientY, cellMenu(view, block, cell), cell);
  });
  block.addEventListener("pointerdown", (event) => {
    const target = event.target as HTMLElement;
    if (target.classList.contains("cm-md-table-resize") && event.button === 0) startResize(view, block, target, event);
    else if (target.classList.contains("cm-md-table-add")) event.preventDefault();
    else if (target.closest("th, td") && !target.closest(".cm-md-cell") && event.button === 0) {
      // A click on a cell's padding goes to the cell, at the end of its text.
      const cell = target.closest("th, td")!.querySelector<HTMLElement>(".cm-md-cell");
      const widget = widgets.get(block);
      if (cell && widget) {
        event.preventDefault();
        const [row, column] = cellIndex(cell);
        focusCell(view, widget.from, row, column, "end");
      }
    }
  });
  block.addEventListener("dblclick", (event) => {
    const target = event.target as HTMLElement;
    if (target.classList.contains("cm-md-table-resize")) {
      event.preventDefault();
      fitColumn(view, block, Number(target.dataset.column));
    }
  });
  block.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest?.<HTMLElement>(".cm-md-table-add");
    const widget = widgets.get(block);
    if (!button || !widget) return;
    activate(view, widget.from, Number(button.dataset.row), Number(button.dataset.column));
    if (button.dataset.kind === "row") tableAddRow(view, true);
    else tableAddColumn(view, true);
  });
  block.addEventListener("pointermove", (event) => {
    if (!block.classList.contains("is-resizing") && !(event.target as HTMLElement).classList.contains("cm-md-table-add")) placeHandles(block, event.target as HTMLElement);
  });
  block.addEventListener("pointerleave", () => block.removeAttribute("data-hover"));
  block.querySelector(".cm-md-table-wrap")!.addEventListener("scroll", () => block.removeAttribute("data-hover"), { passive: true });
}

/* ------------------------------------------------------------------------------------------- Commands */

type Context = { table: TableRange; model: TableModel; /** 0 = header, then body rows. */ row: number; column: number };

function contextAt(state: EditorState): Context | null {
  const active = state.field(activeCell, false);
  let table: TableRange | null | undefined;
  let row: number;
  let column: number;
  if (active === undefined) {
    // Without the grid (plain editor states): the table and cell around the caret.
    const head = state.selection.main.head;
    table = findTables(state).find((candidate) => head >= candidate.from && head <= candidate.to);
    if (!table) return null;
    const line = state.doc.lineAt(head);
    const lineIndex = line.number - table.startLine;
    row = lineIndex <= 1 ? 0 : lineIndex - 1;
    column = columnAt(line.text, head - line.from, Number.MAX_SAFE_INTEGER);
  } else {
    if (!active) return null;
    table = tableAt(state, active.from);
    row = active.row;
    column = active.column;
  }
  if (!table) return null;
  const model = parseTable(linesOf(state, table.startLine, table.endLine));
  if (!model) return null;
  return { table, model, row: Math.min(row, model.body.length), column: Math.min(column, model.align.length - 1) };
}

export const inTable = (state: EditorState) => contextAt(state) !== null;

const hasGrid = (view: EditorView) => view.state.field(activeCell, false) !== undefined;

/**
 * Rewrites the table (and its widths comment) and moves to a cell, its text selected so typing replaces it. In the
 * grid the cell gets focus; in a plain editor state the caret selects the cell's text.
 */
function apply(view: EditorView, context: Context, model: TableModel, row: number, column: number, widths: number[] | null = context.table.widths?.values ?? null) {
  const { lines, cells } = layoutTable(model);
  const sized = columnWidths(widths, model.align.length);
  const head = sized ? `${widthsLine(sized)}\n` : "";
  const start = blockFrom(context.table);
  const from = start + head.length;
  const targetRow = Math.min(row, cells.length - 1);
  const targetColumn = Math.min(column, model.align.length - 1);
  const at = cells[targetRow][targetColumn];
  const grid = hasGrid(view);
  view.dispatch({
    changes: { from: start, to: context.table.to, insert: head + lines.join("\n") },
    effects: grid ? setActiveCell.of({ from, row: targetRow, column: targetColumn }) : [],
    selection: grid ? undefined : at.from === at.to ? EditorSelection.cursor(from + at.from) : EditorSelection.range(from + at.from, from + at.to),
    userEvent: "input.format",
    scrollIntoView: !grid,
  });
  if (!grid || !focusCell(view, from, targetRow, targetColumn)) view.focus();
  return true;
}

/** Moves to another cell without changing the table (falls back to rewriting it in a plain editor state). */
function goTo(view: EditorView, context: Context, row: number, column: number) {
  if (hasGrid(view) && focusCell(view, context.table.from, row, column)) {
    view.dispatch({ effects: setActiveCell.of({ from: context.table.from, row, column }) });
    return true;
  }
  return apply(view, context, context.model, row, column);
}

/** Inserts a table of `rows` rows (including the header) and `columns` columns at the caret, on its own lines. */
export function insertTable(view: EditorView, rows: number, columns: number): boolean {
  const { state } = view;
  const model = emptyTable(Math.min(rows, MAX_TABLE_ROWS), Math.min(columns, MAX_TABLE_COLUMNS));
  const { lines, cells } = layoutTable(model);
  const head = state.selection.main.head;
  const line = state.doc.lineAt(head);
  const filled = line.text.trim() !== "";
  const nextFilled = line.number < state.doc.lines && state.doc.line(line.number + 1).text.trim() !== "";
  const previousFilled = line.number > 1 && state.doc.line(line.number - 1).text.trim() !== "";
  const at = filled ? line.to : line.from;
  const prefix = filled ? "\n\n" : previousFilled ? "\n" : "";
  // The table needs a blank line after it, or the next line would read as one more row.
  const suffix = nextFilled ? "\n" : "";
  const first = cells[0][0];
  const from = at + prefix.length;
  const grid = hasGrid(view);
  view.dispatch({
    changes: { from: at, to: filled ? at : line.to, insert: `${prefix}${lines.join("\n")}${suffix}` },
    selection: grid ? undefined : EditorSelection.range(from + first.from, from + first.to),
    effects: grid ? setActiveCell.of({ from, row: 0, column: 0 }) : [],
    userEvent: "input.format",
    scrollIntoView: true,
  });
  if (!grid || !focusCell(view, from, 0, 0)) view.focus();
  return true;
}

/** Tab / Shift-Tab: the next or previous cell; Tab in the last cell adds a row. False outside a table. */
export function tableTab(view: EditorView, backward: boolean): boolean {
  const context = contextAt(view.state);
  if (!context) return false;
  const { model, row, column } = context;
  const columns = model.align.length;
  if (backward) {
    if (column > 0) return goTo(view, context, row, column - 1);
    if (row > 0) return goTo(view, context, row - 1, columns - 1);
    return goTo(view, context, 0, 0);
  }
  if (column < columns - 1) return goTo(view, context, row, column + 1);
  if (row < model.body.length) return goTo(view, context, row + 1, 0);
  return model.body.length >= MAX_TABLE_ROWS ? goTo(view, context, row, column) : apply(view, context, addRow(model, model.body.length), row + 1, 0);
}

/** Enter in a plain editor state: the same column one row down (a new row after the last). False outside a table. */
export function tableEnter(view: EditorView): boolean {
  if (hasGrid(view)) return false;
  const context = contextAt(view.state);
  if (!context) return false;
  const { model, row, column } = context;
  if (row < model.body.length) return apply(view, context, model, row + 1, column);
  return model.body.length >= MAX_TABLE_ROWS ? apply(view, context, model, row, column) : apply(view, context, addRow(model, model.body.length), row + 1, column);
}

/** Arrow up / down in the text: step into a table the caret would otherwise jump over. */
export function tableArrow(view: EditorView, forward: boolean): boolean {
  const range = view.state.selection.main;
  if (!range.empty || !hasGrid(view)) return false;
  const moved = view.moveVertically(range, forward);
  const table = findTables(view.state).find((candidate) =>
    forward ? range.head < blockFrom(candidate) && moved.head >= blockFrom(candidate) : range.head > candidate.to && moved.head <= candidate.to,
  );
  const model = table && parseTable(linesOf(view.state, table.startLine, table.endLine));
  if (!table || !model) return false;
  const row = forward ? 0 : model.body.length;
  if (!focusCell(view, table.from, row, 0, forward ? "start" : "end")) return false;
  view.dispatch({ effects: setActiveCell.of({ from: table.from, row, column: 0 }) });
  return true;
}

export function tableAddRow(view: EditorView, below: boolean): boolean {
  const context = contextAt(view.state);
  if (!context || context.model.body.length >= MAX_TABLE_ROWS) return false;
  const { model, row, column } = context;
  // Above the header isn't possible: a row "above" it goes first in the body.
  const index = below ? row : Math.max(row - 1, 0);
  return apply(view, context, addRow(model, index), index + 1, column);
}

export function tableAddColumn(view: EditorView, right: boolean): boolean {
  const context = contextAt(view.state);
  if (!context || context.model.align.length >= MAX_TABLE_COLUMNS) return false;
  const { model, row, column } = context;
  const index = right ? column + 1 : column;
  const widths = columnWidths(context.table.widths?.values ?? null, model.align.length);
  return apply(view, context, addColumn(model, index), row, index, widths ? [...widths.slice(0, index), 160, ...widths.slice(index)] : null);
}

export function tableDeleteRow(view: EditorView): boolean {
  const context = contextAt(view.state);
  if (!context || context.row === 0 || context.model.body.length <= 1) return false;
  const next = deleteRow(context.model, context.row - 1);
  return apply(view, context, next, Math.min(context.row, next.body.length), context.column);
}

export function tableDeleteColumn(view: EditorView): boolean {
  const context = contextAt(view.state);
  if (!context || context.model.align.length <= 1) return false;
  const next = deleteColumn(context.model, context.column);
  const widths = columnWidths(context.table.widths?.values ?? null, context.model.align.length);
  return apply(view, context, next, context.row, Math.min(context.column, next.align.length - 1), widths ? widths.filter((_, index) => index !== context.column) : null);
}

/** Sets the alignment of the current column. */
export function tableAlign(view: EditorView, align: Align): boolean {
  const context = contextAt(view.state);
  if (!context) return false;
  const next = { ...context.model, align: context.model.align.map((value, index) => (index === context.column ? align : value)) };
  return apply(view, context, next, context.row, context.column);
}

export function deleteTable(view: EditorView): boolean {
  const context = contextAt(view.state);
  if (!context) return false;
  const { doc } = view.state;
  const start = blockFrom(context.table);
  // Take one of the line breaks with it so no gap is left behind.
  const from = start > 0 ? start - 1 : start;
  const to = start > 0 ? context.table.to : Math.min(context.table.to + 1, doc.length);
  view.dispatch({ changes: { from, to }, selection: EditorSelection.cursor(from), effects: setActiveCell.of(null), userEvent: "delete" });
  view.focus();
  return true;
}
