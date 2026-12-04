/**
 * The in-browser database behind whole-app demos: real Postgres (PGlite) with the commit's own
 * migrations, kept per demo in IndexedDB so a visitor's changes survive reloads until Reset Demo.
 * Nothing is fetched: PGlite and its binaries come from the shared vendor-pglite.js bundle.
 */
import bootstrapSql from "../../../../../scripts/demo-runtime/supabase-bootstrap.sql";
import { seedDemoData } from "./seed";

export type DemoRole = "authenticated" | "service_role" | "anon";

type PGliteInstance = {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
};
type PgliteVendor = {
  PGlite: new (options: Record<string, unknown>) => PGliteInstance & { waitReady: Promise<void> };
  assets: { pgliteWasm: string; initdbWasm: string; fsBundle: string; unaccent: string };
};

declare global {
  var __amethystDemoPglite: PgliteVendor | undefined;
  /** Every whole-app demo migration by content hash (public/demos/_shared/migrations.js). */
  var __amethystDemoSql: Record<string, string> | undefined;
}

export const DEMO_USER_ID = "00000000-0000-4000-a000-00000000d3e0";
export const DEMO_USER_EMAIL = "visitor@demo.amethyst.invalid";
export const DEMO_DISPLAY_NAME = "Demo visitor";
const ASSET_SCHEME = "demo-asset:";

const bytes = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

/** PGlite asks for extension bundles with fetch(); answer from memory so no request leaves the page. */
function serveAssets(assets: Record<string, Uint8Array>) {
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(ASSET_SCHEME)) {
      const found = assets[url.slice(ASSET_SCHEME.length).replace(/^\/+/, "")];
      return Promise.resolve(found ? new Response(found.slice()) : new Response(null, { status: 404 }));
    }
    return original(input, init);
  };
}

export class DemoDatabase {
  private queue: Promise<unknown> = Promise.resolve();
  private constructor(private readonly pg: PGliteInstance) {}

  /** `migrations` are content hashes into the shared migration library, in order. */
  static async open(options: { name: string; migrations: readonly string[]; onProgress: (text: string) => void }) {
    const vendor = globalThis.__amethystDemoPglite;
    if (!vendor) throw new Error("The demo database engine didn't load.");
    options.onProgress("Starting the demo database…");
    serveAssets({ "unaccent.tar.gz": bytes(vendor.assets.unaccent) });
    const [pgliteWasmModule, initdbWasmModule] = await Promise.all([
      WebAssembly.compile(bytes(vendor.assets.pgliteWasm)),
      WebAssembly.compile(bytes(vendor.assets.initdbWasm)),
    ]);
    const create = () => new vendor.PGlite({
      dataDir: `idb://amethyst-demo-${options.name}`,
      relaxedDurability: true,
      pgliteWasmModule,
      initdbWasmModule,
      fsBundle: new Blob([bytes(vendor.assets.fsBundle)]),
      extensions: { unaccent: { name: "unaccent", setup: async () => ({ bundlePath: new URL(`${ASSET_SCHEME}unaccent.tar.gz`) }) } },
    });
    let pg = create();
    await pg.waitReady;
    const prepared = await pg.query<{ ready: boolean }>("select to_regclass('public.__demo_meta') is not null as ready");
    if (!prepared.rows[0]?.ready) {
      const started = await pg.query<{ started: boolean }>("select exists (select 1 from pg_namespace where nspname = 'auth') as started");
      if (started.rows[0]?.started) {
        // An earlier visit stopped halfway through setup: start over from an empty database.
        await pg.close();
        await deleteDatabase(options.name);
        pg = create();
        await pg.waitReady;
      }
      options.onProgress("Building this version's database…");
      await pg.exec(bootstrapSql);
      for (const [index, hash] of options.migrations.entries()) {
        const sql = globalThis.__amethystDemoSql?.[hash];
        if (sql === undefined) throw new Error("A migration for this version is missing from the demo files.");
        options.onProgress(`Applying migration ${index + 1} of ${options.migrations.length}…`);
        await pg.exec(sql);
      }
      const db = new DemoDatabase(pg);
      options.onProgress("Adding sample data…");
      await seedDemoData(db);
      await pg.exec("create table public.__demo_meta (prepared_at timestamptz default now()); insert into public.__demo_meta default values;");
      return db;
    }
    return new DemoDatabase(pg);
  }

  /** Runs one query and returns the `value` column of its first row. */
  async json<T>(sql: string, params: unknown[] = []): Promise<T | null> {
    const { rows } = await this.pg.query<{ value: T }>(sql, params);
    return rows[0]?.value ?? null;
  }

  query<T>(sql: string, params: unknown[] = []) {
    return this.pg.query<T>(sql, params);
  }

  exec(sql: string) {
    return this.pg.exec(sql);
  }

  /** Runs `work` in its own transaction as `role`, with the demo user's JWT claims (one at a time). */
  as<T>(role: DemoRole, work: () => Promise<T>): Promise<T> {
    const run = async () => {
      const claims = role === "anon" ? { role: "anon" } : { sub: DEMO_USER_ID, email: DEMO_USER_EMAIL, role, aud: "authenticated", aal: "aal1" };
      await this.pg.exec("begin");
      try {
        if (role !== "service_role") await this.pg.exec(`set local role ${role}`);
        await this.pg.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify(claims), role === "anon" ? "" : DEMO_USER_ID]);
        const result = await work();
        await this.pg.exec("commit");
        return result;
      } catch (error) {
        await this.pg.exec("rollback").catch(() => {});
        throw error;
      }
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }
}

export function deleteDatabase(name: string) {
  return new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(`/pglite/amethyst-demo-${name}`);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}
