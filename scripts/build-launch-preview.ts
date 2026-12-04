import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { build, transform, type Plugin } from "esbuild";
import { compile } from "@tailwindcss/node";
import ts from "typescript";
import { BROWSER_DEMO_SPECS, findBrowserDemoSpec, type BrowserDemoSpec, type FocusDemoSpec } from "../src/lib/browser-version-demos";

/**
 * Builds the browser-only historical demos in public/demos/<sha>. Each demo bundles the real
 * source of its commit (via `git archive`) with small adapters for Next.js, the API client and
 * images, so it runs as static files with no server, account or network access.
 *
 *   npm run demos:preview                 # every registered demo
 *   npm run demos:preview -- --sha 3c27ef5
 *   npm run demos:preview -- --surface app    # only whole-app demos
 *
 * To add a demo, register it in src/lib/browser-version-demos.ts: `workspace` reuses the
 * launch-era library preview; `focus` mounts only the routes listed in the spec.
 */

const root = process.cwd();
const adapters = path.join(root, "src/components/version-history/launch-preview");
const FONT_WEIGHTS = [400, 500, 600, 700, 800];

/**
 * Files every demo shares, kept once in public/demos/_shared: the sample cover, the Manrope font
 * and its licence, and vendor bundles. Demos compile against this repo's installed React and
 * Three.js either way, so loading them from one shared file runs exactly the same code.
 */
const SHARED = path.join(root, "public/demos/_shared");
const SHARED_ASSETS = ["cover.jpg", "OFL.txt", ...FONT_WEIGHTS.map((weight) => `manrope-${weight}.ttf`)];
const VENDORS = {
  "vendor.js": ["react", "react/jsx-runtime", "react-dom", "react-dom/client"],
  "vendor-three.js": ["three"],
  // Whole-app demos only: the large libraries every version of the app imports in full.
  "vendor-app.js": [
    "lucide-react", "lucide-react/dynamic", "zod", "sonner", "@tanstack/react-query", "@supabase/postgrest-js",
    "@codemirror/state", "@codemirror/view", "@codemirror/commands", "@codemirror/language", "@codemirror/autocomplete",
    "@codemirror/lang-markdown", "@lezer/common", "@lezer/markdown", "@lezer/highlight",
  ],
} as const;
const APP_ONLY_VENDOR = "vendor-app.js";
const MIGRATIONS_FILE = "migrations.js";
const VENDOR_GLOBAL = "__amethystDemoVendor";
const vendorFileOf = (id: string) => Object.entries(VENDORS).find(([, ids]) => (ids as readonly string[]).includes(id))?.[0] ?? null;

/** Builds each vendor bundle once; it registers its packages on a global the demos read from. */
async function buildVendors() {
  mkdirSync(SHARED, { recursive: true });
  for (const [file, ids] of Object.entries(VENDORS)) {
    const contents = `${ids.map((id, index) => `import * as M${index} from ${JSON.stringify(id)};`).join("\n")}
globalThis.${VENDOR_GLOBAL} = Object.assign(globalThis.${VENDOR_GLOBAL} ?? {}, { ${ids.map((id, index) => `${JSON.stringify(id)}: M${index}`).join(", ")} });`;
    await build({
      stdin: { contents, resolveDir: root, loader: "js" },
      outfile: path.join(SHARED, file),
      bundle: true,
      minify: true,
      format: "iife",
      platform: "browser",
      target: "es2022",
      logLevel: "error",
      define: { "process.env.NODE_ENV": '"production"' },
      // Later vendor bundles share vendor.js's React (it loads first); two Reacts would break hooks.
      plugins: file === "vendor.js" ? [] : [{
        name: "shared-react",
        setup(builder) {
          builder.onResolve({ filter: /^(react|react\/jsx-runtime|react-dom|react-dom\/client)$/ }, (args) => ({ path: args.path, namespace: "shared-react" }));
          builder.onLoad({ filter: /.*/, namespace: "shared-react" }, (args) => ({ contents: `module.exports = globalThis.${VENDOR_GLOBAL}[${JSON.stringify(args.path)}];`, loader: "js" }));
        },
      }],
    });
  }
  for (const asset of SHARED_ASSETS) {
    if (!existsSync(path.join(SHARED, asset))) throw new Error(`public/demos/_shared/${asset} is missing.`);
  }
  await buildPgliteVendor();
  buildMigrationsLibrary();
}

/**
 * The in-browser database for whole-app demos. Its WebAssembly and data files are embedded (base64) so
 * a demo never needs a network request and its CSP can keep connect-src 'none'.
 */
