import { z } from "zod";
import { COSMETIC_SET_IDS } from "@/lib/game-cosmetics";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";

const set = z.enum(COSMETIC_SET_IDS as [string, ...string[]]);
const setSchema = z.discriminatedUnion("action", [
  /** `price` is what the buyer confirmed for the missing pieces; at any other price nothing is bought. */
  z.object({ action: z.literal("buy"), set, price: z.number().int().positive() }).strict(),
  z.object({ action: z.literal("equip"), set }).strict(),
]);

/** Buy the missing pieces of a cosmetic set, or equip the whole set. Both happen completely or not at all. */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, setSchema);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;

  if (body.action === "equip") {
    const { error } = await ctx.supabase.rpc("equip_cosmetic_set", { p_set: body.set });
    if (error) return dbError(error, "Could not equip that set.");
    return jsonResponse({ set: body.set });
  }
  const { data, error } = await ctx.supabase.rpc("purchase_cosmetic_set", { p_set: body.set, p_expected_price: body.price });
  if (error) return dbError(error, "The purchase didn't go through, and no coins were taken.");
  const result = (data ?? {}) as { status?: string; balance?: number };
  if (result.status !== "purchased" && result.status !== "owned") return apiError(500, "server_error", "The purchase didn't go through.");
  return jsonResponse({ status: result.status, balance: result.balance ?? 0 });
}
