import { entrySchema, issueText, type ExportEntry } from "./format";

/** Read CSV text (RFC 4180: quoted fields, doubled quotes, line breaks inside quotes). Comma or semicolon separated. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.slice(0, source.search(/\r?\n|$/));
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else quoted = false;
      } else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

/** One CSV cell. Text that a spreadsheet would run as a formula is prefixed so it stays text. */
function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",;\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV text with a header row, Excel-friendly (BOM, CRLF). */
export function toCsv(header: string[], rows: unknown[][]): string {
  return `\uFEFF${[header, ...rows].map((cells) => cells.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** Recognised column names (lower case) for each entry field; anything else is ignored. */
const COLUMNS: Record<string, readonly string[]> = {
  title: ["title", "name", "entry"],
  labels: ["labels", "label", "tags", "tag", "categories"],
  platform: ["platform", "system"],
  releaseDate: ["release date", "release", "released", "release_date"],
  coverUrl: ["cover url", "cover", "image", "cover_url", "artwork"],
  bannerUrl: ["banner url", "banner", "banner_url"],
  createdAt: ["added", "created", "created at", "date added"],
  pinned: ["pinned", "pin"],
  notes: ["notes", "note", "description", "comment"],
};

export type CsvEntries = { entries: ExportEntry[]; problems: string[]; columns: string[]; rows: number };

const yes = (value: string) => /^(1|true|yes|y|x|✓|pinned)$/i.test(value.trim());

/**
 * Turn CSV rows into entries; rows that can't be used are listed in `problems` (with their row
 * number). Image links into this Amethyst (`origin`) become its own upload paths again.
 */
export function csvToEntries(text: string, origin?: string): CsvEntries {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error("The file needs a header row and at least one row of entries.");
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const at = (field: string) => header.findIndex((name) => COLUMNS[field].includes(name));
  const index = Object.fromEntries(Object.keys(COLUMNS).map((field) => [field, at(field)])) as Record<keyof typeof COLUMNS, number>;
  if (index.title < 0) throw new Error("No Title column found. Name the column with the entry names “Title”.");
  const columns = Object.entries(index).filter(([, position]) => position >= 0).map(([field]) => field);

  const entries: ExportEntry[] = [];
  const problems: string[] = [];
  rows.slice(1).forEach((cells, offset) => {
    const cell = (field: keyof typeof COLUMNS) => (index[field] >= 0 ? (cells[index[field]] ?? "").trim() : "");
    const notes = cell("notes");
    const own = (url: string) => (origin && url.startsWith(`${origin}/api/attachments/`) ? url.slice(origin.length) : url);
    const added = cell("createdAt");
    const addedDate = added && !Number.isNaN(Date.parse(added)) ? new Date(added).toISOString() : null;
    const parsed = entrySchema.safeParse({
      title: cell("title"),
      labels: cell("labels") ? cell("labels").split(/\s*[;|]\s*|\s*,\s*/).filter(Boolean) : [],
      platform: cell("platform") || null,
      releaseDate: cell("releaseDate") ? cell("releaseDate").slice(0, 10) : null,
      coverUrl: own(cell("coverUrl")) || null,
      bannerUrl: own(cell("bannerUrl")) || null,
      createdAt: addedDate,
      pinned: yes(cell("pinned")),
      workspace: notes ? [{ kind: "note", name: "Notes", content: notes }] : [],
    });
    const row = offset + 2;
    if (parsed.success) entries.push(parsed.data);
    else {
      problems.push(`Row ${row}${cell("title") ? ` (“${cell("title").slice(0, 60)}”)` : ""} skipped: ${issueText(parsed.error)}`);
    }
  });
  return { entries, problems, columns, rows: rows.length - 1 };
}