async function buildPgliteVendor() {
  const dist = path.join(root, "node_modules/@electric-sql/pglite/dist");
  const asset = (file: string) => JSON.stringify(readFileSync(path.join(dist, file)).toString("base64"));
  await build({
    stdin: {
      contents: `import { PGlite } from "@electric-sql/pglite";
globalThis.__amethystDemoPglite = { PGlite, assets: { pgliteWasm: ${asset("pglite.wasm")}, initdbWasm: ${asset("initdb.wasm")}, fsBundle: ${asset("pglite.data")}, unaccent: ${asset("unaccent.tar.gz")} } };`,
      resolveDir: root,
      loader: "js",
    },
    outfile: path.join(SHARED, "vendor-pglite.js"),
    bundle: true,
    minify: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    logLevel: "error",
    define: { "import.meta.url": '"demo-asset:/pglite/"' },
    // PGlite's Node-only branches import these dynamically; they never run in a browser.
    external: ["node:*", "fs", "path", "url", "zlib", "stream", "crypto", "module", "worker_threads"],
  });
}

// ---- whole-app demos ---------------------------------------------------------------------------


/** App Router directory segments → a pattern for routes.ts (route groups vanish, [x] → :x, [...x] → *x). */
function routePattern(segments: string[]) {
  const parts = segments.filter((segment) => !(segment.startsWith("(") && segment.endsWith(")"))).map((segment) => {
    if (segment.startsWith("[[...")) return `*?${segment.slice(5, -2)}`;
    if (segment.startsWith("[...")) return `*${segment.slice(4, -1)}`;
    if (segment.startsWith("[")) return `:${segment.slice(1, -1)}`;
    return segment;
  });
  return `/${parts.join("/")}`;
}

/** Static segments beat dynamic ones, which beat catch-alls, as in the App Router. */
const routeRank = (pattern: string) => pattern.split("/").filter(Boolean).map((part) => (part.startsWith("*?") ? 3 : part.startsWith("*") ? 2 : part.startsWith(":") ? 1 : 0));
function compareRoutes(a: string, b: string) {
  const left = routeRank(a);
  const right = routeRank(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    if (left[index] === undefined) return right[index] >= 2 ? -1 : -1;
    if (right[index] === undefined) return 1;
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

type AppFiles = { pages: { pattern: string; page: string; layouts: string[]; notFound: string | null }[]; routes: { pattern: string; file: string }[]; rootNotFound: string | null };

function scanApp(snapshot: string): AppFiles {
  const appDir = path.join(snapshot, "src/app");
  const pages: AppFiles["pages"] = [];
  const routes: AppFiles["routes"] = [];
  const walk = (dir: string, segments: string[], layouts: string[], notFound: string | null) => {
    const entries = readdirSync(dir);
    const file = (name: string) => entries.find((entry) => new RegExp(`^${name}\\.(tsx|ts|jsx|js)$`).test(entry));
    const layout = file("layout");
    const template = file("template");
    const chain = [...layouts, ...(layout ? [path.join(dir, layout)] : []), ...(template ? [path.join(dir, template)] : [])];
    const missing = file("not-found");
    const nearest = missing ? path.join(dir, missing) : notFound;
    const page = file("page");
    const route = file("route");
    if (page) pages.push({ pattern: routePattern(segments), page: path.join(dir, page), layouts: chain, notFound: nearest });
    if (route) routes.push({ pattern: routePattern(segments), file: path.join(dir, route) });
    for (const entry of entries) {
      const full = path.join(dir, entry);
      // Parallel (@slot) and intercepting ((.)x) routes and private folders aren't part of demos.
      if (!statSync(full).isDirectory() || entry.startsWith("@") || entry.startsWith("_") || /^\(\.+\)/.test(entry)) continue;
      walk(full, [...segments, entry], chain, nearest);
    }
  };
  walk(appDir, [], [], null);
  pages.sort((a, b) => compareRoutes(a.pattern, b.pattern));
  routes.sort((a, b) => compareRoutes(a.pattern, b.pattern));
  const rootMissing = readdirSync(appDir).find((entry) => /^not-found\.(tsx|ts|jsx|js)$/.test(entry));
  return { pages, routes, rootNotFound: rootMissing ? path.join(appDir, rootMissing) : null };
}

const sqlHash = (sql: string) => createHash("sha256").update(sql).digest("hex").slice(0, 16);

/**
 * Every migration any whole-app demo needs, stored once by content hash (most migrations are the same
 * across many commits); each demo lists the hashes it applies, in order.
 */
function buildMigrationsLibrary() {
  const library: Record<string, string> = {};
  for (const spec of BROWSER_DEMO_SPECS) {
    if (spec.surface !== "app") continue;
    for (const sql of migrationsOf(spec.sha)) library[sqlHash(sql)] = sql;
  }
  writeFileSync(path.join(SHARED, MIGRATIONS_FILE), `globalThis.__amethystDemoSql=${JSON.stringify(library)};`, "utf8");
}

/** The commit's migrations, minus extensions a browser database doesn't need (scheduled jobs, HTTP). */
function migrationsOf(sha: string) {
  const files = execFileSync("git", ["ls-tree", "--name-only", sha, "supabase/migrations/"], { encoding: "utf8" }).split("\n").filter((file) => file.endsWith(".sql")).sort();
  return files.map((file) => execFileSync("git", ["show", `${sha}:${file}`], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    .replace(/create extension if not exists (pg_cron|pg_net)[^;]*;/gi, ""));
}

function appManifestModule(files: AppFiles, sha: string) {
  const modules = new Map<string, string>();
  const ref = (file: string) => {
    if (!modules.has(file)) modules.set(file, `M${modules.size}`);
    return modules.get(file)!;
  };
  const pages = files.pages.map((page) => `{ pattern: ${JSON.stringify(page.pattern)}, page: ${ref(page.page)}.default, layouts: [${page.layouts.map((layout) => `${ref(layout)}.default`).join(", ")}], notFound: ${page.notFound ? `${ref(page.notFound)}.default` : "null"} }`);
  const routes = files.routes.map((route) => `{ pattern: ${JSON.stringify(route.pattern)}, module: ${ref(route.file)} }`);
  const rootNotFound = files.rootNotFound ? `${ref(files.rootNotFound)}.default` : "null";
  return `${[...modules].map(([file, name]) => `import * as ${name} from ${JSON.stringify(file)};`).join("\n")}
export const PAGES = [${pages.join(",\n")}];
export const API_ROUTES = [${routes.join(",\n")}];
export const ROOT_NOT_FOUND = ${rootNotFound};
export const MIGRATIONS = ${JSON.stringify(migrationsOf(sha).map(sqlHash))};
`;
}

/** Registers a server module's top-level functions so the renderer resolves them instead of React. */
function markServerModule(source: string, filename: string) {
  const parsed = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, false, filename.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const directive = parsed.statements[0];
  if (directive && ts.isExpressionStatement(directive) && ts.isStringLiteral(directive.expression) && directive.expression.text === "use client") return source;
  const names: string[] = [];
  for (const statement of parsed.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name && statement.body) names.push(statement.name.text);
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.initializer && (ts.isArrowFunction(declaration.initializer) || ts.isFunctionExpression(declaration.initializer))) names.push(declaration.name.text);
      }
    }
  }
  if (!names.length) return source;
  return `${source}\n;for (const __demoFn of [${names.join(", ")}]) if (typeof __demoFn === "function") (globalThis.__demoServerFns ??= new WeakSet()).add(__demoFn);\n`;
}

