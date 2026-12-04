/**
 * A small PostgREST for whole-app demos: answers the REST calls `@supabase/postgrest-js` makes with
 * SQL on the in-browser database (PGlite). Results are built with `json_agg`, as PostgREST does, and
 * every request runs as the demo user so each commit's own row-level security applies.
 */
import type { DemoDatabase, DemoRole } from "./database";

export class RestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details: string | null = null, readonly hint: string | null = null) {
    super(message);
  }
}

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** pg error codes → HTTP statuses, as PostgREST maps them. */
function statusFor(code: string | undefined) {
  if (!code) return 400;
  if (code === "42501") return 403;
  if (code === "23505" || code === "23503") return 409;
  if (code === "PGRST116") return 406;
  if (code === "42P01" || code === "42883") return 404;
  if (code.startsWith("P0") || code.startsWith("22") || code.startsWith("23")) return 400;
  return 500;
}

// ---- select= grammar -------------------------------------------------------------------------

type SelectItem =
  | { kind: "star" }
  | { kind: "column"; name: string; alias: string | null; cast: string | null; jsonPath: string | null }
  | { kind: "embed"; relation: string; alias: string | null; hint: string | null; inner: boolean; items: SelectItem[] };

function splitTopLevel(input: string, separator = ","): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = "";
  for (const char of input) {
    if (char === '"') quoted = !quoted;
    if (!quoted && char === "(") depth += 1;
    if (!quoted && char === ")") depth -= 1;
    if (!quoted && depth === 0 && char === separator) {
      parts.push(current);
      current = "";
    } else current += char;
  }
  if (current) parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

export function parseSelect(select: string): SelectItem[] {
  return splitTopLevel(select.replace(/\s+/g, "")).map((part): SelectItem => {
    if (part === "*") return { kind: "star" };
    const open = part.indexOf("(");
    if (open > 0 && part.endsWith(")")) {
      let head = part.slice(0, open);
      let alias: string | null = null;
      if (head.includes(":")) [alias, head] = head.split(":") as [string, string];
      const [relation, ...modifiers] = head.split("!");
      return {
        kind: "embed",
        relation,
        alias,
        hint: modifiers.find((modifier) => modifier !== "inner" && modifier !== "left") ?? null,
        inner: modifiers.includes("inner"),
        items: parseSelect(part.slice(open + 1, -1) || "*"),
      };
    }
    let alias: string | null = null;
    let rest = part;
    const colon = rest.match(/^([^:]+):(?!:)(.+)$/);
    if (colon) [, alias, rest] = colon;
    let cast: string | null = null;
    if (rest.includes("::")) [rest, cast] = rest.split("::") as [string, string];
    let jsonPath: string | null = null;
    const arrow = rest.search(/->/);
    if (arrow > 0) {
      jsonPath = rest.slice(arrow);
      rest = rest.slice(0, arrow);
    }
    return { kind: "column", name: rest, alias, cast, jsonPath };
  });
}

function jsonPathSql(column: string, path: string) {
  return column + path.replace(/(->>?)([^-]+)/g, (_match, arrow: string, key: string) => `${arrow}${/^\d+$/.test(key) ? key : `'${key.replace(/'/g, "''")}'`}`);
}

// ---- relationships and functions ---------------------------------------------------------------

type ForeignKey = { table: string; columns: string[]; foreignTable: string; foreignColumns: string[]; name: string };
type FunctionInfo = { returnsSet: boolean; returnsComposite: boolean; returnsVoid: boolean; args: Map<string, string> };

export class Schema {
  private keys: ForeignKey[] | null = null;
  private functions = new Map<string, FunctionInfo>();
  constructor(private readonly db: DemoDatabase) {}

  async foreignKeys() {
    this.keys ??= (await this.db.json<ForeignKey[]>(`
      select coalesce(json_agg(json_build_object(
        'name', c.conname, 'table', t.relname, 'foreignTable', ft.relname,
        'columns', (select json_agg(a.attname order by k.ord) from unnest(c.conkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum),
        'foreignColumns', (select json_agg(a.attname order by k.ord) from unnest(c.confkey) with ordinality k(attnum, ord) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = k.attnum)
      )), '[]') as value
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace
      join pg_class ft on ft.oid = c.confrelid
      where c.contype = 'f' and n.nspname = 'public'`)) ?? [];
    return this.keys;
  }

