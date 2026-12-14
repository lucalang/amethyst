import "server-only";
import { COSMETICS, isAvatarDecorationId, isCosmeticId, type AvatarDecorationId, type CosmeticKind, type ShopItem } from "@/lib/cosmetics";
import { GAME_SHOPS, gameCosmetic, lookFromItems, type GameLook, type ShopGame } from "@/lib/game-cosmetics";
import type { AuthContext } from "@/lib/supabase/auth";
import { fetchAll } from "./fetch-all";
import { measureServer } from "./timing";

/** The account's coin balance (0 before the first reward). */
export async function loadCoinBalance(ctx: AuthContext): Promise<number> {
  const { data, error } = await ctx.supabase.from("coin_wallets").select("balance").eq("user_id", ctx.userId).maybeSingle();
  if (error) throw new Error(`Could not load the coin balance: ${error.code}`);
  return data?.balance ?? 0;
}

/**
 * Ids of the cosmetics this account owns. Paged: one response holds at most 1,000 rows (PostgREST `max_rows`),
 * and collectors own more than that, so a single query silently left their newest items out.
 */
export async function loadOwnedCosmetics(ctx: AuthContext): Promise<string[]> {
  const rows = await fetchAll((from, to) => ctx.supabase.from("user_cosmetics").select("item_id").eq("user_id", ctx.userId).order("item_id").range(from, to));
  return rows.map((row) => row.item_id);
}

export const toAvatarDecoration = (value: string | null | undefined): AvatarDecorationId | null => (isAvatarDecorationId(value) ? value : null);

export type ShopData = {
  balance: number;
  items: ShopItem[];
};

/** The shop balance, catalog, ownership and equipped state. */
type EquippedCosmetics = { frame: string; decoration: string | null; banner?: string | null; profileFrame?: string | null };

export async function loadShop(ctx: AuthContext, equipped: EquippedCosmetics | Promise<EquippedCosmetics>): Promise<ShopData> {
  const check = <T,>({ data, error }: { data: T | null; error: { code?: string } | null }) => {
    if (error) throw new Error(`Could not load the shop: ${error.code}`);
    return data;
  };
  const [wallet, items, owned, look] = await Promise.all([
    measureServer("shop.wallet", () => ctx.supabase.from("coin_wallets").select("balance").eq("user_id", ctx.userId).maybeSingle().then(check)),
    measureServer("shop.catalog", () =>
      fetchAll((from, to) => ctx.supabase.from("cosmetic_items").select("id, kind, price, available, source").neq("kind", "game").order("id").range(from, to)),
    ),
    measureServer("shop.ownership", () => loadOwnedCosmetics(ctx).then((ids) => ids.map((item_id) => ({ item_id })))),
    equipped,
  ]);
  const ownedIds = new Set((owned ?? []).map((row) => row.item_id));
  const order = Object.keys(COSMETICS);
  return {
    balance: wallet?.balance ?? 0,
    items: (items ?? [])
      // App themes are picked in Settings, not the shop.
      .filter((item) => item.kind !== "game" && item.kind !== "theme" && isCosmeticId(item.id))
      .map((item) => {
        const id = item.id as ShopItem["id"];
        const kind = item.kind as CosmeticKind;
        const isOwned = ownedIds.has(id);
        const source = item.source ?? COSMETICS[id].source;
        return {
          id,
          kind,
          price: item.price,
          available: item.available,
          source,
          owned: isOwned,
          equipped:
            isOwned && { frame: look.frame, avatar_decoration: look.decoration, profile_banner: look.banner, profile_frame: look.profileFrame, theme: null }[kind] === id,
        };
      })
      .filter((item) => item.available || item.owned || item.source === "achievement")
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
  };
}

/** The cosmetics this account has equipped in one game (missing categories use the free default). */
export async function loadGameLoadout(ctx: AuthContext, game: ShopGame): Promise<GameLook> {
  const { data, error } = await ctx.supabase.from("game_loadouts").select("category, item_id").eq("user_id", ctx.userId).eq("game", game);
  if (error) throw new Error(`Could not load game cosmetics: ${error.code}`);
  return lookFromItems(game, data ?? []);
}

export type GameShopItemState = { id: string; price: number; available: boolean; owned: boolean };
export type GameShopData = { game: ShopGame; balance: number; items: GameShopItemState[]; look: GameLook };

/** One game's shop: server prices, what this account owns and what is equipped. */
export async function loadGameShop(ctx: AuthContext, game: ShopGame): Promise<GameShopData> {
  const [balance, items, owned, look] = await Promise.all([
    loadCoinBalance(ctx),
    fetchAll((from, to) => ctx.supabase.from("cosmetic_items").select("id, price, available").eq("kind", "game").eq("game", game).order("id").range(from, to)),
    fetchAll((from, to) => ctx.supabase.from("user_cosmetics").select("item_id").eq("user_id", ctx.userId).like("item_id", `${GAME_SHOPS[game].prefix}-%`).order("item_id").range(from, to)),
    loadGameLoadout(ctx, game),
  ]);
  const ownedIds = new Set((owned ?? []).map((row) => row.item_id));
  return {
    game,
    balance,
    items: (items ?? [])
      .filter((row) => gameCosmetic(row.id)?.game === game)
      .map((row) => ({ id: row.id, price: row.price, available: row.available, owned: ownedIds.has(row.id) })),
    look,
  };
}
