/**
 * Whole-app demos: a historical commit's App Router running in the browser on sample data.
 * Server components (the commit's own async layouts and pages) are resolved here, then React renders
 * the remaining client tree. Route handlers answer same-origin fetches; nothing reaches a network.
 */
import { Children, Component, Fragment, createElement, isValidElement, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { History, Info, RotateCcw } from "lucide-react";
import { Toaster, toast } from "sonner";
import { API_ROUTES, MIGRATIONS, PAGES, ROOT_NOT_FOUND, type AppPage } from "historical/app-manifest";
import { DemoDatabase, deleteDatabase } from "./database";
import { Schema } from "./postgrest";
import { DemoNotFound, DemoRedirect, provideDemoRuntime } from "./runtime";
import { matchRoute } from "../routes";

declare global {
  var __demoServerFns: WeakSet<object> | undefined;
}

const scope = __PREVIEW_SCOPE__;
const STORAGE_PREFIX = `amethyst:preview:${__PREVIEW_SHA__}:`;

// ---- server components -------------------------------------------------------------------------

const AsyncFunction = (async () => {}).constructor;
const isServerComponent = (type: unknown): type is (props: object) => unknown =>
  typeof type === "function" && (type instanceof AsyncFunction || Boolean(globalThis.__demoServerFns?.has(type)));
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;

/** Calls server components (awaiting async ones) until only client components and HTML remain. */
async function resolve(node: unknown, depth = 0): Promise<unknown> {
  if (depth > 200) throw new Error("Server component tree is too deep.");
  if (Array.isArray(node)) return Promise.all(node.map((child) => resolve(child, depth + 1)));
  if (node instanceof Promise) return resolve(await node, depth + 1);
  if (!isValidElement(node)) {
    if (isPlainObject(node) && Object.values(node).some((value) => isValidElement(value) || Array.isArray(value))) {
      return Object.fromEntries(await Promise.all(Object.entries(node).map(async ([key, value]) => [key, await resolve(value, depth + 1)])));
    }
    return node;
  }
  const element = node as ReactElement<Record<string, unknown>>;
  const { type, props } = element;
  if (isServerComponent(type)) return resolve(await type(props), depth + 1);
  if (type === "html" || type === "body") {
    const target = type === "html" ? document.documentElement : document.body;
    if (typeof props.className === "string") for (const name of props.className.split(/\s+/).filter(Boolean)) target.classList.add(name);
    for (const [key, value] of Object.entries(props)) if (key.startsWith("data-") && typeof value === "string") target.setAttribute(key, value);
    return createElement(Fragment, { key: element.key }, ...Children.toArray((await resolve(props.children, depth + 1)) as ReactNode));
  }
  if (type === "head") return null;
  const next: Record<string, unknown> = { key: element.key };
  for (const [key, value] of Object.entries(props)) {
    next[key] = key === "children" || isValidElement(value) || Array.isArray(value) || isPlainObject(value) ? await resolve(value, depth + 1) : value;
  }
  return createElement(type as never, next);
}

// ---- routing -----------------------------------------------------------------------------------

type Match = { page: AppPage; params: Record<string, string | string[]> };

function matchPage(pathname: string): Match | null {
  for (const page of PAGES) {
    const params = matchRoute(page.pattern, pathname);
    if (params) return { page, params };
  }
  return null;
}

/** Next 15+ passes params as promises; older code reads them directly, so both work. */
const awaitable = <T extends object>(value: T) => Object.assign(Promise.resolve(value), value);

async function build(url: URL): Promise<unknown> {
  const match = matchPage(url.pathname);
  const searchParams = awaitable(Object.fromEntries(url.searchParams));
  const notFoundTree = async (page: AppPage | null) => {
    const NotFound = page?.notFound ?? ROOT_NOT_FOUND;
    let node: ReactNode = NotFound ? createElement(NotFound) : <DefaultNotFound />;
    for (const Layout of [...(page?.layouts ?? PAGES[0]?.layouts.slice(0, 1) ?? [])].reverse()) node = createElement(Layout, { params: awaitable({}) }, node);
    return resolve(node);
  };
  if (!match) return notFoundTree(null);
  const params = awaitable(match.params);
  let node: ReactNode = createElement(match.page.page, { params, searchParams });
  for (const Layout of [...match.page.layouts].reverse()) node = createElement(Layout, { params }, node);
  try {
    return await resolve(node);
  } catch (error) {
    if (error instanceof DemoNotFound || (error as { digest?: string })?.digest?.startsWith("NEXT_HTTP_ERROR_FALLBACK")) return notFoundTree(match.page);
    throw error;
  }
}

function DefaultNotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center text-sm text-muted-foreground">
      <p className="text-base font-semibold text-foreground">That page isn’t part of this version.</p>
      <p className="mt-2"><a href={`#${__PREVIEW_DEFAULT_PATH__}`}>Back to the start</a></p>
    </div>
  );
}