/** Demo stand-ins for the commit's environment: no real URL or key ever enters a demo bundle. */
function demoEnv(snapshot: string) {
  const names = new Set<string>();
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) visit(full);
      else if (/\.[jt]sx?$/.test(entry)) {
        const source = readFileSync(full, "utf8");
        for (const match of source.matchAll(/process\.env\.([A-Z0-9_]+)/g)) names.add(match[1]);
        // Environment schemas (z.object({ APP_URL: z.url(), … }).parse(process.env)) name variables as keys.
        if (/(^|\/)env[^/]*\.ts$/.test(full) || /[pP]arse\(process\.env\)/.test(source)) {
          for (const match of source.matchAll(/^\s*([A-Z][A-Z0-9_]{2,})\s*:/gm)) names.add(match[1]);
          for (const match of source.matchAll(/"([A-Z][A-Z0-9]*_[A-Z0-9_]+)"/g)) names.add(match[1]);
        }
      }
    }
  };
  visit(path.join(snapshot, "src"));
  const env: Record<string, string> = { NODE_ENV: "production" };
  for (const name of names) {
    if (name === "NODE_ENV" || /^(VERCEL|SENTRY|LIGHTHOUSE|VERSION_DEMO)/.test(name)) continue;
    if (/(URL|ENDPOINT)$/.test(name)) env[name] = "https://demo.invalid";
    else if (/SERVICE|SECRET/.test(name)) env[name] = "demo-service-role-key";
    else if (/KEY|TOKEN/.test(name)) env[name] = "demo-publishable-key";
    else if (name === "ATTACHMENT_STORAGE") env[name] = "supabase";
    else env[name] = "demo";
  }
  return env;
}

/** Packages that only work on a server; demos get a module whose every export says so when used. */
const SERVER_ONLY_PACKAGES = /^(@aws-sdk\/|sharp$|resend$|nodemailer$|@vercel\/|node:|fs$|fs\/promises$|path$|os$|stream$|zlib$|child_process$|net$|tls$|http$|https$|worker_threads$)/;

