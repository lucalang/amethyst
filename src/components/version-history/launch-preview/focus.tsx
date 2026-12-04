import { Component, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Gamepad2, History, Info, RotateCcw } from "lucide-react";
import { Toaster, toast } from "sonner";
import { Tooltip } from "radix-ui";
import { ArcadeProvider, ROUTES, type FocusModuleRoute } from "historical/focus-routes";
import { STORAGE_PREFIX, readRecords } from "./focus-api";
import PreviewLink, { usePathname, useSearchParams } from "./navigation";
import { isDemoRoute, matchRoute } from "./routes";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const scope = __PREVIEW_SCOPE__;
const games = ROUTES.filter((route) => route.kind === "game");
const tabs = ROUTES.filter((route) => route.kind === "game" || !route.path.includes(":"));

function resetDemo() {
  for (const key of Object.keys(localStorage)) if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
  history.replaceState(null, "", `${location.pathname}#${__PREVIEW_DEFAULT_PATH__}`);
  location.reload();
}
if (location.hash === "#reset") resetDemo();

class Contained extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md px-6 py-16 text-center text-sm text-muted-foreground">
        <p className="text-base font-semibold text-foreground">This part of {__PREVIEW_SHA__} couldn’t run in the demo.</p>
        <p className="mt-2">It depends on something the browser-only demo doesn’t include. Reset the demo or pick another part.</p>
      </div>
    );
  }
}

/** Demo navigation, not part of the historical app: the real Arcade hall isn't in this demo. */
function GamePicker() {
  const records = readRecords();
  return (
    <main className="preview-picker">
      <p className="preview-picker-kicker">Demo game picker</p>
      <h1>{scope.label}</h1>
      <p>Each game below is the version from commit {__PREVIEW_SHA__}. The historical Arcade hall isn’t part of this demo.</p>
      <ul>
        {games.map((route) => {
          const best = Math.max(0, ...Object.values(records[route.game ?? ""] ?? {}));
          return (
            <li key={route.path}>
              <PreviewLink href={route.path}>
                <Gamepad2 size={18} aria-hidden />
                <span>{route.label}</span>
                {best > 0 ? <small>Best here {best.toLocaleString("en")}</small> : null}
              </PreviewLink>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

function Game({ route }: { route: FocusModuleRoute }) {
  const Provider = ArcadeProvider as ComponentType<{ children: ReactNode }>;
  const Played = route.Component;
  const records = readRecords()[route.game ?? ""] ?? {};
  return <Provider><Played best={records[""] ?? null} records={records} userId="demo-visitor" /></Provider>;
}

function Route({ pathname }: { pathname: string }) {
  const search = useSearchParams();
  if (pathname === "/arcade" && games.length > 0) return <GamePicker />;
  for (const route of ROUTES) {
    const params = matchRoute(route.path, pathname);
    if (!params) continue;
    if (route.kind === "game") return <Game route={route} />;
    const Rendered = route.Component;
    return <Rendered {...route.props} params={params} searchParams={Object.fromEntries(search)} />;
  }
  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center text-sm text-muted-foreground">
      <p className="text-base font-semibold text-foreground">That page isn’t part of this demo.</p>
      <p className="mt-2"><PreviewLink href={__PREVIEW_DEFAULT_PATH__}>Back to {scope.label}</PreviewLink></p>
    </div>
  );
}

function Preview() {
  const pathname = usePathname();
  const [about, setAbout] = useState(false);
  useEffect(() => { document.title = `${scope.label} · Amethyst ${__PREVIEW_SHA__} demo`; }, []);
  return (
    <>
      <div className="preview-bar">
        <span>Demo <strong>{__PREVIEW_SHA__}</strong> · {scope.label}</span>
        {tabs.length > 1 || games.length > 0 ? (
          <nav aria-label="Parts of this demo" className="preview-tabs">
            {games.length > 0 ? <PreviewLink href="/arcade" aria-current={pathname === "/arcade" ? "page" : undefined}>All games</PreviewLink> : null}
            {tabs.map((route) => (
              <PreviewLink key={route.path} href={route.path} aria-current={matchRoute(route.path, pathname) ? "page" : undefined}>{route.label}</PreviewLink>
            ))}
          </nav>
        ) : null}
        <div>
          {scope.limitations.length > 0 ? (
            <button type="button" onClick={() => setAbout((open) => !open)} aria-expanded={about} aria-controls="preview-about"><Info size={14} aria-hidden />What’s included</button>
          ) : null}
          <button type="button" onClick={resetDemo} title="Reset only this browser's demo"><RotateCcw size={14} aria-hidden />Reset Demo</button>
          <a href="/version-history" target="_top"><History size={14} aria-hidden />Version History</a>
        </div>
        {about ? (
          <ul id="preview-about" className="preview-about">
            {scope.limitations.map((line) => <li key={line}>{line}</li>)}
          </ul>
        ) : null}
      </div>
      <div className="preview-stage">
        <Contained key={pathname}><Route pathname={pathname} /></Contained>
      </div>
      <Toaster theme="dark" />
    </>
  );
}

document.addEventListener("submit", (event) => { event.preventDefault(); }, true);
// Plain <a> tags in historical pages (not next/link) must not take the demo frame elsewhere.
document.addEventListener("click", (event) => {
  const link = (event.target as Element | null)?.closest?.("a[href]");
  const href = link?.getAttribute("href") ?? "";
  if (!link || href.startsWith("#") || link.closest(".preview-bar") || event.defaultPrevented) return;
  event.preventDefault();
  const url = new URL(href, location.href);
  if (url.origin === location.origin && isDemoRoute(url.pathname)) location.hash = `${url.pathname}${url.search}`;
  else toast("That link leads outside this demo.");
}, true);
createRoot(document.getElementById("preview")!).render(
  <QueryClientProvider client={queryClient}><Tooltip.Provider delayDuration={300}><Preview /></Tooltip.Provider></QueryClientProvider>,
);
