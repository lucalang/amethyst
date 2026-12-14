/**
 * Writes src/lib/code-stats.json, the codebase snapshot shown in Settings → Amethyst Stats.
 * Counts tracked source files at HEAD (not the working tree), so the result is reproducible per commit.
 * Usage: npm run stats:code
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

const SOURCE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs|css|sql)$/;
const EXCLUDED = [/^public\//, /(?:^|\/)next-env\.d\.ts$/, /\.min\.(?:js|css)$/, /^src\/lib\/supabase\/database\.types\.ts$/];

const LANGUAGES = { typescript: /\.(?:ts|tsx|mts|cts)$/, javascript: /\.(?:js|mjs|cjs)$/, css: /\.css$/, sql: /\.sql$/ } as const;
const MIGRATION = /^supabase\/migrations\/[^/]+\.sql$/;
const COMPONENT = /^src\/.+\.tsx$/;
const TEST = /\.(?:test|spec)\.[a-z]+$/;

const blobCounts = new Map<string, { lines: number; characters: number }>();

function countCommit(commit: string) {
  const sources = git("ls-tree", "-r", "-z", "--format=%(objectname)%x09%(path)", commit)
    .split("\0")
    .filter(Boolean)
    .flatMap((record) => {
      const separator = record.indexOf("\t");
      const file = record.slice(separator + 1);
      return SOURCE.test(file) && !EXCLUDED.some((pattern) => pattern.test(file)) ? [{ blob: record.slice(0, separator), file }] : [];
    });
  const blobs = sources.map((source) => source.blob);
  const missing = [...new Set(blobs.filter((blob) => !blobCounts.has(blob)))];
  if (missing.length) {
    const batch = execFileSync("git", ["cat-file", "--batch"], { input: `${missing.join("\n")}\n`, maxBuffer: 256 * 1024 * 1024 });
    let offset = 0;
    for (const blob of missing) {
      const headerEnd = batch.indexOf(10, offset);
      const header = batch.subarray(offset, headerEnd).toString("utf8").split(" ");
      const length = Number(header[2]);
      if (header[1] !== "blob" || !Number.isFinite(length)) throw new Error(`Cannot read source blob ${blob}`);
      const text = batch.subarray(headerEnd + 1, headerEnd + 1 + length).toString("utf8");
      blobCounts.set(blob, { characters: [...text].length, lines: text === "" ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0) });
      offset = headerEnd + 1 + length + 1;
    }
  }
  const linesOf = (matches: (file: string) => boolean) => sources.reduce((sum, source) => sum + (matches(source.file) ? blobCounts.get(source.blob)!.lines : 0), 0);
  return {
    files: blobs.length,
    lines: blobs.reduce((sum, blob) => sum + blobCounts.get(blob)!.lines, 0),
    characters: blobs.reduce((sum, blob) => sum + blobCounts.get(blob)!.characters, 0),
    commits: Number(git("rev-list", "--count", commit).trim()),
    migrations: sources.filter((source) => MIGRATION.test(source.file)).length,
    components: sources.filter((source) => COMPONENT.test(source.file) && !TEST.test(source.file)).length,
    tests: sources.filter((source) => TEST.test(source.file)).length,
    languages: Object.fromEntries(Object.entries(LANGUAGES).map(([language, pattern]) => [language, linesOf((file) => pattern.test(file))])) as Record<keyof typeof LANGUAGES, number>,
    largest: sources.reduce<{ path: string; lines: number } | null>((largest, source) => {
      const lines = blobCounts.get(source.blob)!.lines;
      return !largest || lines > largest.lines ? { path: source.file, lines } : largest;
    }, null),
  };
}

const dates = new Map<string, string>();
for (const record of git("log", "--first-parent", "--format=%H %ct", "HEAD").trim().split("\n")) {
  const [commit, timestamp] = record.split(" ");
  const date = new Date(Number(timestamp) * 1000).toISOString().slice(0, 10);
  if (!dates.has(date)) dates.set(date, commit);
}
const history = [...dates.entries()].sort(([left], [right]) => left.localeCompare(right))
  .map(([date, commit]) => {
    const counts: Partial<ReturnType<typeof countCommit>> = countCommit(commit);
    // Only the largest file's size goes into the history (for its graph); its path is kept for the latest snapshot.
    const largestLines = counts.largest?.lines;
    delete counts.largest;
    return { date, commit: git("rev-parse", "--short", commit).trim(), ...counts, largestLines };
  });
const stats = {
  generatedAt: new Date(Number(git("log", "-1", "--format=%ct", "HEAD").trim()) * 1000).toISOString(),
  commit: git("rev-parse", "--short", "HEAD").trim(),
  ...countCommit("HEAD"),
  history,
};

writeFileSync(path.join(process.cwd(), "src/lib/code-stats.json"), `${JSON.stringify(stats, null, 2)}\n`);
console.log({ commit: stats.commit, files: stats.files, lines: stats.lines, characters: stats.characters, migrations: stats.migrations, components: stats.components, tests: stats.tests, largest: stats.largest, historyDates: history.length });
