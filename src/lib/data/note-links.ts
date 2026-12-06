import "server-only";
import { entryPath } from "@/lib/collections";
import { linkKey, linkKeysIn, linkSnippet, notePathName, rewriteLinks, type LinkKind, type LinkTarget } from "@/lib/note-links";
import type { AuthContext } from "@/lib/supabase/auth";
import { fetchAll } from "./fetch-all";

export type Backlink = { kind: "note" | "quick_note"; id: string; name: string; href: string; context: string; snippet: string };
export type LinkSubject = { kind: LinkKind; id: string };

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);
export const notePath = (entry: { id: string; slug?: string | null }, noteId: string) => `${entryPath(entry)}?file=${encodeURIComponent(noteId)}`;

/**
 * What any note can link to: quick notes, entries, and every entry's notes as “Entry title/Note name”
 * (an entry's own notes are also linked by their plain name; its workspace knows those).
 */
export async function loadLinkTargets(ctx: AuthContext): Promise<LinkTarget[]> {
  const [quickNotes, entries, collections, notes] = await Promise.all([
    fetchAll((from, to) => ctx.supabase.from("quick_notes").select("id, name").eq("user_id", ctx.userId).order("id").range(from, to)),
    fetchAll((from, to) => ctx.supabase.from("entries").select("id, slug, title, collection_id").eq("user_id", ctx.userId).order("id").range(from, to)),
    fetchAll((from, to) => ctx.supabase.from("collections").select("id, name").eq("user_id", ctx.userId).order("id").range(from, to)),
    fetchAll((from, to) => ctx.supabase.from("workspace_nodes").select("id, name, entry_id").eq("user_id", ctx.userId).eq("kind", "note").order("id").range(from, to)),
  ]);
  const collectionName = new Map(collections.map((collection) => [collection.id, collection.name]));
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  return [
    ...quickNotes.map((note): LinkTarget => ({ kind: "quick_note", id: note.id, name: note.name, href: `/notes/${note.id}`, detail: "Quick note" })),
    ...entries.map((entry): LinkTarget => ({ kind: "entry", id: entry.id, name: entry.title, href: entryPath(entry), detail: collectionName.get(entry.collection_id) ?? "Entry" })),
    ...notes.flatMap((note): LinkTarget[] => {
      const entry = entryById.get(note.entry_id);
      return entry
        ? [{ kind: "entry_note", id: note.id, name: notePathName(entry.title, note.name), href: notePath(entry, note.id), detail: entry.title, entryId: entry.id }]
        : [];
    }),
  ];
}

type Subject = { kind: LinkKind; id: string; name: string; entryId: string | null; entryTitle?: string };

async function loadSubject(ctx: AuthContext, subject: LinkSubject): Promise<Subject | null> {
  if (subject.kind === "note") {
    const { data } = await ctx.supabase.from("workspace_nodes").select("id, name, entry_id, kind").eq("user_id", ctx.userId).eq("id", subject.id).maybeSingle();
    if (!data || data.kind !== "note") return null;
    const { data: entry } = await ctx.supabase.from("entries").select("title").eq("user_id", ctx.userId).eq("id", data.entry_id).maybeSingle();
    return { kind: "note", id: data.id, name: data.name, entryId: data.entry_id, entryTitle: entry?.title };
  }
  if (subject.kind === "quick_note") {
    const { data } = await ctx.supabase.from("quick_notes").select("id, name").eq("user_id", ctx.userId).eq("id", subject.id).maybeSingle();
    return data ? { kind: "quick_note", id: data.id, name: data.name, entryId: null } : null;
  }
  const { data } = await ctx.supabase.from("entries").select("id, title").eq("user_id", ctx.userId).eq("id", subject.id).maybeSingle();
  return data ? { kind: "entry", id: data.id, name: data.title, entryId: null } : null;
}

type Source = { kind: "note" | "quick_note"; id: string; name: string; content: string; version: number; entryId: string | null };

/**
 * Notes whose links to `name` resolve to the subject. Links resolve to an entry's own note first,
 * then a quick note, then an entry, so a closer match with the same name takes the link instead.
 */
