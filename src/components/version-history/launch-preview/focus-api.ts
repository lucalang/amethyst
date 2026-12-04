/**
 * `@/lib/api-client` for focused demos. Nothing leaves the browser (the demo's CSP also blocks
 * every connection): personal bests live in this demo's localStorage, runs report "no coins",
 * and anything account-backed answers that it is unavailable in the demo.
 */
export const STORAGE_PREFIX = `amethyst:preview:${__PREVIEW_SHA__}:`;
const RECORDS_KEY = `${STORAGE_PREFIX}records`;

type Records = Record<string, Record<string, number>>;

export class ApiError extends Error {
  constructor(message = "This isn't available in the demo.", readonly status = 403, readonly code: string | undefined = "preview_read_only") {
    super(message);
  }
}

export function readRecords(): Records {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(RECORDS_KEY) ?? "{}");
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    const records: Records = {};
    for (const [game, variants] of Object.entries(stored)) {
      if (!variants || typeof variants !== "object") continue;
      records[game] = Object.fromEntries(Object.entries(variants).filter((pair): pair is [string, number] => typeof pair[1] === "number" && Number.isFinite(pair[1]) && pair[1] >= 0));
    }
    return records;
  } catch {
    return {};
  }
}

function saveRecord(body: Record<string, unknown>) {
  const { game, score } = body;
  const variant = typeof body.variant === "string" ? body.variant.slice(0, 64) : "";
  if (typeof game !== "string" || !/^[a-z0-9-]{1,40}$/.test(game) || typeof score !== "number" || !Number.isFinite(score) || score < 0) {
    throw new ApiError("That score couldn't be read.", 400, "invalid");
  }
  const records = readRecords();
  const best = Math.max(records[game]?.[variant] ?? 0, Math.floor(score));
  records[game] = { ...records[game], [variant]: best };
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    throw new ApiError("Browser storage is unavailable, so this best couldn't be kept.", 507, "storage");
  }
  return { best, improved: best === Math.floor(score) };
}

/**
 * Answers one demo API call from browser-local state, or returns undefined to pass. Route adapters
 * (demo-*.tsx) register these for the server routes their historical pages relied on.
 */
export type DemoApiHandler = (request: { url: URL; method: string; body: Record<string, unknown> }) => unknown;
const handlers: DemoApiHandler[] = [];
export function handleDemoApi(handler: DemoApiHandler) {
  handlers.push(handler);
}

export function readDemoState<Value>(name: string, fallback: Value): Value {
  try {
    return (JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}${name}`) ?? "null") as Value | null) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeDemoState(name: string, value: unknown) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${name}`, JSON.stringify(value));
  } catch {
    throw new ApiError("Browser storage is unavailable, so the demo couldn't keep this.", 507, "storage");
  }
}

export async function apiFetch<Result = unknown>(url: string, init: { method?: string; json?: unknown; keepalive?: boolean } = {}): Promise<Result> {
  const method = (init.method ?? "GET").toUpperCase();
  const parsed = new URL(url, "https://preview.invalid");
  const path = parsed.pathname;
  const body = (init.json && typeof init.json === "object" ? init.json : {}) as Record<string, unknown>;
  let result: unknown;
  if (path === "/api/arcade/records" && method === "POST") result = saveRecord(body);
  else if (path === "/api/preferences" && method === "PATCH") result = { ok: true };
  else if (path === "/api/achievements/events" && method === "POST") result = { unlocked: [] };
  else if (path === "/api/arcade/runs" && method === "POST") result = { runId: "demo-run" };
  else if (/^\/api\/arcade\/runs\/[^/]+$/.test(path) && method === "POST") {
    result = { reward: { status: "unpaid", coins: 0, balance: 0, reason: "demo", minScore: 0, minSeconds: 0 } };
  } else {
    for (const handler of handlers) {
      result = handler({ url: parsed, method, body });
      if (result !== undefined) break;
    }
    if (result === undefined) throw new ApiError();
  }
  return structuredClone(result) as Result;
}