function libraryModule(source: string, filename: string) {
  const parsed = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const printer = ts.createPrinter();
  const imports = parsed.statements.filter((statement) => ts.isImportDeclaration(statement) &&
    !statement.importClause?.isTypeOnly && ts.isStringLiteral(statement.moduleSpecifier) &&
    /^(next\/link$|lucide-react$|@\/components\/|@\/lib\/collections$)/.test(statement.moduleSpecifier.text));
  const component = parsed.statements.find((statement): statement is ts.FunctionDeclaration => ts.isFunctionDeclaration(statement) &&
    Boolean(statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword)));
  const returned = component?.body?.statements.find(ts.isReturnStatement);
  if (!returned?.expression) throw new Error(`No historical library render found in ${filename}.`);
  return `${imports.map((statement) => printer.printNode(ts.EmitHint.Unspecified, statement, parsed)).join("\n")}\nexport default function HistoricalLibrary({ library, visible, search, collection, slug, categories, categoryCounts }) { return ${printer.printNode(ts.EmitHint.Expression, returned.expression, parsed)}; }`;
}

const ROUTE_EXPORTS = new Set(["metadata", "generateMetadata", "generateStaticParams", "generateViewport", "viewport", "dynamic", "dynamicParams", "revalidate", "runtime"]);
const exportedName = (statement: ts.Statement) => {
  if (!ts.canHaveModifiers(statement) || !ts.getModifiers(statement)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) return null;
  if (ts.isFunctionDeclaration(statement)) return statement.name?.text ?? null;
  if (ts.isVariableStatement(statement)) {
    const [declaration] = statement.declarationList.declarations;
    return ts.isIdentifier(declaration.name) ? declaration.name.text : null;
  }
  return null;
};

/** Auth gates such as `await requireUser();` whose result is unused: a demo has no account to check. */
const AUTH_GATES = new Set(["requireUser", "requireAuth", "requireApiUser"]);
const isAuthGate = (node: ts.Node) => ts.isExpressionStatement(node) && ts.isAwaitExpression(node.expression) &&
  ts.isCallExpression(node.expression.expression) && ts.isIdentifier(node.expression.expression.expression) &&
  AUTH_GATES.has(node.expression.expression.expression.text);

/**
 * Drops what the transformed page no longer uses: local helper functions (such as server loaders
 * replaced by `serverData`) and then import specifiers, so server-only modules stay out.
 */
function pruneUnused(file: ts.SourceFile) {
  const usedIn = (statements: readonly ts.Statement[]) => {
    const used = new Set<string>();
    // Transformed nodes have no parent pointers, so a function's own name is skipped structurally.
    const collect = (node: ts.Node): void => {
      if (ts.isFunctionDeclaration(node)) {
        node.typeParameters?.forEach(collect);
        node.parameters.forEach(collect);
        if (node.type) collect(node.type);
        if (node.body) collect(node.body);
        return;
      }
      if (ts.isIdentifier(node)) used.add(node.text);
      ts.forEachChild(node, collect);
    };
    statements.filter((statement) => !ts.isImportDeclaration(statement)).forEach(collect);
    return used;
  };
  let statements = [...file.statements];
  for (;;) {
    const used = usedIn(statements);
    const next = statements.filter((statement) => !(ts.isFunctionDeclaration(statement) && statement.name && !used.has(statement.name.text) &&
      !ts.getModifiers(statement)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)));
    if (next.length === statements.length) break;
    statements = next;
  }
  const used = usedIn(statements);
  statements = statements.flatMap((statement) => {
    if (!ts.isImportDeclaration(statement) || !statement.importClause || statement.importClause.isTypeOnly) return [statement];
    const clause = statement.importClause;
    const name = clause.name && used.has(clause.name.text) ? clause.name : undefined;
    let bindings = clause.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      const elements = bindings.elements.filter((element) => !element.isTypeOnly && used.has(element.name.text));
      bindings = elements.length ? ts.factory.updateNamedImports(bindings, elements) : undefined;
    } else if (bindings && ts.isNamespaceImport(bindings) && !used.has(bindings.name.text)) bindings = undefined;
    if (!name && !bindings) return [];
    return [ts.factory.updateImportDeclaration(statement, statement.modifiers, ts.factory.updateImportClause(clause, false, name, bindings), statement.moduleSpecifier, statement.attributes)];
  });
  return ts.factory.updateSourceFile(file, statements);
}

/** A JSON value as an expression; printed verbatim, since JSON is valid TypeScript. */
function jsonExpression(value: unknown) {
  return ts.factory.createIdentifier(`(${JSON.stringify(value)})`);
}

/**
 * An App Router page rendered in the browser. Route config and unused auth gates are dropped,
 * `await params` becomes `params`, and `await loader()` becomes the spec's `serverData[loader]`
 * when the spec states what the server would have answered for a demo visitor. Any other `await`
 * means the page loads real server data, and the build stops instead of faking it.
 */
