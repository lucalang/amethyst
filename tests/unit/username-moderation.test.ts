import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALLOWED_INSIDE, BLOCKED_ANYWHERE, BLOCKED_WORDS, FOLD_FROM, FOLD_TO, usernameAllowed } from "@/lib/validation/username-moderation";
import { usernameSchema } from "@/lib/validation/username";

describe("username moderation", () => {
  it.each(["Fuck", "f.u.c.k", "F U C K ME", "fuuuuck", "sh1t_lord", "B1TCH", "$lut", "xXHitlerXx", "n1gg3r", "Arschloch", "Hurensohn99", "scheiße", "the rapist", "big ass", "a s s"])(
    "blocks %s",
    (name) => expect(usernameAllowed(name)).toBe(false),
  );

  it.each(["Luca", "Cassandra", "Classic Player", "therapist", "Scunthorpe United", "Dickens", "Peacock", "Sussex", "Arsenal fan", "Titan", "Shiitake", "Niger Delta", "Grape", "torpedo", "Spaß", "Cumberbatch", "Assassin"])(
    "allows %s",
    (name) => expect(usernameAllowed(name)).toBe(true),
  );

  it("is part of the username schema", () => {
    expect(usernameSchema.safeParse("fuck").success).toBe(false);
    expect(usernameSchema.safeParse("Luca").success).toBe(true);
  });

  it("matches the database copy of the lists", () => {
    const sql = readFileSync("supabase/migrations/20261223001800_username_moderation.sql", "utf8");
    expect(FOLD_FROM.length).toBe(FOLD_TO.length);
    expect(sql).toContain(`'${FOLD_FROM}', '${FOLD_TO}'`);
    for (const word of [...BLOCKED_ANYWHERE, ...BLOCKED_WORDS, ...ALLOWED_INSIDE]) expect(sql).toContain(`'${word}'`);
    const quoted = sql.match(/'[a-z]+'/g) ?? [];
    const known = new Set<string>([...BLOCKED_ANYWHERE, ...BLOCKED_WORDS, ...ALLOWED_INSIDE, "plpgsql", "g", "ss"]);
    const extra = quoted.map((word) => word.slice(1, -1)).filter((word) => !known.has(word) && !word.includes("_") && word.length > 2);
    // Every quoted lowercase word in the SQL lists also exists in the TypeScript lists.
    const sqlLists = sql.slice(sql.indexOf("foreach v_word"), sql.indexOf("grant execute on function public.username_allowed"));
    expect(extra.filter((word) => sqlLists.includes(`'${word}'`))).toEqual([]);
  });
});
