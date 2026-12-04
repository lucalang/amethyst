/**
 * Matches `/lab/:experiment`-style patterns against a pathname and returns the params, or null.
 * `*rest` matches one or more segments and `*?rest` zero or more (App Router catch-alls).
 */
export function matchRoute(pattern: string, pathname: string): Record<string, string | string[]> | null {
  const want = pattern.split("/").filter(Boolean);
  const have = pathname.split("?")[0].split("/").filter(Boolean);
  const params: Record<string, string | string[]> = {};
  for (let index = 0; index < want.length; index += 1) {
    const segment = want[index];
    if (segment.startsWith("*")) {
      const optional = segment.startsWith("*?");
      const rest = have.slice(index).map(decodeURIComponent);
      if (!rest.length && !optional) return null;
      if (rest.length) params[segment.slice(optional ? 2 : 1)] = rest;
      return params;
    }
    if (index >= have.length) return null;
    if (segment.startsWith(":")) params[segment.slice(1)] = decodeURIComponent(have[index]);
    else if (segment !== have[index]) return null;
  }
  return want.length === have.length ? params : null;
}

/** Whether a link stays inside the demo. Workspace previews (no route list) keep their own rule. */
export function isDemoRoute(pathname: string) {
  if (__PREVIEW_ROUTES__ === null) return !/\/(new|settings)(\/|\?|$)/.test(pathname);
  return __PREVIEW_ROUTES__.some((pattern) => matchRoute(pattern, pathname) !== null);
}