function pageModule(source: string, filename: string, serverData: Readonly<Record<string, unknown>> = {}) {
  const parsed = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const kept = parsed.statements.filter((statement) => !ROUTE_EXPORTS.has(exportedName(statement) ?? ""));
  const transform = (file: ts.SourceFile, visitor: (node: ts.Node, visit: (node: ts.Node) => ts.Node | undefined, context: ts.TransformationContext) => ts.Node | undefined) =>
    ts.transform(file, [(context) => {
      const visit = (node: ts.Node): ts.Node | undefined => visitor(node, visit, context);
      return (root) => ts.visitNode(root, visit) as ts.SourceFile;
    }]).transformed[0];
  const substituted = transform(ts.factory.updateSourceFile(parsed, kept), (node, visit, context) => {
    if (isAuthGate(node)) return undefined;
    if (ts.isAwaitExpression(node) && ts.isCallExpression(node.expression) && ts.isIdentifier(node.expression.expression) &&
      Object.hasOwn(serverData, node.expression.expression.text)) return jsonExpression(serverData[node.expression.expression.text]);
    if (ts.isAwaitExpression(node) && ts.isIdentifier(node.expression) && ["params", "searchParams"].includes(node.expression.text)) return node.expression;
    return ts.visitEachChild(node, visit, context);
  });
  const validated = transform(pruneUnused(substituted), (node, visit, context) => {
    if (ts.isAwaitExpression(node)) throw new Error(`${filename} loads server data (${ts.createPrinter().printNode(ts.EmitHint.Expression, node, parsed)}), so it cannot run in a browser-only demo.`);
    if (ts.isFunctionDeclaration(node) && node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)) {
      return ts.visitEachChild(ts.factory.updateFunctionDeclaration(node, node.modifiers.filter((modifier) => modifier.kind !== ts.SyntaxKind.AsyncKeyword),
        node.asteriskToken, node.name, node.typeParameters, node.parameters, node.type, node.body), visit, context);
    }
    return ts.visitEachChild(node, visit, context);
  });
  return ts.createPrinter().printFile(validated);
}

/** The generated `historical/focus-routes` module: every route of the spec, imported from the snapshot. */
function focusRoutesModule(spec: FocusDemoSpec, snapshot: string) {
  const file = (relative: string) => JSON.stringify(path.join(snapshot, relative));
  const imports: string[] = [];
  const routes = spec.routes.map((route, index) => {
    const base = `path: ${JSON.stringify(route.path)}, label: ${JSON.stringify(route.label)}`;
    if ("game" in route) {
      imports.push(`import R${index} from ${file(route.module)};`);
      return `{ ${base}, kind: "game", game: ${JSON.stringify(route.game)}, Component: R${index} }`;
    }
    if ("page" in route) {
      imports.push(`import R${index} from ${file(route.page)};`);
      return `{ ${base}, kind: "page", Component: R${index} }`;
    }
    if ("adapter" in route) {
      imports.push(`import R${index} from ${JSON.stringify(path.join(adapters, `demo-${route.adapter}.tsx`))};`);
      return `{ ${base}, kind: "component", props: {}, Component: R${index} }`;
    }
    imports.push(`import { ${route.component.export} as R${index} } from ${file(route.component.module)};`);
    return `{ ${base}, kind: "component", props: ${JSON.stringify(route.component.props)}, Component: R${index} }`;
  });
  const arcade = spec.routes.some((route) => "game" in route)
    ? `export { ArcadeProvider } from ${file("src/components/arcade/game-shell.tsx")};`
    : "export const ArcadeProvider = null;";
  return `${imports.join("\n")}\n${arcade}\nexport const ROUTES = [${routes.join(",\n")}];\n`;
}

function exists(file: string) {
  return existsSync(file);
}