// ---- route handlers (fetch) ---------------------------------------------------------------------

function installFetch() {
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (raw.startsWith("demo-asset:")) return original(input, init);
    const url = new URL(raw, location.href);
    if (url.origin !== location.origin) throw new TypeError("Demos don't connect to the internet.");
    for (const route of API_ROUTES) {
      const params = matchRoute(route.pattern, url.pathname);
      if (!params) continue;
      const request = new Request(url, input instanceof Request ? input : init);
      // What the browser sends on a same-origin request; Request itself may not carry Origin or Host.
      const headers = new Headers(request.headers);
      headers.set("origin", location.origin);
      headers.set("host", location.host);
      headers.set("referer", location.href);
      headers.set("x-forwarded-proto", location.protocol.replace(":", ""));
      Object.defineProperty(request, "headers", { value: headers });
      const handler = route.module[request.method] ?? (request.method === "HEAD" ? route.module.GET : undefined);
      if (typeof handler !== "function") return new Response(null, { status: 405 });
      try {
        return (await handler(request, { params: awaitable(params) })) ?? new Response(null, { status: 204 });
      } catch (error) {
        if (error instanceof DemoRedirect) return new Response(null, { status: 307, headers: { Location: error.url } });
        console.error(error);
        return Response.json({ error: { code: "server_error", message: "This request failed in the demo." } }, { status: 500 });
      }
    }
    return Response.json({ error: { code: "not_found", message: "That isn't part of this demo." } }, { status: 404 });
  };
  navigator.sendBeacon = (target: string | URL, data?: BodyInit | null) => {
    void window.fetch(target, { method: "POST", body: data ?? null }).catch(() => {});
    return true;
  };
}

// ---- shell ---------------------------------------------------------------------------------------

const currentUrl = () => new URL(location.hash.slice(1) || __PREVIEW_DEFAULT_PATH__, "https://demo.invalid");

function navigate(url: string, replace = false) {
  const target = new URL(url, `https://demo.invalid${currentUrl().pathname}`);
  if (target.origin !== "https://demo.invalid") return;
  const hash = `#${target.pathname}${target.search}`;
  if (replace) history.replaceState(null, "", hash);
  else history.pushState(null, "", hash);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

async function resetDemo() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
  await deleteDatabase(__PREVIEW_SHA__);
  location.replace(`${location.pathname}#${__PREVIEW_DEFAULT_PATH__}`);
  location.reload();
}

class Contained extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return <Problem error={this.state.error} />;
  }
}

function Problem({ error }: { error: Error }) {
  return (
    <div role="alert" className="mx-auto max-w-lg px-6 py-16 text-center text-sm text-muted-foreground">
      <p className="text-base font-semibold text-foreground">This page of {__PREVIEW_SHA__} couldn’t run in the demo.</p>
      <p className="mt-2">It needs something the browser demo can’t provide. Go back, try another page, or reset the demo.</p>
      <p className="mt-3 font-mono text-xs opacity-70">{error.message.slice(0, 200)}</p>
    </div>
  );
}

