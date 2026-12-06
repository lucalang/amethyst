"use client";

import { autocompletion, type Completion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { SyntaxNode } from "@lezer/common";
import { EditorState, Prec, StateEffect, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, keymap, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { findLinks, linkKey, resolveLink, type LinkTarget } from "@/lib/note-links";

export type WikiLinkConfig = {
  targets: () => readonly LinkTarget[];
  /** Open what a link points to (`resolved` is null when nothing has that name yet). */
  follow: (target: string, resolved: LinkTarget | null, newTab: boolean) => void;
};

/** Dispatch after the targets change so links restyle (resolved or not). */
export const linkTargetsChanged = StateEffect.define<null>();

const KIND_LABEL: Record<LinkTarget["kind"], string> = { note: "Note here", quick_note: "Quick note", entry: "Entry", entry_note: "Note" };

function inCode(state: EditorState, pos: number): boolean {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, 1); node; node = node.parent) {
    if (node.name === "InlineCode" || node.name === "FencedCode" || node.name === "CodeBlock") return true;
  }
  return false;
}

class LinkWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly target: string,
    readonly resolved: LinkTarget | null,
    readonly config: () => WikiLinkConfig | null,
  ) {
    super();
  }
  eq(other: LinkWidget) {
    return other.text === this.text && other.target === this.target && other.resolved?.id === this.resolved?.id;
  }
  toDOM() {
    const link = document.createElement("a");
    link.className = this.resolved ? "cm-wikilink" : "cm-wikilink cm-wikilink-missing";
    link.textContent = this.text;
    if (this.resolved) link.href = this.resolved.href;
    link.title = this.resolved
      ? this.resolved.kind === "entry_note"
        ? `Note in ${this.resolved.detail ?? "another entry"}`
        : `${KIND_LABEL[this.resolved.kind]}${this.resolved.detail && this.resolved.kind === "entry" ? ` in ${this.resolved.detail}` : ""}: ${this.resolved.name}`
      : `No note called “${this.target}” yet`;
    link.addEventListener("mousedown", (event) => event.preventDefault());
    link.addEventListener("click", (event) => {
      event.preventDefault();
      this.config()?.follow(this.target, this.resolved, event.ctrlKey || event.metaKey || event.button === 1);
    });
    return link;
  }
  ignoreEvent() {
    return true;
  }
}

function build(view: EditorView, config: () => WikiLinkConfig | null): DecorationSet {
  const current = config();
  if (!current) return Decoration.none;
  const targets = current.targets();
  const { state } = view;
  const active = new Set<number>();
  for (const range of state.selection.ranges) {
    for (let line = state.doc.lineAt(range.from).number; line <= state.doc.lineAt(range.to).number; line++) active.add(line);
  }
  const ranges: Range<Decoration>[] = [];
  for (const visible of view.visibleRanges) {
    const from = state.doc.lineAt(visible.from).from;
    const to = state.doc.lineAt(visible.to).to;
    for (const link of findLinks(state.sliceDoc(from, to))) {
      const start = from + link.from;
      const end = from + link.to;
      if (inCode(state, start)) continue;
      const resolved = resolveLink(link.target, targets);
      const onActiveLine = active.has(state.doc.lineAt(start).number) || active.has(state.doc.lineAt(end).number);
      ranges.push(
        onActiveLine
          ? Decoration.mark({ class: resolved ? "cm-wikilink-source" : "cm-wikilink-source cm-wikilink-missing" }).range(start, end)
          : Decoration.replace({ widget: new LinkWidget(link.label ?? link.target, link.target, resolved, config) }).range(start, end),
      );
    }
  }
  return Decoration.set(ranges, true);
}

function linkAt(state: EditorState, pos: number) {
  const line = state.doc.lineAt(pos);
  return findLinks(line.text).find((link) => line.from + link.from <= pos && pos <= line.from + link.to) ?? null;
}

function follow(view: EditorView, pos: number, newTab: boolean, config: () => WikiLinkConfig | null): boolean {
  const current = config();
  const link = current ? linkAt(view.state, pos) : null;
  if (!current || !link || inCode(view.state, pos)) return false;
  current.follow(link.target, resolveLink(link.target, current.targets()), newTab);
  return true;
}

function completions(config: () => WikiLinkConfig | null) {
  return (context: CompletionContext): CompletionResult | null => {
    const before = context.matchBefore(/\[\[[^[\]|#\n]*$/);
    if (!before || context.state.sliceDoc(before.from - 1, before.from) === "!") return null;
    const current = config();
    if (!current) return null;
    const seen = new Set<string>();
    const options: Completion[] = [];
    // Notes of this entry first, then quick notes, entries and other entries' notes: the order links resolve in.
    for (const kind of ["note", "quick_note", "entry", "entry_note"] as const) {
      for (const target of current.targets()) {
        const key = linkKey(target.name);
        if (target.kind !== kind || target.unlisted || seen.has(key) || /[[\]|\n]/.test(target.name)) continue;
        seen.add(key);
        options.push({
          label: target.name,
          detail: target.kind === "entry" ? target.detail : target.kind === "entry_note" ? "Note" : KIND_LABEL[target.kind],
          type: target.kind === "entry" ? "class" : "text",
          boost: kind === "note" ? 3 : kind === "quick_note" ? 2 : kind === "entry" ? 1 : 0,
          apply: (view, _completion, from, to) => {
            const closed = view.state.sliceDoc(to, to + 2) === "]]";
            const insert = closed ? target.name : `${target.name}]]`;
            view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + target.name.length + 2 }, userEvent: "input.complete" });
          },
        });
      }
    }
    return { from: before.from + 2, options, validFor: /^[^[\]|#\n]*$/ };
  };
}

/**
 * [[Links]] between notes: shown as links away from the caret line, followed with a click
 * (Ctrl/⌘+click on the caret line, or Ctrl/⌘+Enter), with suggestions while typing after [[.
 */
export function wikiLinks(config: () => WikiLinkConfig | null) {
  return [
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet;
        constructor(view: EditorView) {
          this.decorations = build(view, config);
        }
        update(update: ViewUpdate) {
          if (
            update.docChanged ||
            update.viewportChanged ||
            update.selectionSet ||
            update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(linkTargetsChanged)))
          ) {
            this.decorations = build(update.view, config);
          }
        }
      },
      { decorations: (plugin) => plugin.decorations },
    ),
    EditorView.domEventHandlers({
      mousedown(event, view) {
        if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return false;
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
        if (pos === null || !follow(view, pos, false, config)) return false;
        event.preventDefault();
        return true;
      },
    }),
    Prec.high(keymap.of([{ key: "Mod-Enter", run: (view) => follow(view, view.state.selection.main.head, false, config) }])),
    autocompletion({ override: [completions(config)], icons: false, activateOnTyping: true }),
  ];
}
