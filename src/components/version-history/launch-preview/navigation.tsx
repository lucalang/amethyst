import { useSyncExternalStore, type ComponentProps } from "react";
import { DemoNotFound, DemoRedirect } from "./app-runtime/runtime";
import { isDemoRoute, matchRoute } from "./routes";

declare global {
  /** Set by whole-app demos: re-render the current page (router.refresh) and the demo's navigation. */
  var __demoRefresh: (() => void) | undefined;
}

const ORIGIN = "https://preview.invalid";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);
  return () => { window.removeEventListener("hashchange", listener); window.removeEventListener("popstate", listener); };
}
function snapshot() { return location.hash.slice(1) || __PREVIEW_DEFAULT_PATH__; }
export function usePathname() { return useSyncExternalStore(subscribe, snapshot, () => __PREVIEW_DEFAULT_PATH__).split("?")[0]; }
export function useSearchParams() {
  const route = useSyncExternalStore(subscribe, snapshot, () => "/anime");
  return new URLSearchParams(location.search || route.split("?")[1] || "");
}
export function useParams() {
  const pathname = usePathname();
  for (const pattern of __PREVIEW_ROUTES__ ?? []) {
    const params = matchRoute(pattern, pathname);
    if (params) return params;
  }
  return {};
}
export function useSelectedLayoutSegment() { return null; }
export function useSelectedLayoutSegments() { return []; }
export function notFound(): never { throw new DemoNotFound(); }
export function redirect(url: string, type?: "push" | "replace"): never {
  if (!globalThis.__demoRefresh) navigate(url, true);
  throw new DemoRedirect(url, type !== "push");
}
export const permanentRedirect = redirect;
export const forbidden = notFound;
export const unauthorized = notFound;
export const RedirectType = { push: "push", replace: "replace" } as const;
export function unstable_rethrow(error: unknown) {
  if (error instanceof DemoRedirect || error instanceof DemoNotFound) throw error;
}
export function useLinkStatus() { return { pending: false }; }
export function useServerInsertedHTML() {}

function inDemo(url: string) {
  const safe = new URL(url, ORIGIN);
  return safe.origin === ORIGIN && isDemoRoute(safe.pathname) ? safe : null;
}
function navigate(url: string, replace = false) {
  const safe = inDemo(url);
  if (!safe) return;
  const destination = `#${safe.pathname}${safe.search}`;
  if (replace) history.replaceState(null, "", `${location.pathname}${destination}`);
  else history.pushState(null, "", `${location.pathname}${destination}`);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
export function useRouter() {
  return {
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, true),
    // Focused demos have no server data to refresh; reloading would only interrupt a game.
    refresh: () => {
      if (globalThis.__demoRefresh) globalThis.__demoRefresh();
      else if (__PREVIEW_ROUTES__ === null) location.reload();
    },
    back: () => history.back(),
    forward: () => history.forward(),
    prefetch: () => {},
  };
}
export default function PreviewLink({ href, children, replace, ...linkProps }: Omit<ComponentProps<"a">, "href"> & { href: string | { pathname?: string }; prefetch?: boolean | null; replace?: boolean; scroll?: boolean }) {
  // next/link-only options must not reach the DOM.
  const props: ComponentProps<"a"> & { prefetch?: unknown; scroll?: unknown } = { ...linkProps };
  delete props.prefetch;
  delete props.scroll;
  const target = typeof href === "string" ? href : href.pathname ?? "/";
  if (!inDemo(target)) return <span {...props} aria-disabled="true" data-preview-disabled="true" title="Not part of this demo" style={{ ...props.style, opacity: 0.45, cursor: "not-allowed" }}>{children}</span>;
  return <a {...props} href={`#${target}`} onClick={(event) => {
    props.onClick?.(event);
    if (!event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey) { event.preventDefault(); navigate(target, replace); }
  }}>{children}</a>;
}
