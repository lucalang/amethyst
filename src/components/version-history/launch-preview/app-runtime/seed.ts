/**
 * Sample data for whole-app demos. Every commit has a different schema, so rows are written with only
 * the columns that exist, as the demo user (so each commit's own defaults, triggers and row-level
 * security fill in the rest). A row the schema rejects is skipped, never faked into place.
 */
import { DEMO_DISPLAY_NAME, DEMO_USER_EMAIL, DEMO_USER_ID, type DemoDatabase } from "./database";

type Row = Record<string, unknown>;
const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;
const SAMPLE_COVER = "https://demo.invalid/cover.jpg";

const OVERVIEW = (title: string) => `# ${title}

## Why I'm tracking it

A sample entry in your demo archive. Edit this note, tick the checklist or add new files: everything
stays in this browser until you press **Reset Demo**.

### Highlights

- The opening chapter
- A favourite side character
- That one soundtrack

> Short notes are easier to come back to.

- [ ] Write a first impression
- [x] Add it to the archive
`;

const COLLECTIONS: { name: string; kind: string; description: string; entries: string[] }[] = [
  { name: "Anime", kind: "anime", description: "Series I'm watching or want to start.", entries: ["The Forest Journey", "Starlight Express", "Paper Lanterns", "Harbor Lights"] },
  { name: "Games", kind: "game", description: "Games in progress and finished runs.", entries: ["Crystal Caverns", "Sky Islands", "Moonlit Garden"] },
  { name: "Books", kind: "custom", description: "Reading list and notes.", entries: ["The Quiet Library", "Letters from the Coast"] },
];

const CHECKLIST = ["Start", "Reach the midpoint", "Finish the main story", "Write a review"];
const TASK_LISTS: { name: string; tasks: { title: string; important?: boolean; myDay?: boolean; due?: number; done?: boolean; steps?: string[] }[] }[] = [
  { name: "Weekend", tasks: [
    { title: "Finish The Forest Journey episode 12", myDay: true, steps: ["Make tea", "Watch the episode"] },
    { title: "Back up save files", important: true, due: 2 },
    { title: "Pick the next book", done: true },
  ] },
  { name: "Watchlist", tasks: [
    { title: "Starlight Express season 2", important: true },
    { title: "Rewatch Harbor Lights finale", due: 7 },
  ] },
];

class Seeder {
  private columns = new Map<string, Set<string>>();
  constructor(private readonly db: DemoDatabase) {}

  /** Columns the demo user may actually insert (table and column grants, like the real app). */
  async load() {
    const { rows } = await this.db.query<{ table_name: string; column_name: string }>(
      "select table_name, column_name from information_schema.column_privileges where table_schema = 'public' and privilege_type = 'INSERT'",
    );
    for (const row of rows) {
      if (!this.columns.has(row.table_name)) this.columns.set(row.table_name, new Set());
      this.columns.get(row.table_name)!.add(row.column_name);
    }
  }

  has(table: string, column?: string) {
    return column ? Boolean(this.columns.get(table)?.has(column)) : this.columns.has(table);
  }

  /** Inserts `row` (unknown columns dropped) and returns the stored row, or null if the schema refuses it. */
  async insert(table: string, row: Row): Promise<Row | null> {
    const columns = this.columns.get(table);
    if (!columns) return null;
    const entries = Object.entries(row).filter(([column, value]) => columns.has(column) && value !== undefined);
    const sql = entries.length
      ? `insert into public.${ident(table)} (${entries.map(([column]) => ident(column)).join(", ")}) values (${entries.map((_, index) => `$${index + 1}`).join(", ")}) returning row_to_json(${ident(table)}.*) as value`
      : `insert into public.${ident(table)} default values returning row_to_json(${ident(table)}.*) as value`;
    await this.db.exec("savepoint seed_row");
    try {
      const stored = await this.db.json<Row>(sql, entries.map(([, value]) => (value !== null && typeof value === "object" && !Array.isArray(value) ? JSON.stringify(value) : value)));
      await this.db.exec("release savepoint seed_row");
      return stored;
    } catch (error) {
      await this.db.exec("rollback to savepoint seed_row");
      console.warn(`Demo sample data: ${table} row skipped:`, (error as Error).message);
      return null;
    }
  }

  async call(sql: string, params: unknown[] = []) {
    await this.db.exec("savepoint seed_call");
    try {
      await this.db.query(sql, params);
      await this.db.exec("release savepoint seed_call");
      return true;
    } catch (error) {
      await this.db.exec("rollback to savepoint seed_call");
      console.warn("Demo sample data: step skipped:", (error as Error).message);
      return false;
    }
  }
}

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

