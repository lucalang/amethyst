import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { transform, type Loader, type TransformOptions } from "esbuild";
import ts from "typescript";

/**
 * Historical demos share most of their code: a commit usually changes a handful of files. Instead of one
 * standalone bundle and stylesheet per demo, every module is compiled on its own, every style rule is kept
 * as is, and each is stored once in shared packs (public/demos/_shared/js). Large data literals (the
 * changelog's releases, the Version History catalog) are split out too, so a release written once is
 * stored once.
 *
 * A demo is then just its index.html: a JSON config (entry module, globals, which rules in which order)
 * and <script> tags for the packs it needs. runtime.js is a tiny CommonJS-style registry and boot.js
 * starts the demo; demos allow no inline scripts, eval or network requests, so everything is plain files.
 */

export const hash = (text: string | Uint8Array, length = 12) => createHash("sha256").update(text).digest("hex").slice(0, length);

/** A compiled module: `code` is `function(require,module,exports){…}`; `lits` are its shared data literals. */
export type Unit = { id: string; deps: Record<string, string>; code: string; lits: Record<string, string> };

/** What one demo needs from the linker. `units` are unit hashes; `entry` is the module id to run. */
export type DemoRecord = {
  key: string;
  sha: string;
  shortSha: string;
  title: string;
  bodyClass: string | null;
  vendors: string[];
  entry: string;
  units: string[];
  css: string;
  /** Set on globalThis before the demo's modules run (`ns`→__demoNs, `preview`→__demoPreview, `env`→__demoEnv and process.env). */
  globals: { ns: string; preview: unknown; env: Record<string, string> | null };
  source: unknown;
};

// ---- compiling one module ----------------------------------------------------------------------

/** esbuild's CommonJS interop helpers; each module would otherwise repeat them, so runtime.js defines them once. */
let helperTexts: Promise<Map<string, string>> | null = null;
function canonicalHelpers() {
  helperTexts ??= transform(`import d from "a"; import * as n from "b"; export * from "c"; export const v = [d, n];`, { format: "cjs", target: "es2022" })
    .then(({ code }) => new Map(topLevelHelpers(code).map((helper) => [helper.name, helper.text])));
  return helperTexts;
}