async function findSources(ctx: AuthContext, subject: Subject, name: string): Promise<Source[]> {
  const key = linkKey(name);
  if (!key) return [];
  const pattern = `%${escapeLike(name.trim())}%`;
  const quickNamedLike = async () =>
    (await fetchAll((from, to) => ctx.supabase.from("quick_notes").select("id, name").eq("user_id", ctx.userId).ilike("name", escapeLike(name.trim())).order("id").range(from, to)))
      .filter((note) => linkKey(note.name) === key);
  const noteSources = async (entryId: string | null) =>
    fetchAll((from, to) => {
      let query = ctx.supabase.from("workspace_nodes").select("id, name, content, version, entry_id").eq("user_id", ctx.userId).eq("kind", "note").ilike("content", pattern);
      if (entryId) query = query.eq("entry_id", entryId);
      return query.order("id").range(from, to);
    }, 5000);
  const quickSources = async () =>
    fetchAll((from, to) => ctx.supabase.from("quick_notes").select("id, name, content, version").eq("user_id", ctx.userId).ilike("content", pattern).order("id").range(from, to), 5000);

  const sources: Source[] = [];
  const links = (content: string) => linkKeysIn(content).has(key);

  if (subject.kind === "note") {
    for (const note of await noteSources(subject.entryId)) {
      if (note.id !== subject.id && links(note.content)) sources.push({ kind: "note", id: note.id, name: note.name, content: note.content, version: note.version, entryId: note.entry_id });
    }
    return sources;
  }

  // Another quick note with this name takes every link to it (for an entry, any quick note does).
  if ((await quickNamedLike()).some((note) => note.id !== subject.id)) return [];

  const notes = (await noteSources(null)).filter((note) => links(note.content));
  if (notes.length) {
    // Entries whose own note has this name keep the link to themselves.
    const entryIds = [...new Set(notes.map((note) => note.entry_id))];
    const shadowing = new Set<string>();
    for (let i = 0; i < entryIds.length; i += 200) {
      const { data } = await ctx.supabase
        .from("workspace_nodes")
        .select("entry_id, name")
        .eq("user_id", ctx.userId)
        .eq("kind", "note")
        .in("entry_id", entryIds.slice(i, i + 200))
        .ilike("name", escapeLike(name.trim()));
      for (const row of data ?? []) if (linkKey(row.name) === key) shadowing.add(row.entry_id);
    }
    for (const note of notes) {
      if (!shadowing.has(note.entry_id)) sources.push({ kind: "note", id: note.id, name: note.name, content: note.content, version: note.version, entryId: note.entry_id });
    }
  }
  for (const note of await quickSources()) {
    if (!(subject.kind === "quick_note" && note.id === subject.id) && links(note.content)) {
      sources.push({ kind: "quick_note", id: note.id, name: note.name, content: note.content, version: note.version, entryId: null });
    }
  }
  return sources;
}

/** Notes and quick notes (containing `contains`) with a link whose name passes `matches`. */
async function findLinkingNotes(ctx: AuthContext, contains: string, matches: (key: string) => boolean): Promise<Source[]> {
  const pattern = `%${escapeLike(contains)}%`;
  const [notes, quickNotes] = await Promise.all([
    fetchAll((from, to) => ctx.supabase.from("workspace_nodes").select("id, name, content, version, entry_id").eq("user_id", ctx.userId).eq("kind", "note").ilike("content", pattern).order("id").range(from, to), 5000),
    fetchAll((from, to) => ctx.supabase.from("quick_notes").select("id, name, content, version").eq("user_id", ctx.userId).ilike("content", pattern).order("id").range(from, to), 5000),
  ]);
  const links = (content: string) => [...linkKeysIn(content)].some(matches);
  return [
    ...notes.filter((note) => links(note.content)).map((note): Source => ({ kind: "note", id: note.id, name: note.name, content: note.content, version: note.version, entryId: note.entry_id })),
    ...quickNotes.filter((note) => links(note.content)).map((note): Source => ({ kind: "quick_note", id: note.id, name: note.name, content: note.content, version: note.version, entryId: null })),
  ];
}

/** Links to a note from anywhere by its “Entry title/Note name”. */
async function findPathSources(ctx: AuthContext, subject: Subject, noteName: string): Promise<Source[]> {
  if (subject.kind !== "note" || !subject.entryTitle) return [];
  const path = notePathName(subject.entryTitle, noteName);
  const key = linkKey(path);
  return (await findLinkingNotes(ctx, path, (candidate) => candidate === key)).filter((source) => source.id !== subject.id);
}

function merge(...groups: Source[][]): Source[] {
  const seen = new Map<string, Source>();
  for (const source of groups.flat()) seen.set(`${source.kind}:${source.id}`, source);
  return [...seen.values()];
}