async function buildPreview(spec: BrowserDemoSpec) {
  const SHA = spec.sha;
  const shortSha = SHA.slice(0, 7);
  const focus = spec.surface === "focus" ? spec : null;
  const app = spec.surface === "app";
  const legacy = spec.surface === "workspace" && spec.defaultPath === "/";
  const snapshot = mkdtempSync(path.join(tmpdir(), "amethyst-launch-preview-"));
  const output = path.join(root, "public/demos", shortSha);
  const libraryPage = spec.surface !== "workspace" ? null : path.join(snapshot, legacy ? "src/app/(vault)/page.tsx" : "src/app/(vault)/[collection]/page.tsx");
  const pages = new Map(focus?.routes.flatMap((route) => ("page" in route ? [[path.join(snapshot, route.page), route.serverData ?? {}] as const] : [])) ?? []);
  try {
    execFileSync("tar", ["-x", "-C", snapshot], {
      input: execFileSync("git", ["archive", SHA, "src"], { maxBuffer: 64 * 1024 * 1024 }),
    });
    const sources: string[] = [];
    const styles: string[] = [];
    const vendors = new Set<string>();
    const appFiles = app ? scanApp(snapshot) : null;
    if (app) vendors.add("vendor-pglite.js").add(MIGRATIONS_FILE);
    const historical: Plugin = {
      name: "historical-launch",
      setup(builder) {
        builder.onResolve({ filter: /^\.\/media-image$/ }, (args) => args.importer.startsWith(snapshot) ? { path: path.join(adapters, "media.tsx") } : undefined);
        builder.onResolve({ filter: /^historical\/focus-routes$/ }, () => ({ path: "focus-routes", namespace: "preview" }));
        builder.onResolve({ filter: /^historical\/app-manifest$/ }, () => ({ path: "app-manifest", namespace: "preview" }));
        builder.onLoad({ filter: /^app-manifest$/, namespace: "preview" }, () => ({ contents: appManifestModule(appFiles!, SHA), loader: "js", resolveDir: snapshot }));
        if (app) {
          builder.onResolve({ filter: /^@supabase\/(ssr|supabase-js)$/ }, () => ({ path: path.join(adapters, "app-runtime/supabase.ts") }));
          builder.onResolve({ filter: /^(server-only|client-only)$/ }, () => ({ path: "empty", namespace: "preview" }));
          builder.onResolve({ filter: /^crypto$/ }, () => ({ path: path.join(adapters, "node-crypto.ts") }));
          builder.onResolve({ filter: SERVER_ONLY_PACKAGES }, (args) => ({ path: args.path, namespace: "server-only-package" }));
          builder.onLoad({ filter: /.*/, namespace: "server-only-package" }, (args) => ({
            contents: `module.exports = new Proxy(function () {}, { get: (_t, name) => name === "__esModule" ? false : new Proxy(function () { throw new Error(${JSON.stringify(`${args.path} isn't available in demos.`)}); }, { construct() { throw new Error("Server services aren't available in demos."); } }) });`,
            loader: "js",
          }));
        }
        builder.onLoad({ filter: /^empty$/, namespace: "preview" }, () => ({ contents: "", loader: "js" }));
        builder.onResolve({ filter: /^node:crypto$/ }, () => ({ path: path.join(adapters, "node-crypto.ts") }));
        builder.onResolve({ filter: /^(react|react\/jsx-runtime|react-dom|react-dom\/client|three|lucide-react|lucide-react\/dynamic|zod|sonner|@tanstack\/react-query|@supabase\/postgrest-js|@codemirror\/[a-z-]+|@lezer\/[a-z-]+)$/ }, (args) => {
          const file = vendorFileOf(args.path);
          if (!file || (file === APP_ONLY_VENDOR && !app)) return undefined;
          vendors.add(file);
          return { path: args.path, namespace: "vendor" };
        });
        builder.onLoad({ filter: /.*/, namespace: "vendor" }, (args) => ({ contents: `module.exports = globalThis.${VENDOR_GLOBAL}[${JSON.stringify(args.path)}];`, loader: "js" }));
        builder.onResolve({ filter: /^(historical\/|@\/|next\/|next$|server-only$)/ }, (args) => {
          if (args.path === "server-only") throw new Error(`Server code must not enter the static preview (imported by ${args.importer}).`);
          if (app) {
            const stand = { "next/headers": "next-headers.ts", "next/cache": "next-cache.ts", "next/server": "next-server.ts", "next/font/google": "next-font.ts", "next/font/local": "next-font.ts", "next/script": "next-script.tsx", "next/og": "next-script.tsx", "next/error": "next-error.tsx" }[args.path];
            if (stand) return { path: path.join(adapters, "app-runtime", stand) };
          }
          if (args.path === "historical/preview-library" && libraryPage) return { path: libraryPage };
          if (legacy && args.path === "historical/lib/collections") return { path: "legacy-collections", namespace: "preview" };
          if (args.path === "next/link" || args.path === "next/navigation") return { path: path.join(adapters, "navigation.tsx") };
          if (args.path === "next/dynamic") return { path: path.join(adapters, "dynamic.tsx") };
          if (args.path === "next/image") return { path: path.join(adapters, "media.tsx") };
          if (args.path === "@/lib/api-client" && !app) return { path: path.join(adapters, focus ? "focus-api.ts" : "state.ts") };
          if (args.path === "@/components/media/media-image") return { path: path.join(adapters, "media.tsx") };
          if (args.path === "@/components/media/image-url-field" && !app) return { path: path.join(adapters, "media.tsx") };
          if (args.path === "@/lib/supabase/client" && !app) return { path: path.join(adapters, "supabase-client.ts") };
          if (args.path === "next" || args.path.startsWith("next/")) throw new Error(`${args.path} (imported by ${args.importer}) has no browser-only adapter.`);
          const relative = args.path.replace(/^(historical\/|@\/)/, "");
          const base = path.join(snapshot, "src", relative);
          return { path: [".tsx", ".ts", "/index.tsx", "/index.ts"].map((extension) => base + extension).find(exists) ?? base };
        });
        builder.onLoad({ filter: /^legacy-collections$/, namespace: "preview" }, () => ({ contents: "export const COLLECTIONS = {};", loader: "js" }));
        builder.onLoad({ filter: /^focus-routes$/, namespace: "preview" }, () => {
          const contents = focusRoutesModule(focus!, snapshot);
          sources.push(contents);
          return { contents, loader: "js", resolveDir: snapshot };
        });
        builder.onLoad({ filter: /\.css$/ }, (args) => {
          if (!args.path.startsWith(snapshot)) return;
          styles.push(readFileSync(args.path, "utf8"));
          return { contents: "", loader: "js" };
        });
        builder.onLoad({ filter: /\.[cm]?[jt]sx?$/ }, (args) => {
          if (!args.path.startsWith(snapshot) && !args.path.startsWith(adapters + path.sep)) return;
          const original = readFileSync(args.path, "utf8");
          let source = args.path === libraryPage ? libraryModule(original, args.path) : pages.has(args.path) ? pageModule(original, args.path, pages.get(args.path)) : original;
          if (app && args.path.startsWith(snapshot)) source = markServerModule(source, args.path);
          sources.push(source);
          if (!args.path.startsWith(snapshot)) return;
          // Namespace the app's storage keys ("archive:…") so demos never share state with the real app.
          return { contents: source.replace(/(["'`])archive:/g, `$1amethyst:preview:${shortSha}:archive:`), loader: args.path.endsWith(".tsx") ? "tsx" : "ts" };
        });
      },
    };
    // Bundle into a temporary folder first so a failed build never leaves a half-written demo.
    const staging = path.join(snapshot, ".preview-out");
    const bundled = await build({
      metafile: Boolean(process.env.DEMO_METAFILE),
      entryPoints: [path.join(adapters, app ? "app-runtime/app.tsx" : focus ? "focus.tsx" : "preview.tsx")],
      outfile: path.join(staging, "preview.js"),
      bundle: true,
      minify: true,
      jsx: "automatic",
      platform: "browser",
      target: "es2022",
      logLevel: "error",
      nodePaths: [path.join(root, "node_modules")],
      loader: { ".png": "dataurl", ".jpg": "dataurl", ".svg": "dataurl", ".woff2": "dataurl", ".sql": "text" },
      banner: app ? { js: `globalThis.__demoEnv=${JSON.stringify(demoEnv(snapshot))};globalThis.process??={env:globalThis.__demoEnv,nextTick:(f,...a)=>queueMicrotask(()=>f(...a)),cwd:()=>"/",platform:"browser",versions:{}};` } : undefined,
      define: {
        "process.env.NODE_ENV": '"production"',
        "process.env": app ? "globalThis.__demoEnv" : "{}",
        __PREVIEW_SHA__: JSON.stringify(shortSha),
        __PREVIEW_DEFAULT_PATH__: JSON.stringify(spec.defaultPath),
        __PREVIEW_LEGACY__: JSON.stringify(legacy),
        __PREVIEW_ROUTES__: JSON.stringify(app ? appFiles!.pages.map((page) => page.pattern) : focus ? [...focus.routes.map((route) => route.path), ...(focus.routes.some((route) => "game" in route) ? ["/arcade"] : [])] : null),
        __PREVIEW_SCOPE__: JSON.stringify({ label: spec.scope.label, limitations: spec.scope.limitations ?? [] }),
        __PREVIEW_ADMIN__: JSON.stringify(spec.surface === "app" && Boolean(spec.admin)),
      },
      plugins: [historical],
    });
    if (process.env.DEMO_METAFILE) writeFileSync(process.env.DEMO_METAFILE, JSON.stringify(bundled.metafile));
    const compiler = await compile(readFileSync(path.join(snapshot, "src/app/globals.css"), "utf8") + "\n@custom-variant hover (&:hover);\n", {
      base: root,
      onDependency() {},
    });
    const candidates = sources.flatMap((source) => source.split(/[\s"'`]+/)).filter((candidate) => candidate !== "scroll-fade");
    const fonts = FONT_WEIGHTS.map((weight) => `@font-face{font-family:Manrope;font-style:normal;font-weight:${weight};font-display:swap;src:url('../_shared/manrope-${weight}.ttf') format('truetype')}`).join("\n");
    const previewStyles = `\n${fonts}\n:root{--font-manrope:Manrope}body{font-family:Manrope,ui-sans-serif,sans-serif}[data-preview-disabled=true]{opacity:.45!important;cursor:not-allowed}.preview-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 16px;background:#15121b;border-bottom:1px solid #342d43;font-size:12px}.preview-bar>div{display:flex;gap:16px}.preview-bar button,.preview-bar a{display:inline-flex;align-items:center;gap:6px;background:none;color:#ece8f4;border:0;padding:4px 0;cursor:pointer}.preview-bar :focus-visible{outline:2px solid #a57cff;outline-offset:4px}\n`;
    const focusStyles = focus || app ? `.preview-loading{max-width:28rem;margin:18vh auto;padding:0 20px;text-align:center;color:#bfb6cf;font-size:14px}.preview-bar{position:sticky;top:0;z-index:2147483000;color:#ece8f4}.preview-tabs{display:flex;flex-wrap:wrap;gap:4px 14px}.preview-tabs a[aria-current=page]{color:#c9b2ff;text-decoration:underline;text-underline-offset:4px}.preview-about{flex-basis:100%;margin:0;padding:8px 0 2px 18px;list-style:disc;color:#bfb6cf;line-height:1.5}.preview-stage{min-height:calc(100dvh - 45px)}.preview-picker{max-width:44rem;margin:0 auto;padding:48px 20px;color:#ece8f4}.preview-picker-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#a99cc0}.preview-picker h1{margin:6px 0 8px;font-size:28px;font-weight:700}.preview-picker p{color:#bfb6cf;font-size:14px}.preview-picker ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(12rem,1fr));gap:10px;margin-top:24px}.preview-picker a{display:flex;align-items:center;gap:10px;padding:14px 16px;border:1px solid #342d43;border-radius:12px;background:#15121b;color:inherit;font-weight:600}.preview-picker a:hover{border-color:#a57cff}.preview-picker small{margin-left:auto;font-weight:500;color:#a99cc0}\n` : "";
    const css = (await transform(compiler.build(candidates) + styles.join("\n") + previewStyles + focusStyles, { loader: "css", minify: true })).code;

    mkdirSync(output, { recursive: true });
    copyFileSync(path.join(staging, "preview.js"), path.join(output, "preview.js"));
    writeFileSync(path.join(output, "preview.css"), css, "utf8");
    writeFileSync(path.join(output, "index.html"), `<!doctype html>
<html lang="en" class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Amethyst Archives ${shortSha} demo</title><meta name="robots" content="noindex"><link rel="stylesheet" href="./preview.css"></head><body${focus || app ? ' class="bg-background text-foreground antialiased"' : ""}><div id="preview"></div>${[...Object.keys(VENDORS), "vendor-pglite.js", MIGRATIONS_FILE].filter((file) => vendors.has(file)).map((file) => `<script src="../_shared/${file}" defer></script>`).join("")}<script src="./preview.js" defer></script></body></html>`, "utf8");
    writeFileSync(path.join(output, "source.json"), JSON.stringify(app
      ? { sha: SHA, mode: "whole-app-sample-data", scope: spec.scope, pages: appFiles!.pages.length, routeHandlers: appFiles!.routes.length, entry: "src/components/version-history/launch-preview/app-runtime/app.tsx" }
      : focus
      ? { sha: SHA, mode: "focused-static", scope: spec.scope, routes: focus.routes.map((route) => route.path), entry: "src/components/version-history/launch-preview/focus.tsx" }
      : { sha: SHA, mode: "static-fixture", libraryPage: path.relative(snapshot, libraryPage!), entry: "src/components/version-history/launch-preview/preview.tsx" }, null, 2), "utf8");
    // Shared assets live in public/demos/_shared; drop the per-demo copies older builds made.
    for (const asset of SHARED_ASSETS) rmSync(path.join(output, asset), { force: true });
    console.log(`Built browser-only historical ${app ? "whole-app demo" : focus ? `${spec.scope.kind} demo (${spec.scope.label})` : "preview"} from ${shortSha}.`);
  } finally {
    rmSync(snapshot, { recursive: true, force: true });
  }
}

async function main() {
  const shaIndex = process.argv.indexOf("--sha");
  const surfaceIndex = process.argv.indexOf("--surface");
  const requested = shaIndex >= 0 ? findBrowserDemoSpec(process.argv[shaIndex + 1] ?? "") : null;
  if (shaIndex >= 0 && !requested) throw new Error("Choose a registered historical preview commit.");
  const surface = surfaceIndex >= 0 ? process.argv[surfaceIndex + 1] : null;
  await buildVendors();
  const failures: string[] = [];
  for (const spec of requested ? [requested] : BROWSER_DEMO_SPECS.filter((candidate) => !surface || candidate.surface === surface)) {
    try {
      await buildPreview(spec);
    } catch (error) {
      failures.push(spec.sha.slice(0, 7));
      console.error(`Could not build ${spec.sha.slice(0, 7)}:`, error instanceof Error ? error.message : error);
    }
  }
  if (failures.length) throw new Error(`Failed demos: ${failures.join(", ")}. Fix them or remove them from BROWSER_DEMO_SPECS.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