  /** The join between `from` and an embedded `relation`, in either direction (PostgREST's rules, simplified). */
  async relationship(from: string, relation: string, hint: string | null) {
    const keys = await this.foreignKeys();
    const matches = (key: ForeignKey) => !hint || key.name === hint || key.columns.includes(hint) || key.foreignColumns.includes(hint);
    const toOne = keys.find((key) => key.table === from && key.foreignTable === relation && matches(key));
    if (toOne) {
      return { many: false, on: (base: string, rel: string) => toOne.columns.map((column, index) => `${rel}.${ident(toOne.foreignColumns[index])} = ${base}.${ident(column)}`).join(" and ") };
    }
    const toMany = keys.find((key) => key.table === relation && key.foreignTable === from && matches(key));
    if (toMany) {
      return { many: true, on: (base: string, rel: string) => toMany.columns.map((column, index) => `${rel}.${ident(column)} = ${base}.${ident(toMany.foreignColumns[index])}`).join(" and ") };
    }
    // Views carry no foreign keys: fall back to the conventional "<singular>_id" → "id" join.
    const singular = from.replace(/s$/, "");
    return { many: true, on: (base: string, rel: string) => `${rel}.${ident(`${singular}_id`)} = ${base}."id"` };
  }

  async fn(name: string): Promise<FunctionInfo> {
    if (!this.functions.has(name)) {
      const rows = await this.db.json<{ retset: boolean; composite: boolean; void: boolean; args: [string, string][] }[]>(`
        select coalesce(json_agg(json_build_object(
          'retset', p.proretset,
          'composite', t.typtype = 'c' or t.oid = 'record'::regtype,
          'void', t.oid = 'void'::regtype,
          'args', (select coalesce(json_agg(json_build_array(a.name, format_type(a.type, null))), '[]')
                   from unnest(coalesce(p.proargnames, '{}'::text[]), coalesce(p.proallargtypes, p.proargtypes::oid[]),
                               coalesce(p.proargmodes, array_fill('i'::"char", array[cardinality(p.proargtypes::oid[])]))) as a(name, type, mode)
                   where a.mode in ('i', 'b', 'v'))
        ) order by p.pronargs desc), '[]') as value
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
        where n.nspname = 'public' and p.proname = $1`, [name]);
      const found = rows?.[0];
      if (!found) throw new RestError(404, "PGRST202", `Could not find the function public.${name} in the schema cache`);
      this.functions.set(name, { returnsSet: found.retset, returnsComposite: found.composite, returnsVoid: found.void, args: new Map(found.args) });
    }
    return this.functions.get(name)!;
  }
}

// ---- SQL building -----------------------------------------------------------------------------

class Builder {
  params: unknown[] = [];
  constructor(private readonly schema: Schema) {}

  param(value: unknown) {
    this.params.push(value);
    return `$${this.params.length}`;
  }

  async selectList(table: string, alias: string, items: SelectItem[], depth = 0): Promise<{ list: string; inner: string[] }> {
    const parts: string[] = [];
    const inner: string[] = [];
    for (const item of items) {
      if (item.kind === "star") parts.push(`${alias}.*`);
      else if (item.kind === "column") {
        if (item.name === "count" && !item.cast) {
          parts.push(`count(*) over () as ${ident(item.alias ?? "count")}`);
          continue;
        }
        let expression = `${alias}.${ident(item.name)}`;
        if (item.jsonPath) expression = jsonPathSql(expression, item.jsonPath);
        if (item.cast) expression = `(${expression})::${item.cast}`;
        const name = item.alias ?? (item.jsonPath ? item.jsonPath.split(/->>?/).pop()! : item.name);
        parts.push(`${expression} as ${ident(name)}`);
      } else {
        const rel = `_r${depth}_${parts.length}`;
        const relationship = await this.schema.relationship(table, item.relation, item.hint);
        const nested = await this.selectList(item.relation, rel, item.items, depth + 1);
        const where = [relationship.on(alias, rel), ...nested.inner].join(" and ");
        const sub = `select ${nested.list} from public.${ident(item.relation)} as ${rel} where ${where}`;
        const name = ident(item.alias ?? item.relation);
        parts.push(relationship.many
          ? `coalesce((select json_agg(_e) from (${sub}) _e), '[]'::json) as ${name}`
          : `(select row_to_json(_e) from (${sub} limit 1) _e) as ${name}`);
        if (item.inner) inner.push(`exists (${sub})`);
      }
    }
    return { list: parts.join(", ") || `${alias}.*`, inner };
  }