/** Notes that link to a note, quick note or entry, most useful first, with where they are and the line that links. */
export async function loadBacklinks(ctx: AuthContext, target: LinkSubject, limit = 50): Promise<{ backlinks: Backlink[]; total: number } | null> {
  const subject = await loadSubject(ctx, target);
  if (!subject) return null;
  const sources = merge(await findSources(ctx, subject, subject.name), await findPathSources(ctx, subject, subject.name));
  const keys = new Set([linkKey(subject.name), ...(subject.entryTitle ? [linkKey(notePathName(subject.entryTitle, subject.name))] : [])]);
  const entryIds = [...new Set(sources.flatMap((source) => (source.entryId ? [source.entryId] : [])))];
  const entries = new Map<string, { id: string; slug: string; title: string }>();
  for (let i = 0; i < entryIds.length; i += 200) {
    const { data } = await ctx.supabase.from("entries").select("id, slug, title").eq("user_id", ctx.userId).in("id", entryIds.slice(i, i + 200));
    for (const entry of data ?? []) entries.set(entry.id, entry);
  }
  const backlinks = sources
    .map((source): Backlink => {
      const entry = source.entryId ? entries.get(source.entryId) : undefined;
      return {
        kind: source.kind,
        id: source.id,
        name: source.name,
        href: source.kind === "quick_note" ? `/notes/${source.id}` : entry ? notePath(entry, source.id) : "#",
        context: source.kind === "quick_note" ? "Quick note" : (entry?.title ?? "Entry"),
        snippet: [...keys].map((key) => linkSnippet(source.content, key)).find(Boolean) ?? "",
      };
    })
    .sort((a, b) => a.context.localeCompare(b.context) || a.name.localeCompare(b.name));
  return { backlinks: backlinks.slice(0, limit), total: backlinks.length };
}

/**
 * After a rename: point the links that meant the old name at the new one. Each note is saved only
 * over the version that was read, so text edited meanwhile is never overwritten (it is counted as skipped).
 */
export async function updateLinksAfterRename(
  ctx: AuthContext,
  target: LinkSubject,
  from: string,
  dryRun = false,
): Promise<{ updated: number; skipped: number } | null> {
  const subject = await loadSubject(ctx, target);
  if (!subject) return null;
  if (linkKey(from) === linkKey(subject.name)) return { updated: 0, skipped: 0 };
  if (subject.kind === "entry") {
    // Another entry still has the old title, so those links may mean it.
    const { data } = await ctx.supabase.from("entries").select("id, title").eq("user_id", ctx.userId).neq("id", subject.id).ilike("title", escapeLike(from.trim())).limit(20);
    if ((data ?? []).some((entry) => linkKey(entry.title) === linkKey(from))) return { updated: 0, skipped: 0 };
  }
  const fromKey = linkKey(from);
  // Each note gets every rewrite that applies to it, and is saved once.
  const rewrites: { sources: Source[]; rename: (name: string) => string | null }[] = [
    { sources: await findSources(ctx, subject, from), rename: (name) => (linkKey(name) === fromKey ? subject.name : null) },
  ];
  if (subject.kind === "note" && subject.entryTitle) {
    const oldPath = linkKey(notePathName(subject.entryTitle, from));
    rewrites.push({
      sources: await findPathSources(ctx, subject, from),
      rename: (name) => (linkKey(name) === oldPath ? notePathName(subject.entryTitle!, subject.name) : null),
    });
  }
  if (subject.kind === "entry") {
    // “Old title/Note” links to this entry's notes follow the new title.
    const names = await fetchAll((start, stop) =>
      ctx.supabase.from("workspace_nodes").select("name").eq("user_id", ctx.userId).eq("entry_id", subject.id).eq("kind", "note").order("id").range(start, stop),
    );
    const noteKeys = new Set(names.map((note) => linkKey(note.name)));
    const prefix = `${fromKey}/`;
    // The note part of “Old title/Note”, however its title part was spaced or capitalized.
    const rest = (name: string) => {
      for (let at = name.indexOf("/"); at !== -1; at = name.indexOf("/", at + 1)) {
        if (linkKey(name.slice(0, at)) === fromKey && noteKeys.has(linkKey(name.slice(at + 1)))) return name.slice(at + 1).trim();
      }
      return null;
    };
    if (noteKeys.size) {
      rewrites.push({
        sources: await findLinkingNotes(ctx, `${from.trim()}/`, (key) => key.startsWith(prefix) && noteKeys.has(key.slice(prefix.length))),
        rename: (name) => {
          const note = rest(name);
          return note === null ? null : notePathName(subject.name, note);
        },
      });
    }
  }
  const work = new Map<string, { source: Source; renames: ((name: string) => string | null)[] }>();
  for (const { sources, rename } of rewrites) {
    for (const source of sources) {
      const key = `${source.kind}:${source.id}`;
      const item = work.get(key) ?? { source, renames: [] };
      item.renames.push(rename);
      work.set(key, item);
    }
  }
  let updated = 0;
  let skipped = 0;
  for (const { source, renames } of work.values()) {
    const { text, count } = rewriteLinks(source.content, (name) => renames.map((rename) => rename(name)).find((renamed) => renamed !== null) ?? null);
    if (!count) continue;
    if (dryRun) {
      updated++;
      continue;
    }
    const table = source.kind === "note" ? "workspace_nodes" : "quick_notes";
    const { data, error } = await ctx.supabase.from(table).update({ content: text }).eq("user_id", ctx.userId).eq("id", source.id).eq("version", source.version).select("id").maybeSingle();
    if (error || !data) skipped++;
    else updated++;
  }
  return { updated, skipped };
}
