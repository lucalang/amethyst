/** `next/server` for whole-app demos: route handlers run in the browser and answer with plain Responses. */
export class NextResponse extends Response {
  static json(body: unknown, init?: ResponseInit) {
    const headers = new Headers(init?.headers);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    return new NextResponse(JSON.stringify(body), { ...init, headers });
  }
  static redirect(url: string | URL, init?: number | ResponseInit) {
    const status = typeof init === "number" ? init : init?.status ?? 307;
    return new NextResponse(null, { status, headers: { Location: String(url) } });
  }
  static rewrite(url: string | URL) {
    return NextResponse.redirect(url);
  }
  static next(init?: ResponseInit) {
    return new NextResponse(null, init);
  }
  get cookies() {
    return { set: () => {}, get: () => undefined, getAll: () => [], delete: () => {} };
  }
}

export class NextRequest extends Request {
  get nextUrl() {
    const url = new URL(this.url);
    return Object.assign(url, { clone: () => new URL(url) });
  }
  get cookies() {
    const jar = Object.fromEntries((this.headers.get("cookie") ?? "").split("; ").filter(Boolean).map((pair) => pair.split("=")));
    return { get: (name: string) => (name in jar ? { name, value: jar[name] } : undefined), getAll: () => Object.entries(jar).map(([name, value]) => ({ name, value })), has: (name: string) => name in jar };
  }
}

export function after(task: (() => unknown) | Promise<unknown>) {
  if (typeof task === "function") queueMicrotask(() => void task());
}

export function userAgent() {
  return { ua: navigator.userAgent, isBot: false, browser: {}, device: {}, engine: {}, os: {}, cpu: {} };
}

export const connection = () => Promise.resolve();