  /** One filter, e.g. `status=eq.done`, `title=ilike.*moon*`, `id=in.(1,2)`, `deleted_at=not.is.null`. */
  condition(column: string, raw: string, alias: string): string {
    let negate = false;
    let value = raw;
    if (value.startsWith("not.")) {
      negate = true;
      value = value.slice(4);
    }
    const dot = value.indexOf(".");
    const op = value.slice(0, dot);
    let operand = value.slice(dot + 1);
    let target = `${alias}.${ident(column)}`;
    const arrow = column.search(/->/);
    if (arrow > 0) target = jsonPathSql(`${alias}.${ident(column.slice(0, arrow))}`, column.slice(arrow));
    const unquote = (text: string) => (text.startsWith('"') && text.endsWith('"') ? text.slice(1, -1).replace(/\\"/g, '"') : text);
    let sql: string;
    switch (op) {
      case "eq": sql = `${target} = ${this.param(unquote(operand))}`; break;
      case "neq": sql = `${target} <> ${this.param(unquote(operand))}`; break;
      case "gt": sql = `${target} > ${this.param(unquote(operand))}`; break;
      case "gte": sql = `${target} >= ${this.param(unquote(operand))}`; break;
      case "lt": sql = `${target} < ${this.param(unquote(operand))}`; break;
      case "lte": sql = `${target} <= ${this.param(unquote(operand))}`; break;
      case "like": sql = `${target}::text like ${this.param(unquote(operand).replace(/\*/g, "%"))}`; break;
      case "ilike": sql = `${target}::text ilike ${this.param(unquote(operand).replace(/\*/g, "%"))}`; break;
      case "is": {
        const literal = operand.toLowerCase();
        sql = `${target} is ${literal === "null" ? "null" : literal === "true" ? "true" : literal === "false" ? "false" : "unknown"}`;
        break;
      }
      case "in": {
        operand = operand.replace(/^\(|\)$/g, "");
        const values = operand ? splitTopLevel(operand).map(unquote) : [];
        sql = values.length ? `${target} in (${values.map((item) => this.param(item)).join(", ")})` : "false";
        break;
      }
      case "cs": sql = `${target} @> ${this.param(operand)}`; break;
      case "cd": sql = `${target} <@ ${this.param(operand)}`; break;
      case "ov": sql = `${target} && ${this.param(operand.replace(/^\(/, "{").replace(/\)$/, "}"))}`; break;
      case "fts": case "plfts": case "wfts": case "phfts":
        sql = `${target} @@ to_tsquery(${this.param(operand)})`; break;
      default:
        throw new RestError(400, "PGRST100", `"${op}" is not a supported filter in demos.`);
    }
    return negate ? `not (${sql})` : sql;
  }

  /** `or=(a.eq.1,and(b.gt.2,c.is.null))` */
  logic(expression: string, joiner: "or" | "and", alias: string): string {
    const inner = expression.replace(/^\(|\)$/g, "");
    const parts = splitTopLevel(inner).map((part) => {
      const nested = part.match(/^(not\.)?(and|or)\((.*)\)$/);
      if (nested) {
        const sql = this.logic(`(${nested[3]})`, nested[2] as "and" | "or", alias);
        return nested[1] ? `not (${sql})` : sql;
      }
      const first = part.indexOf(".");
      return this.condition(part.slice(0, first), part.slice(first + 1), alias);
    });
    return parts.length ? `(${parts.join(` ${joiner} `)})` : "true";
  }

  where(search: URLSearchParams, alias: string) {
    const conditions: string[] = [];
    for (const [key, value] of search) {
      if (RESERVED.has(key)) continue;
      if (key === "or" || key === "and") conditions.push(this.logic(value, key, alias));
      else if (key === "not.or" || key === "not.and") conditions.push(`not ${this.logic(value, key.slice(4) as "or" | "and", alias)}`);
      else if (key.includes(".") && !key.includes("->")) continue; // filters on embedded resources aren't used by the app
      else conditions.push(this.condition(key, value, alias));
    }
    return conditions;
  }

  order(value: string | null, alias: string) {
    if (!value) return "";
    const terms = splitTopLevel(value).map((term) => {
      const [column, ...modifiers] = term.split(".");
      if (column.includes("(")) return null;
      const direction = modifiers.includes("desc") ? "desc" : "asc";
      const nulls = modifiers.includes("nullsfirst") ? " nulls first" : modifiers.includes("nullslast") ? " nulls last" : "";
      return `${alias}.${ident(column)} ${direction}${nulls}`;
    }).filter(Boolean);
    return terms.length ? `order by ${terms.join(", ")}` : "";
  }
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
const whereSql = (conditions: string[]) => (conditions.length ? `where ${conditions.join(" and ")}` : "");

export type RestRequest = { method: string; url: URL; headers: Headers; body: unknown };

/** Handles one PostgREST request and answers like the real server. */
export async function handleRest(db: DemoDatabase, schema: Schema, request: RestRequest, role: DemoRole): Promise<Response> {
  try {
    return await db.as(role, () => route(db, schema, request));
  } catch (error) {
    const pg = error as { code?: string; message?: string; detail?: string; hint?: string };
    const rest = error instanceof RestError ? error : new RestError(statusFor(pg.code), pg.code ?? "PGRST000", pg.message ?? "Database error", pg.detail ?? null, pg.hint ?? null);
    return new Response(JSON.stringify({ code: rest.code, message: rest.message, details: rest.details, hint: rest.hint }), {
      status: rest.status,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function route(db: DemoDatabase, schema: Schema, request: RestRequest): Promise<Response> {
  const { method, url, headers } = request;
  const path = decodeURIComponent(url.pathname.replace(/^.*\/rest\/v1\//, ""));
  const prefer = headers.get("Prefer") ?? "";
  const single = (headers.get("Accept") ?? "").includes("vnd.pgrst.object");
  const wantsCount = /count=(exact|planned|estimated)/.test(prefer);
  const representation = prefer.includes("return=representation");
  const builder = new Builder(schema);

  const respond = (rows: unknown[] | null, count: number | null, status = 200) => {
    const out = new Headers({ "Content-Type": "application/json" });
    if (count !== null) out.set("Content-Range", `${rows?.length ? `0-${rows.length - 1}` : "*"}/${count}`);
    if (method === "HEAD" || rows === null) return new Response(null, { status: status === 200 ? 204 : status, headers: out });
    if (single) {
      if (rows.length !== 1) throw new RestError(406, "PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${rows.length} rows`);
      return new Response(JSON.stringify(rows[0]), { status, headers: out });
    }
    return new Response(JSON.stringify(rows), { status, headers: out });
  };

  if (path.startsWith("rpc/")) {
    const name = path.slice(4);
    const fn = await schema.fn(name);
    const args = (method === "GET" ? Object.fromEntries(url.searchParams) : (request.body ?? {})) as Record<string, unknown>;
    const named = Object.entries(args).filter(([key]) => fn.args.has(key)).map(([key, value]) => {
      const type = fn.args.get(key)!;
      const structured = value !== null && typeof value === "object";
      const placeholder = builder.param(structured ? JSON.stringify(value) : value);
      const cast = structured && type.endsWith("[]")
        ? `(select array_agg(x) from jsonb_array_elements_text(${placeholder}::jsonb) x)::${type}`
        : `${placeholder}::${type}`;
      return `${ident(key)} => ${cast}`;
    });
    const call = `public.${ident(name)}(${named.join(", ")})`;
    if (fn.returnsSet || fn.returnsComposite) {
      const rows = (await db.json<unknown[]>(`select coalesce(json_agg(_t), '[]'::json) as value from (select * from ${call}) _t`, builder.params)) ?? [];
      if (!fn.returnsSet) return new Response(JSON.stringify(rows[0] ?? null), { headers: { "Content-Type": "application/json" } });
      return respond(rows, wantsCount ? rows.length : null);
    }
    const value = await db.json<unknown>(`select to_json(${call}) as value`, builder.params);
    if (fn.returnsVoid) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(value ?? null), { headers: { "Content-Type": "application/json" } });
  }

  const table = path;
  const target = `public.${ident(table)}`;
  const items = parseSelect(url.searchParams.get("select") ?? "*");
  const limit = url.searchParams.get("limit");
  const offset = url.searchParams.get("offset");

  if (method === "GET" || method === "HEAD") {
    const { list, inner } = await builder.selectList(table, "_base", items);
    const conditions = [...builder.where(url.searchParams, "_base"), ...inner];
    const order = builder.order(url.searchParams.get("order"), "_base");
    const page = `${limit ? `limit ${Number(limit)}` : ""} ${offset ? `offset ${Number(offset)}` : ""}`;
    const rows = method === "HEAD" ? [] : ((await db.json<unknown[]>(
      `select coalesce(json_agg(_t), '[]'::json) as value from (select ${list} from ${target} as _base ${whereSql(conditions)} ${order} ${page}) _t`,
      builder.params,
    )) ?? []);
    let count: number | null = null;
    if (wantsCount) {
      const counter = new Builder(schema);
      count = Number(await db.json<number>(`select count(*) as value from ${target} as _base ${whereSql(counter.where(url.searchParams, "_base"))}`, counter.params));
    }
    return respond(rows, count);
  }

  const returning = async (mutation: string) => {
    const { list } = await builder.selectList(table, "_base", items);
    const rows = (await db.json<unknown[]>(
      `with _m as (${mutation} returning *) select coalesce(json_agg(_t), '[]'::json) as value from (select ${list} from _m as _base) _t`,
      builder.params,
    )) ?? [];
    const status = method === "POST" ? 201 : 200;
    return representation || single ? respond(rows, wantsCount ? rows.length : null, status) : respond(null, wantsCount ? rows.length : null, method === "POST" ? 201 : 204);
  };

  if (method === "POST") {
    const rows = (Array.isArray(request.body) ? request.body : [request.body ?? {}]) as Record<string, unknown>[];
    const columns = url.searchParams.get("columns")?.split(",").map((column) => column.replace(/"/g, "")) ?? [...new Set(rows.flatMap((row) => Object.keys(row)))];
    const values = rows.map((row) => `(${columns.map((column) => (column in row ? builder.param(serialize(row[column])) : "default")).join(", ")})`);
    let mutation = columns.length
      ? `insert into ${target} as _base (${columns.map(ident).join(", ")}) values ${values.join(", ")}`
      : `insert into ${target} as _base default values`;
    if (prefer.includes("resolution=")) {
      const conflict = url.searchParams.get("on_conflict");
      const keys = conflict ? conflict.split(",").map((column) => column.trim()) : await primaryKey(db, table);
      const updates = columns.filter((column) => !keys.includes(column)).map((column) => `${ident(column)} = excluded.${ident(column)}`);
      mutation += prefer.includes("resolution=ignore-duplicates") || !updates.length
        ? ` on conflict (${keys.map(ident).join(", ")}) do nothing`
        : ` on conflict (${keys.map(ident).join(", ")}) do update set ${updates.join(", ")}`;
    }
    return returning(mutation);
  }

  if (method === "PATCH") {
    const patch = (request.body ?? {}) as Record<string, unknown>;
    const sets = Object.entries(patch).map(([column, value]) => `${ident(column)} = ${builder.param(serialize(value))}`);
    if (!sets.length) return respond([], null);
    return returning(`update ${target} as _base set ${sets.join(", ")} ${whereSql(builder.where(url.searchParams, "_base"))}`);
  }

  if (method === "DELETE") {
    return returning(`delete from ${target} as _base ${whereSql(builder.where(url.searchParams, "_base"))}`);
  }

  throw new RestError(405, "PGRST105", `${method} isn't supported in demos.`);
}

/** JSON body values → SQL parameters: scalar arrays become array literals, objects JSON text. */
function serialize(value: unknown) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value) && value.every((item) => item === null || typeof item !== "object")) {
    return `{${value.map((item) => (item === null ? "NULL" : `"${String(item).replace(/["\\]/g, "\\$&")}"`)).join(",")}}`;
  }
  return typeof value === "object" ? JSON.stringify(value) : value;
}

async function primaryKey(db: DemoDatabase, table: string): Promise<string[]> {
  return (await db.json<string[]>(`
    select coalesce(json_agg(a.attname), '[]') as value from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = ('public.' || quote_ident($1))::regclass and i.indisprimary`, [table])) ?? [];
}
