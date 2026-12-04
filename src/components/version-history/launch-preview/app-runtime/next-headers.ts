/** `next/headers` for whole-app demos: a cookie jar kept in this demo's localStorage. */
const KEY = `amethyst:preview:${__PREVIEW_SHA__}:cookies`;
type Cookie = { name: string; value: string };

function read(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function write(jar: Record<string, string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(jar));
  } catch {}
}

const store = {
  get: (name: string): Cookie | undefined => (name in read() ? { name, value: read()[name] } : undefined),
  getAll: (name?: string): Cookie[] => Object.entries(read()).filter(([key]) => !name || key === name).map(([key, value]) => ({ name: key, value })),
  has: (name: string) => name in read(),
  set: (nameOrCookie: string | { name: string; value: string }, value?: string) => {
    const jar = read();
    if (typeof nameOrCookie === "string") jar[nameOrCookie] = value ?? "";
    else jar[nameOrCookie.name] = nameOrCookie.value;
    write(jar);
    return store;
  },
  delete: (name: string | { name: string }) => {
    const jar = read();
    delete jar[typeof name === "string" ? name : name.name];
    write(jar);
    return store;
  },
  clear: () => {
    write({});
    return store;
  },
  toString: () => Object.entries(read()).map(([key, value]) => `${key}=${value}`).join("; "),
  get size() {
    return Object.keys(read()).length;
  },
  [Symbol.iterator]: function* () {
    for (const cookie of store.getAll()) yield [cookie.name, cookie];
  },
};

/** Like Next 15+: awaitable, with synchronous access kept for older code. */
const awaitable = <T extends object>(value: T) => Object.assign(Promise.resolve(value), value);

export function cookies() {
  return awaitable(store);
}

export function headers() {
  const values = new Headers({
    host: location.host,
    "x-forwarded-host": location.host,
    "x-forwarded-proto": location.protocol.replace(":", ""),
    "user-agent": navigator.userAgent,
    "accept-language": navigator.language,
    cookie: store.toString(),
    "x-request-id": crypto.randomUUID(),
  });
  return Object.assign(Promise.resolve(values), { get: values.get.bind(values), has: values.has.bind(values), forEach: values.forEach.bind(values), entries: values.entries.bind(values) });
}

export function draftMode() {
  return awaitable({ isEnabled: false, enable: () => {}, disable: () => {} });
}