function App() {
  const [status, setStatus] = useState("Starting the demo…");
  const [ready, setReady] = useState(false);
  const [tree, setTree] = useState<ReactNode>(null);
  const [error, setError] = useState<Error | null>(null);
  const [about, setAbout] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const db = await DemoDatabase.open({ name: __PREVIEW_SHA__, migrations: MIGRATIONS, onProgress: (text) => !cancelled && setStatus(text) });
        provideDemoRuntime({
          db,
          schema: new Schema(db),
          refresh: () => setVersion((value) => value + 1),
          navigate,
          notify: (text) => toast(text),
        });
        globalThis.__demoRefresh = () => setVersion((value) => value + 1);
        // For inspecting a demo's sample database from the browser console.
        Object.assign(globalThis, { amethystDemoQuery: (sql: string) => db.query(sql).then((result) => result.rows) });
        if (!cancelled) setReady(true);
      } catch (failure) {
        if (!cancelled) setError(failure as Error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onChange = () => setVersion((value) => value + 1);
    window.addEventListener("popstate", onChange);
    window.addEventListener("hashchange", onChange);
    return () => {
      window.removeEventListener("popstate", onChange);
      window.removeEventListener("hashchange", onChange);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    const url = currentUrl();
    build(url).then(
      (next) => {
        if (!stale) {
          setError(null);
          setTree(next as ReactNode);
          document.title = `${scope.label} · Amethyst ${__PREVIEW_SHA__} demo`;
        }
      },
      (failure: unknown) => {
        if (stale) return;
        if (failure instanceof DemoRedirect || (failure as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) {
          const target = failure instanceof DemoRedirect ? failure.url : String((failure as { digest: string }).digest.split(";")[2]);
          if (target.startsWith("/") && target !== url.pathname) navigate(target, true);
          else setError(new Error(`This page redirects to ${target}, which isn't part of the demo.`));
          return;
        }
        console.error(failure);
        setError(failure as Error);
      },
    );
    return () => {
      stale = true;
    };
  }, [ready, version]);

  return (
    <>
      <div className="preview-bar">
        <span>Demo <strong>{__PREVIEW_SHA__}</strong> · {scope.label}</span>
        <div>
          {scope.limitations.length ? (
            <button type="button" onClick={() => setAbout((open) => !open)} aria-expanded={about} aria-controls="preview-about"><Info size={14} aria-hidden />What’s included</button>
          ) : null}
          <button type="button" onClick={() => void resetDemo()} title="Reset only this browser's demo"><RotateCcw size={14} aria-hidden />Reset Demo</button>
          <a href="/version-history" target="_top"><History size={14} aria-hidden />Version History</a>
        </div>
        {about ? (
          <ul id="preview-about" className="preview-about">
            {scope.limitations.map((line) => <li key={line}>{line}</li>)}
          </ul>
        ) : null}
      </div>
      <div className="preview-stage">
        {error ? <Problem error={error} /> : !ready || tree === null ? (
          <p role="status" className="preview-loading">{ready ? "Loading…" : status}</p>
        ) : (
          <Contained key={version}>{tree}</Contained>
        )}
      </div>
      <Toaster theme="dark" />
    </>
  );
}

/**
 * Artwork in demos is always the shared sample cover: real artwork lives on outside servers or behind
 * the image proxy, and neither is part of a demo (the CSP would block it anyway).
 */
function installImages() {
  const SAMPLE = new URL("../_shared/cover.jpg", location.href).href;
  const foreign = (value: string) => {
    if (!value || value.startsWith("data:") || value.startsWith("blob:")) return false;
    const url = new URL(value, location.href);
    return url.origin !== location.origin || url.pathname.startsWith("/api/");
  };
  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name: string, value: string) {
    const lower = name.toLowerCase();
    if ((this instanceof HTMLImageElement || this instanceof HTMLSourceElement) && lower === "srcset") return;
    if ((this instanceof HTMLImageElement || this instanceof HTMLSourceElement) && lower === "src" && foreign(String(value))) value = SAMPLE;
    if (lower === "style" && /url\(/.test(String(value))) value = String(value).replace(/url\((['"]?)([^'")]+)\1\)/g, (match, quote: string, url: string) => (foreign(url) ? `url(${quote}${SAMPLE}${quote})` : match));
    return setAttribute.call(this, name, value);
  };
  const descriptor = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    ...descriptor,
    set(value: string) {
      descriptor.set!.call(this, foreign(String(value)) ? SAMPLE : value);
    },
  });
  new MutationObserver((records) => {
    for (const record of records) {
      const element = record.target as HTMLElement;
      const background = element.style?.backgroundImage;
      if (background && /url\(/.test(background)) {
        const next = background.replace(/url\((['"]?)([^'")]+)\1\)/g, (match, quote: string, url: string) => (foreign(url) ? `url("${SAMPLE}")` : match));
        if (next !== background) element.style.backgroundImage = next;
      }
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["style"], subtree: true });
}

installImages();
installFetch();
document.addEventListener("submit", (event) => {
  // Function actions are handled by React; plain HTML form posts would leave the demo.
  const form = event.target as HTMLFormElement;
  if (!form.getAttribute("action")?.startsWith("javascript:")) event.preventDefault();
}, true);
document.addEventListener("click", (event) => {
  const link = (event.target as Element | null)?.closest?.("a[href]");
  const href = link?.getAttribute("href") ?? "";
  if (!link || href.startsWith("#") || link.closest(".preview-bar") || event.defaultPrevented || link.getAttribute("target") === "_blank") return;
  const url = new URL(href, `https://demo.invalid${currentUrl().pathname}`);
  event.preventDefault();
  if (url.origin === "https://demo.invalid" && (matchPage(url.pathname) || url.pathname === "/")) navigate(`${url.pathname}${url.search}`);
  else toast("That link leads outside this demo.");
}, true);
createRoot(document.getElementById("preview")!).render(<App />);