export async function seedDemoData(db: DemoDatabase) {
  // The account itself, as Supabase Auth would store it.
  await db.query(
    "insert into auth.users (id, email, raw_user_meta_data, last_sign_in_at) values ($1, $2, $3, now()) on conflict do nothing",
    [DEMO_USER_ID, DEMO_USER_EMAIL, JSON.stringify({ display_name: DEMO_DISPLAY_NAME })],
  );

  await db.as("authenticated", async () => {
    const seed = new Seeder(db);
    await seed.load();

    // Profile: the commit's own ensure_profile() when it has one.
    if (!(await seed.call("select public.ensure_profile()"))) await seed.insert("users", { id: DEMO_USER_ID, display_name: DEMO_DISPLAY_NAME });
    await seed.call("update public.users set display_name = $1 where id = $2", [DEMO_DISPLAY_NAME, DEMO_USER_ID]);

    // Collections, entries and their workspaces.
    const collections = seed.has("collections") ? (await db.query<{ id: string; name: string }>("select id, name from public.collections")).rows : [];
    for (const [index, sample] of COLLECTIONS.entries()) {
      let collection: Row | null = collections.find((existing) => existing.name.toLowerCase() === sample.name.toLowerCase()) ?? null;
      if (!collection && seed.has("collections")) {
        collection = await seed.insert("collections", { name: sample.name, description: sample.description, position: index, legacy_slug: sample.kind === "custom" ? "other" : sample.kind === "game" ? "games" : sample.kind });
      }
      if (seed.has("collections") && !collection) continue;

      const categoryIds: string[] = [];
      if (seed.has("categories")) {
        for (const name of ["Favourite", "Comfort", "With friends"]) {
          const category = await seed.insert("categories", { name, collection_id: collection?.id, kind: sample.kind });
          if (category?.id) categoryIds.push(String(category.id));
        }
      }

      for (const [position, title] of sample.entries.entries()) {
        const entry = (await seed.insert("entries", { title, collection_id: collection?.id, kind: sample.kind, cover_url: SAMPLE_COVER, progress_label: null }))
          ?? (await seed.insert("entries", { title, collection_id: collection?.id, cover_url: SAMPLE_COVER }));
        if (!entry?.id) continue;
        if (categoryIds.length && seed.has("entry_categories")) {
          await seed.insert("entry_categories", { entry_id: entry.id, category_id: categoryIds[position % categoryIds.length], collection_id: collection?.id, kind: sample.kind });
        }
        if (!seed.has("workspace_nodes")) continue;
        const existing = (await db.query<{ id: string; kind: string }>("select id, kind from public.workspace_nodes where entry_id = $1", [entry.id])).rows;
        const note = existing.find((node) => node.kind === "note");
        if (note) await seed.call("update public.workspace_nodes set content = $1 where id = $2", [OVERVIEW(title), note.id]);
        else await seed.insert("workspace_nodes", { entry_id: entry.id, parent_id: null, kind: "note", name: "Overview.md", content: OVERVIEW(title) });
        let checklist: Row | undefined | null = existing.find((node) => node.kind === "checklist");
        checklist ??= await seed.insert("workspace_nodes", { entry_id: entry.id, parent_id: null, kind: "checklist", name: "Progress" });
        if (checklist?.id && seed.has("workspace_checklist_items")) {
          const progress = (position * 2) % (CHECKLIST.length + 1);
          for (const [itemIndex, label] of CHECKLIST.entries()) {
            const item = await seed.insert("workspace_checklist_items", { file_id: checklist.id, label, checked: itemIndex < progress, position: itemIndex });
            if (item?.id && itemIndex === 1 && seed.has("workspace_checklist_steps")) {
              await seed.insert("workspace_checklist_steps", { item_id: item.id, label: "Take notes on the way", position: 0 });
            }
          }
        }
        const folder = await seed.insert("workspace_nodes", { entry_id: entry.id, parent_id: null, kind: "folder", name: "Extras" });
        if (folder?.id) await seed.insert("workspace_nodes", { entry_id: entry.id, parent_id: folder.id, kind: "note", name: "Quotes.md", content: "## Quotes\n\n> A sample quote to edit.\n" });
        if (position === 0 && seed.has("entry_pins")) await seed.insert("entry_pins", { entry_id: entry.id });
      }
    }

    // To Do.
    if (seed.has("task_lists") && seed.has("tasks")) {
      for (const [index, sample] of TASK_LISTS.entries()) {
        const list = await seed.insert("task_lists", { name: sample.name, position: index + 1 });
        if (!list?.id) continue;
        for (const [position, task] of sample.tasks.entries()) {
          const stored = await seed.insert("tasks", {
            list_id: list.id,
            title: task.title,
            important: task.important ?? false,
            favorite: task.important ?? false,
            due_date: task.due === undefined ? null : day(task.due),
            my_day_on: task.myDay ? day(0) : null,
            completed_at: task.done ? new Date().toISOString() : null,
            position,
          });
          if (stored?.id && seed.has("task_steps")) {
            for (const [stepIndex, step] of (task.steps ?? []).entries()) await seed.insert("task_steps", { task_id: stored.id, title: step, position: stepIndex });
          }
        }
      }
    }

    // Quick Notes.
    if (seed.has("quick_notes")) {
      await seed.insert("quick_notes", { title: "Ideas", content: "Things to try in the demo:\n\n- Edit an entry's notes\n- Tick a task\n- Change the theme" });
    }
  });

  // Demo Coins so the Arcade economy, shops and cases can be tried (written as the server would).
  await db.as("service_role", async () => {
    if (__PREVIEW_ADMIN__) {
      const admins = await db.query<{ exists: boolean }>("select to_regclass('public.app_admins') is not null as exists");
      if (admins.rows[0]?.exists) {
        await db.query("savepoint admin");
        try {
          await db.query("insert into public.app_admins (user_id) values ($1) on conflict do nothing", [DEMO_USER_ID]);
        } catch {
          await db.query("rollback to savepoint admin");
        }
      }
    }
    const wallet = await db.query<{ exists: boolean }>("select to_regclass('public.coin_wallets') is not null as exists");
    if (wallet.rows[0]?.exists) {
      await db.query("savepoint coins");
      try {
        await db.query("insert into public.coin_wallets (user_id, balance) values ($1, 5000) on conflict (user_id) do update set balance = 5000", [DEMO_USER_ID]);
      } catch {
        await db.query("rollback to savepoint coins");
      }
    }
  });
}