function topLevelHelpers(code: string) {
  const parsed = ts.createSourceFile("module.js", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  return parsed.statements.flatMap((statement) => {
    if (!ts.isVariableStatement(statement) || statement.declarationList.declarations.length !== 1) return [];
    const [declaration] = statement.declarationList.declarations;
    if (!ts.isIdentifier(declaration.name) || !/^__[A-Za-z]+$/.test(declaration.name.text)) return [];
    return [{ name: declaration.name.text, text: statement.getText(parsed), start: statement.getStart(parsed), end: statement.end }];
  });
}

export async function runtimeHelpers() {
  return [...(await canonicalHelpers()).values()].join("\n");
}

export type CompileInput = { contents: string | Uint8Array; loader: Loader; define: Record<string, string>; tsconfigRaw?: TransformOptions["tsconfigRaw"]; name: string };

/** Literals smaller than this stay inline; larger pure ones up to FRAGMENT_MAX become shared fragments. */
const FRAGMENT_MIN = 256;
const FRAGMENT_MAX = 8 * 1024;
/** Only modules this large are searched for data literals; smaller ones gain nothing from it. */
const FRAGMENT_MODULE_MIN = 16 * 1024;

/**
 * Compiles a module to a CommonJS function: TypeScript/JSX stripped, imports turned into `require`
 * (dynamic `import()` included) and minified, with the same define/target/JSX settings as the bundle.
 */
export async function compileModule(input: CompileInput): Promise<{ code: string; lits: Record<string, string>; requires: string[] }> {
  const empty = input.loader === "css" || input.loader === "empty";
  const first = await transform(empty ? "" : input.contents, {
    loader: empty ? "js" : input.loader,
    format: "cjs",
    jsx: "automatic",
    target: "es2022",
    define: input.define,
    supported: { "dynamic-import": false },
    tsconfigRaw: input.tsconfigRaw,
    logLevel: "silent",
  });
  const helpers = await canonicalHelpers();
  let body = first.code;
  for (const helper of topLevelHelpers(body).reverse()) {
    if (helpers.get(helper.name) === helper.text) body = body.slice(0, helper.start) + body.slice(helper.end);
  }
  const requires = [...body.matchAll(/\brequire\((["'])([^"'\n]+)\1\)/g)].map((match) => match[2]);
  // Assigned so the minifier keeps the (otherwise unused) function; the assignment is cut off again below.
  const minified = await transform(`__demoModule=function(require,module,exports){${body}\n}`, { loader: "js", minify: true, target: "es2022", logLevel: "silent" });
  const wrapped = /^__demoModule=(function\([\s\S]*\});?\s*$/.exec(minified.code);
  if (!wrapped) throw new Error(`Could not wrap ${input.name} as a demo module.`);
  return { ...extractLiterals(wrapped[1]), requires };
}

/** A literal with no references (strings, numbers, booleans, null and arrays/objects of them). */
function isPureLiteral(node: ts.Node): boolean {
  if (ts.isStringLiteral(node) || ts.isNumericLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return true;
  if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword || node.kind === ts.SyntaxKind.NullKeyword) return true;
  if (ts.isPrefixUnaryExpression(node)) return isPureLiteral(node.operand);
  if (ts.isVoidExpression(node) || ts.isParenthesizedExpression(node)) return isPureLiteral(node.expression);
  if (ts.isArrayLiteralExpression(node)) return node.elements.every((element) => ts.isOmittedExpression(element) || isPureLiteral(element));
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.every((property) => ts.isPropertyAssignment(property) && !ts.isComputedPropertyName(property.name) &&
      (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name) || ts.isNumericLiteral(property.name)) && isPureLiteral(property.initializer));
  }
  return false;
}

/**
 * Moves large pure literals out of a module into fragments (`__demoLit("hash")` returns a fresh copy, just
 * as evaluating the literal would). Big arrays and objects are split element by element, so data that grows
 * over time (a list of releases) shares every unchanged element with earlier versions.
 */
function extractLiterals(code: string) {
  const lits: Record<string, string> = {};
  if (code.length < FRAGMENT_MODULE_MIN) return { code, lits };
  const parsed = ts.createSourceFile("module.js", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const edits: { start: number; end: number; text: string }[] = [];
  const isName = (node: ts.Node) => {
    const parent = node.parent;
    return (ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent) ||
      ts.isGetAccessor(parent) || ts.isSetAccessor(parent) || ts.isEnumMember(parent)) && parent.name === node;
  };
  const visit = (node: ts.Node): void => {
    const splittable = ts.isArrayLiteralExpression(node) || ts.isObjectLiteralExpression(node);
    const candidate = splittable || ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
    if (candidate && !isName(node) && !ts.isExpressionStatement(node.parent) && !ts.isTaggedTemplateExpression(node.parent)) {
      const start = node.getStart(parsed);
      const size = node.end - start;
      if (size >= FRAGMENT_MIN && isPureLiteral(node) && (size <= FRAGMENT_MAX || !splittable)) {
        const text = code.slice(start, node.end);
        const key = hash(text);
        lits[key] = text;
        edits.push({ start, end: node.end, text: `${/[\w$]/.test(code[start - 1]) ? " " : ""}__demoLit("${key}")` });
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  let result = code;
  for (const edit of edits.reverse()) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  return { code: result, lits };
}

// ---- styles ------------------------------------------------------------------------------------

/** Top-level statements of minified CSS: at-rule statements (`…;`) and blocks (`…{…}`), comments kept with the next. */
function cssStatements(css: string) {
  const statements: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < css.length; index += 1) {
    const char = css[index];
    if (char === '"' || char === "'") {
      for (index += 1; index < css.length && css[index] !== char; index += css[index] === "\\" ? 2 : 1);
    } else if (char === "/" && css[index + 1] === "*") {
      index = css.indexOf("*/", index + 2) + 1;
      if (index === 0) throw new Error("Unterminated comment in demo CSS.");
    } else if (char === "{") depth += 1;
    else if (char === "}" || (char === ";" && depth === 0)) {
      if (char === "}") depth -= 1;
      if (depth === 0) {
        statements.push(css.slice(start, index + 1));
        start = index + 1;
      }
    }
  }
  if (depth !== 0) throw new Error("Unbalanced braces in demo CSS.");
  if (css.slice(start).trim()) statements.push(css.slice(start));
  return statements;
}

/**
 * A stylesheet as its rules, each written `layer|rule`. Named `@layer` blocks are split into their rules:
 * `@layer x{a}` followed by `@layer x{b}` is the same as `@layer x{ab}`.
 */
export function cssRules(css: string) {
  return cssStatements(css).flatMap((statement) => {
    const layer = /^@layer ([\w-]+)\{/.exec(statement);
    return layer ? cssStatements(statement.slice(layer[0].length, -1)).map((rule) => `${layer[1]}|${rule}`) : [`|${statement}`];
  });
}

/** Rules back to a stylesheet, opening a layer block once per run of rules in the same layer (as runtime.js does). */
function joinCssRules(rules: string[]) {
  let css = "";
  let open = "";
  for (const rule of rules) {
    const bar = rule.indexOf("|");
    const layer = rule.slice(0, bar);
    if (layer !== open) css += `${open ? "}" : ""}${layer ? `@layer ${layer}{` : ""}`;
    open = layer;
    css += rule.slice(bar + 1);
  }
  return css + (open ? "}" : "");
}

/**
 * One order for every rule of every demo, so each demo's stylesheet is a subsequence of it and can be
 * stored as runs of positions. Each demo is merged in with a longest increasing subsequence: its rules
 * already in the order keep their place, the others are inserted right after their predecessor. A rule
 * two demos order differently simply appears twice.
 */
export function cssOrder(sheets: string[][]) {
  type Entry = { rule: string };
  let order: Entry[] = [];
  const uses = sheets.map((sheet) => {
    const positions = new Map<string, number[]>();
    order.forEach((entry, index) => (positions.get(entry.rule) ?? positions.set(entry.rule, []).get(entry.rule)!).push(index));
    // Candidates per rule in decreasing order, so a strictly increasing subsequence takes at most one each.
    const candidates = sheet.flatMap((rule, at) => [...(positions.get(rule) ?? [])].reverse().map((position) => ({ at, position })));
    const tails: number[] = [];
    const previous: number[] = [];
    candidates.forEach((candidate, index) => {
      let low = 0;
      let high = tails.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (candidates[tails[middle]].position < candidate.position) low = middle + 1;
        else high = middle;
      }
      previous[index] = low > 0 ? tails[low - 1] : -1;
      tails[low] = index;
    });
    const matched = new Map<number, number>();
    for (let index = tails.length ? tails[tails.length - 1] : -1; index >= 0; index = previous[index]) matched.set(candidates[index].at, candidates[index].position);
    const after = new Map<number, Entry[]>();
    const used: Entry[] = [];
    let last = -1;
    sheet.forEach((rule, at) => {
      if (matched.has(at)) {
        last = matched.get(at)!;
        used.push(order[last]);
      } else {
        const entry = { rule };
        (after.get(last) ?? after.set(last, []).get(last)!).push(entry);
        used.push(entry);
      }
    });
    order = [...(after.get(-1) ?? []), ...order.flatMap((entry, index) => [entry, ...(after.get(index) ?? [])])];
    return used;
  });
  const indexOf = new Map(order.map((entry, index) => [entry, index]));
  return {
    rules: order.map((entry) => entry.rule),
    // Each demo as [gap, length, gap, length…]: skip `gap` positions after the previous run, then take `length`.
    runs: uses.map((used) => {
      const runs: number[] = [];
      let end = 0;
      for (const position of used.map((entry) => indexOf.get(entry)!)) {
        if (position < end) throw new Error("Demo styles are out of order.");
        if (runs.length && position === end) runs[runs.length - 1] += 1;
        else runs.push(position - end, 1);
        end = position + 1;
      }
      return runs;
    }),
  };
}

// ---- packing -----------------------------------------------------------------------------------

/**
 * What one more file costs a demo, in downloaded bytes: its request, and the compression it loses by being
 * compressed apart from the rest. Two packs are merged when that saves more than the merged pack wastes.
 */
const FILE_COST = 64 * 1024;

type Item = { kind: "module" | "lit" | "rule"; key: string; text: string };
type Group = { items: Item[]; size: number; demos: Uint32Array; users: number; alive: boolean };

const demoSet = (demos: Iterable<number>, count: number) => {
  const set = new Uint32Array(Math.ceil(count / 32));
  for (const demo of demos) set[demo >> 5] |= 1 << (demo & 31);
  return set;
};
const bits = (value: number) => {
  value -= (value >>> 1) & 0x55555555;
  value = (value & 0x33333333) + ((value >>> 2) & 0x33333333);
  return (((value + (value >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
/** Change in bytes downloaded across all demos if `a` and `b` became one pack (negative: worth merging). */
function mergeGain(a: Group, b: Group) {
  let both = 0;
  for (let word = 0; word < a.demos.length; word += 1) both += bits(a.demos[word] & b.demos[word]);
  return a.size * (b.users - both) + b.size * (a.users - both) - FILE_COST * both;
}

/** A binary min-heap of candidate merges. */
class Heap<T> {
  private items: { cost: number; value: T }[] = [];
  get size() { return this.items.length; }
  push(cost: number, value: T) {
    const items = this.items;
    items.push({ cost, value });
    for (let index = items.length - 1; index > 0;) {
      const parent = (index - 1) >> 1;
      if (items[parent].cost <= items[index].cost) break;
      [items[parent], items[index]] = [items[index], items[parent]];
      index = parent;
    }
  }
  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop()!;
    if (items.length) {
      items[0] = last;
      for (let index = 0; ;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < items.length && items[left].cost < items[smallest].cost) smallest = left;
        if (right < items.length && items[right].cost < items[smallest].cost) smallest = right;
        if (smallest === index) break;
        [items[smallest], items[index]] = [items[index], items[smallest]];
        index = smallest;
      }
    }
    return top;
  }
}

/**
 * Items used by exactly the same demos start as one group; then, best first, groups are merged while
 * merging lowers the total that demos download (see FILE_COST).
 */
function pack(items: Map<string, { item: Item; demos: Set<number> }>, demoCount: number) {
  const exact = new Map<string, Group>();
  for (const { item, demos } of items.values()) {
    const key = [...demos].sort((a, b) => a - b).join(",");
    if (!exact.has(key)) exact.set(key, { items: [], size: 0, demos: demoSet(demos, demoCount), users: demos.size, alive: true });
    const group = exact.get(key)!;
    group.items.push(item);
    group.size += item.text.length;
  }
  const groups = [...exact.values()];
  const heap = new Heap<[Group, Group]>();
  for (let a = 0; a < groups.length; a += 1) {
    for (let b = a + 1; b < groups.length; b += 1) {
      const gain = mergeGain(groups[a], groups[b]);
      if (gain < 0) heap.push(gain, [groups[a], groups[b]]);
    }
  }
  while (heap.size) {
    const [a, b] = heap.pop().value;
    if (!a.alive || !b.alive) continue;
    a.alive = b.alive = false;
    const merged: Group = { items: [...a.items, ...b.items], size: a.size + b.size, demos: a.demos.map((word, index) => word | b.demos[index]), users: 0, alive: true };
    for (const word of merged.demos) merged.users += bits(word);
    for (const other of groups) {
      if (!other.alive) continue;
      const gain = mergeGain(merged, other);
      if (gain < 0) heap.push(gain, [merged, other]);
    }
    groups.push(merged);
  }
  return groups.filter((group) => group.alive);
}

// ---- linking -----------------------------------------------------------------------------------

const escapeJsonForHtml = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** Short, stable names for module ids in packs (the full ids live in the build cache). */
function shortNames(ids: Iterable<string>) {
  const names = new Map<string, string>();
  const taken = new Map<string, string>();
  for (const id of [...new Set(ids)].sort()) {
    const name = BigInt(`0x${hash(id, 15)}`).toString(36).slice(0, 6);
    if (taken.has(name)) throw new Error(`Module ids ${taken.get(name)} and ${id} share the short name ${name}.`);
    taken.set(name, id);
    names.set(id, name);
  }
  return names;
}

const RUNTIME = `
(() => {
  const definitions = Object.create(null), literals = Object.create(null), rules = Object.create(null), cache = Object.create(null);
  let selected = {};
  const load = (id) => {
    if (cache[id]) return cache[id].exports;
    const versions = definitions[id];
    const keys = versions ? Object.keys(versions) : [];
    const definition = versions && versions[keys.length === 1 ? keys[0] : selected[id]];
    if (!definition) throw new Error("Demo module " + id + " is missing.");
    const [deps, factory] = definition;
    const module = (cache[id] = { exports: {} });
    const require = (specifier) => {
      if (!(specifier in deps)) throw new Error("Demo module " + id + " requires unknown " + specifier + ".");
      return load(deps[specifier]);
    };
    factory.call(module.exports, require, module, module.exports);
    return module.exports;
  };
  globalThis.__demoDefine = (modules, fragments, styles) => {
    for (const key in modules) {
      const dot = key.indexOf(".");
      (definitions[key.slice(0, dot)] ??= Object.create(null))[key.slice(dot + 1)] = modules[key];
    }
    Object.assign(literals, fragments);
    for (const start in styles) styles[start].forEach((rule, offset) => (rules[+start + offset] = rule));
  };
  globalThis.__demoLit = (key) => literals[key]();
  globalThis.__demoBoot = () => {
    const config = JSON.parse(document.getElementById("demo-config").textContent);
    selected = config.select;
    globalThis.__demoNs = config.ns;
    globalThis.__demoPreview = config.preview;
    if (config.env) {
      globalThis.__demoEnv = config.env;
      globalThis.process ??= { env: config.env, nextTick: (f, ...a) => queueMicrotask(() => f(...a)), cwd: () => "/", platform: "browser", versions: {} };
    }
    let css = "", open = "", position = 0;
    for (let run = 0; run < config.css.length; run += 2) {
      position += config.css[run];
      for (const end = position + config.css[run + 1]; position < end; position += 1) {
        const rule = rules[position], bar = rule.indexOf("|"), layer = rule.slice(0, bar);
        if (layer !== open) css += (open ? "}" : "") + (layer ? "@layer " + layer + "{" : "");
        open = layer;
        css += rule.slice(bar + 1);
      }
    }
    const style = document.createElement("style");
    style.textContent = css + (open ? "}" : "");
    document.head.append(style);
    load(config.entry);
  };
})();`;

/**
 * Writes every demo's index.html, the shared packs in _shared/js, and _shared/runtime.js and boot.js.
 * Packs are named by content hash; ones no demo references anymore are removed.
 */
export async function linkDemos(records: DemoRecord[], readUnit: (hash: string) => Unit, demosDir: string) {
  const shared = path.join(demosDir, "_shared");
  const jsDir = path.join(shared, "js");
  mkdirSync(jsDir, { recursive: true });
  const written = new Set<string>();
  const write = (file: string, contents: string) => {
    written.add(file);
    if (existsSync(file) && readFileSync(file, "utf8") === contents) return;
    writeFileSync(`${file}.tmp`, contents, "utf8");
    renameSync(`${file}.tmp`, file);
  };
  write(path.join(shared, "runtime.js"), (await transform(`${await runtimeHelpers()}\n${RUNTIME}`, { loader: "js", minify: true, target: "es2022" })).code);
  write(path.join(shared, "boot.js"), "__demoBoot();\n");

  const items = new Map<string, { item: Item; demos: Set<number> }>();
  const use = (demo: number, kind: Item["kind"], key: string, text: () => string) => {
    const id = `${kind}:${key}`;
    if (!items.has(id)) items.set(id, { item: { kind, key, text: text() }, demos: new Set() });
    items.get(id)!.demos.add(demo);
  };

  const units = new Map<string, Unit>();
  for (const unitHash of new Set(records.flatMap((record) => record.units))) units.set(unitHash, readUnit(unitHash));
  const names = shortNames([...units.values()].flatMap((unit) => [unit.id, ...Object.values(unit.deps)]));
  const versionOf = (unitHash: string) => unitHash.slice(0, 6);
  const versions = new Set<string>();
  for (const [unitHash, unit] of units) {
    const name = `${unit.id}.${versionOf(unitHash)}`;
    if (versions.has(name)) throw new Error(`Two versions of ${unit.id} share the version name ${versionOf(unitHash)}.`);
    versions.add(name);
  }

  records.forEach((record, demo) => {
    const ids = new Set<string>();
    for (const unitHash of record.units) {
      const unit = units.get(unitHash)!;
      if (ids.has(unit.id)) throw new Error(`${record.shortSha} has two versions of ${unit.id}.`);
      ids.add(unit.id);
      const deps = Object.fromEntries(Object.entries(unit.deps).map(([specifier, id]) => [specifier, names.get(id)!]));
      use(demo, "module", `${names.get(unit.id)}.${versionOf(unitHash)}`, () => `[${JSON.stringify(deps)},${unit.code}]`);
      for (const [key, text] of Object.entries(unit.lits)) use(demo, "lit", key, () => `()=>(${text})`);
    }
  });
  const sheets = records.map((record) => cssRules(record.css));
  const styles = cssOrder(sheets);
  const ruleUsers = styles.rules.map(() => [] as number[]);
  const positionsOf = styles.runs.map((runs, demo) => {
    const positions: number[] = [];
    let position = 0;
    for (let run = 0; run < runs.length; run += 2) {
      position += runs[run];
      for (let count = 0; count < runs[run + 1]; count += 1, position += 1) {
        positions.push(position);
        ruleUsers[position].push(demo);
      }
    }
    if (joinCssRules(positions.map((at) => styles.rules[at])) !== joinCssRules(sheets[demo])) throw new Error(`${records[demo].shortSha}'s styles don't survive packing.`);
    return positions;
  });
  // Neighbouring rules used by the same demos travel together, keyed by the first one's position.
  const blockOf: number[] = [];
  styles.rules.forEach((_, position) => {
    blockOf[position] = position > 0 && ruleUsers[position].join() === ruleUsers[position - 1].join() ? blockOf[position - 1] : position;
  });
  const blockEnd = new Map<number, number>();
  blockOf.forEach((start, position) => blockEnd.set(start, position + 1));
  positionsOf.forEach((positions, demo) => {
    for (const position of positions) {
      const start = blockOf[position];
      use(demo, "rule", String(start), () => JSON.stringify(styles.rules.slice(start, blockEnd.get(start))));
    }
  });

  const groups = pack(items, records.length);
  const packsOf = records.map(() => [] as string[]);
  for (const group of groups) {
    const section = (kind: Item["kind"]) => `{${group.items.filter((item) => item.kind === kind).sort((a, b) => a.key.localeCompare(b.key)).map((item) => `${JSON.stringify(item.key)}:${item.text}`).join(",")}}`;
    const text = `__demoDefine(${section("module")},${section("lit")},${section("rule")});\n`;
    const name = `${hash(text)}.js`;
    write(path.join(jsDir, name), text);
    records.forEach((_, demo) => {
      if (group.demos[demo >> 5] & (1 << (demo & 31))) packsOf[demo].push(name);
    });
  }

  let loaded = 0;
  let needed = 0;
  for (const { item, demos } of items.values()) needed += item.text.length * demos.size;
  records.forEach((record, demo) => {
    const mine = new Set(record.units);
    // A module of which this demo's packs carry several versions: name the one it uses.
    const select: Record<string, string> = {};
    const present = new Map<string, number>();
    for (const group of groups) {
      if (!(group.demos[demo >> 5] & (1 << (demo & 31)))) continue;
      loaded += group.size;
      for (const item of group.items) if (item.kind === "module") present.set(item.key.split(".")[0], (present.get(item.key.split(".")[0]) ?? 0) + 1);
    }
    for (const unitHash of mine) {
      const unit = units.get(unitHash)!;
      if (present.get(names.get(unit.id)!)! > 1) select[names.get(unit.id)!] = versionOf(unitHash);
    }
    const config = { entry: names.get(record.entry), ...record.globals, select, css: styles.runs[demo] };
    const output = path.join(demosDir, record.shortSha);
    mkdirSync(output, { recursive: true });
    const scripts = [...record.vendors.map((file) => `../_shared/${file}`), "../_shared/runtime.js", ...packsOf[demo].sort().map((file) => `../_shared/js/${file}`), "../_shared/boot.js"];
    write(path.join(output, "index.html"), `<!doctype html>
<html lang="en" class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${record.title}</title><meta name="robots" content="noindex"><script type="application/json" id="demo-config">${escapeJsonForHtml(config)}</script><script type="application/json" id="demo-source">${escapeJsonForHtml(record.source)}</script></head><body${record.bodyClass ? ` class="${record.bodyClass}"` : ""}><div id="preview"></div>${scripts.map((src) => `<script src="${src}" defer></script>`).join("")}</body></html>`);
    // Older builds wrote these per demo; their content now lives in the shared packs and index.html.
    for (const file of ["preview.js", "preview.css", "source.json"]) rmSync(path.join(output, file), { force: true });
  });

  for (const file of readdirSync(jsDir)) if (!written.has(path.join(jsDir, file))) rmSync(path.join(jsDir, file));
  rmSync(path.join(shared, "css"), { recursive: true, force: true });
  return { packs: groups.length, loaded, needed };
}
