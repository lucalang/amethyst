"use client";

import { useRef, useState } from "react";
import { Check, Coins, Eye, Loader2, Lock, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { CatalogEmpty, CatalogSearch, OwnershipFilter } from "@/components/catalog/catalog-search";
import { useMotionLevel } from "@/components/showcase/motion";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-client";
import { catalogMatcher, ownershipMatches, type Ownership } from "@/lib/catalog-search";
import type { GameShopData } from "@/lib/data/shop";
import { GAME_SHOPS, cosmeticSetId, setPrice, type GameCategory, type GameLook } from "@/lib/game-cosmetics";
import { seasonRewardSource } from "@/lib/season-rewards";
import { cn } from "@/lib/utils";
import { useUiSound } from "@/components/layout/ui-sound";
import { CATEGORY_ICONS } from "./category-icons";
import "@/components/inventory/inventory.css";
import { GameThumb } from "@/components/inventory/game-thumb";
import { CosmeticPreview } from "./preview";

type Entry = { slug: string | null; id: string | null; name: string; description: string; price: number; available: boolean; owned: boolean; equipped: boolean; set?: SetParts };
/** What a set is made of, what the missing pieces would cost one by one, and the look they make together. */
type SetParts = { pieces: { id: string; category: string; name: string; owned: boolean; equipped: boolean }[]; missing: number; full: number; look: GameLook };
type Purchase = { entry: Entry; category: GameCategory; stage: "confirm" | "done"; already?: boolean; error?: string | null };

/** Sets sit next to the categories, but are bought and worn as a whole. */
const SETS: GameCategory = { id: "sets", label: "Sets", icon: "layers", blurb: "", default: { name: "", description: "" }, items: [] };

const coinsText = (value: number) => `${value.toLocaleString("en")} coin${value === 1 ? "" : "s"}`;

function purchaseError(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "insufficient_funds":
        return "You don’t have enough coins for this yet, so nothing was bought and no coins were taken.";
      case "price_changed":
        return "This item’s price just changed, so nothing was bought and no coins were taken. Reopen the shop to see the new price.";
      case "item_unavailable":
        return "This item isn’t available any more. No coins were taken.";
      default:
        return error.status >= 500 ? "The purchase didn’t go through, and no coins were taken. Try again in a moment." : error.message;
    }
  }
  return "The shop couldn’t be reached, so the purchase wasn’t confirmed. It’s safe to try again: the same item is never charged twice.";
}

function equipError(error: unknown) {
  if (error instanceof ApiError) return error.code === "cosmetic_not_owned" ? "You don’t own that item yet." : error.message;
  return "Couldn’t reach the server. Nothing was changed.";
}

function Price({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", className)}>
      <Coins aria-hidden className="coin-ink size-3.5" />
      <span className="coin-ink">{value.toLocaleString("en")}</span>
      <span className="sr-only">coins</span>
    </span>
  );
}

function StateBadge({ entry }: { entry: Entry }) {
  if (entry.equipped)
    return (
      <span className="idx-status" data-owned="true">
        <Check aria-hidden className="size-3" />
        Equipped
      </span>
    );
  if (entry.owned)
    return (
      <span className="idx-status">
        <Check aria-hidden className="size-3" />
        {entry.slug ? "Owned" : "Free"}
      </span>
    );
  if (entry.set && entry.available)
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        {entry.set.full > entry.price ? (
          <s className="text-xs text-muted-foreground tabular-nums">
            <span className="sr-only">instead of </span>
            {entry.set.full.toLocaleString("en")}
          </s>
        ) : null}
        <Price value={entry.price} />
      </span>
    );
  if (!entry.available) return <span className="idx-status">{entry.id && seasonRewardSource(entry.id) ? "Season reward" : "Unavailable"}</span>;
  return <Price value={entry.price} className="text-sm" />;
}

/**
 * One game's shop: balance, categories, a live preview that never equips, and buy / equip / restore.
 * Purchases go through the shared atomic purchase endpoint; equipping is a separate, free call.
 */
export function GameShop({ data, onLook, compact = false }: { data: GameShopData; onLook?: (look: GameLook) => void; compact?: boolean }) {
  const shop = GAME_SHOPS[data.game];
  const categories = shop.sets ? [SETS, ...shop.categories] : shop.categories;
  const effects = useMotionLevel();
  const [categoryId, setCategoryId] = useState(categories[0].id);
  // Preview choices per category (null = the free default); they change nothing until equipped.
  const [trying, setTrying] = useState<Record<string, string | null>>({});
  const [balance, setBalance] = useState(data.balance);
  const [bought, setBought] = useState<string[]>([]);
  const [look, setLook] = useState<GameLook>(data.look);
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [ownership, setOwnership] = useState<Ownership>("all");
  const inFlight = useRef(false);
  const sound = useUiSound();
  const previewRef = useRef<HTMLElement>(null);

  const states = new Map(data.items.map((item) => [item.id, item]));
  const category = categories.find((entry) => entry.id === categoryId) ?? categories[0];

  function setEntries(): Entry[] {
    return (shop.sets ?? []).map((set) => {
      const pieces = Object.entries(set.look).map(([category, slug]) => {
        const entry = entriesOf(shop.categories.find((cat) => cat.id === category) as GameCategory).find((piece) => piece.slug === slug) as Entry;
        return { id: entry.id as string, category, name: entry.name, owned: entry.owned, equipped: entry.equipped, available: entry.available, price: entry.price };
      });
      const missing = pieces.filter((piece) => !piece.owned);
      const prices = missing.map((piece) => piece.price);
      return {
        slug: set.slug,
        id: cosmeticSetId(data.game, set.slug),
        name: set.name,
        description: set.description,
        price: setPrice(prices),
        available: missing.every((piece) => piece.available),
        owned: !missing.length,
        equipped: pieces.every((piece) => piece.equipped),
        set: { pieces, missing: missing.length, full: prices.reduce((sum, price) => sum + price, 0), look: set.look },
      };
    });
  }

  function entriesOf(cat: GameCategory): Entry[] {
    if (cat.id === SETS.id) return setEntries();
    const equipped = look[cat.id] ?? null;
    return [
      { slug: null, id: null, ...cat.default, price: 0, available: true, owned: true, equipped: equipped === null },
      ...cat.items.map((item) => {
        const id = `${shop.prefix}-${item.slug}`;
        const state = states.get(id);
        return {
          slug: item.slug,
          id,
          name: item.name,
          description: item.description,
          price: state?.price ?? item.price,
          available: state?.available ?? false,
          owned: Boolean(state?.owned) || bought.includes(id),
          equipped: equipped === item.slug,
        };
      }),
    ];
  }

  const entries = entriesOf(category);
  const match = catalogMatcher(query);
  const filtering = match !== null || ownership !== "all";
  const visibleIn = (cat: GameCategory) =>
    entriesOf(cat).filter((entry) => ownershipMatches(ownership, entry.owned) && (!match || match(entry.name, entry.description, cat.label, entry.slug ? null : "default free", ...(entry.set?.pieces.map((piece) => piece.name) ?? []))));
  const shown = filtering ? visibleIn(category) : entries;
  const elsewhere = filtering && !shown.length ? categories.flatMap((cat) => (cat.id === category.id ? [] : [{ cat, count: visibleIn(cat).length }])).filter((hit) => hit.count) : [];
  const focusSlug = categoryId in trying ? trying[categoryId] : (look[categoryId] ?? null);
  const previewLook: GameLook = { ...look };
  for (const [cat, slug] of Object.entries(trying)) {
    if (slug === null) delete previewLook[cat];
    else previewLook[cat] = slug;
  }
  // A set is in the preview when all of its pieces are; with none there, the panel shows what is equipped.
  const focus = category.id === SETS.id ? entries.find((entry) => Object.entries(entry.set?.look ?? {}).every(([cat, slug]) => previewLook[cat] === slug)) : (entries.find((entry) => entry.slug === focusSlug) ?? entries[0]);
  const tryingOn = Object.entries(trying).filter(([cat, slug]) => (look[cat] ?? null) !== slug);

  function preview(entry: Entry) {
    setTrying((current) => ({ ...current, ...(entry.set?.look ?? { [categoryId]: entry.slug }) }));
    if (window.matchMedia("(max-width: 1023px)").matches) previewRef.current?.scrollIntoView({ block: "nearest", behavior: effects === "off" ? "auto" : "smooth" });
  }

  async function buy() {
    if (!purchase || purchase.stage !== "confirm" || inFlight.current) return;
    const { entry } = purchase;
    if (!entry.id) return;
    inFlight.current = true;
    setBusy(entry.id);
    setPurchase({ ...purchase, error: null });
    try {
      const result = await apiFetch<{ status: "purchased" | "owned"; balance: number }>(entry.set ? "/api/shop/set" : "/api/shop/purchase", {
        method: "POST",
        json: entry.set ? { action: "buy", set: entry.id, price: entry.price } : { item: entry.id, price: entry.price },
      });
      setBalance(result.balance);
      setBought((current) => [...current, ...(entry.set ? entry.set.pieces.map((piece) => piece.id) : [entry.id as string])]);
      setPurchase({ ...purchase, stage: "done", already: result.status === "owned" });
      if (result.status === "purchased") sound("purchase");
      window.dispatchEvent(new CustomEvent("archive:coins", { detail: result.balance }));
    } catch (error) {
      sound("invalid");
      setPurchase({ ...purchase, error: purchaseError(error) });
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function equip(cat: GameCategory, entry: Entry) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(entry.id ?? `default:${cat.id}`);
    try {
      if (entry.set) await apiFetch("/api/shop/set", { method: "POST", json: { action: "equip", set: entry.id } });
      else await apiFetch("/api/shop/game", { method: "POST", json: { game: data.game, category: cat.id, item: entry.id } });
      const next = { ...look };
      if (entry.set) Object.assign(next, entry.set.look);
      else if (entry.slug) next[cat.id] = entry.slug;
      else delete next[cat.id];
      setLook(next);
      setTrying((current) => {
        const rest = { ...current };
        for (const id of entry.set ? Object.keys(entry.set.look) : [cat.id]) delete rest[id];
        return rest;
      });
      onLook?.(next);
      sound("equip");
      toast.success(entry.slug ? `${entry.name} equipped` : `${cat.label}: default restored`);
      setPurchase(null);
    } catch (error) {
      const message = equipError(error);
      if (purchase?.stage === "done") setPurchase({ ...purchase, error: message });
      else toast.error(message);
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  function action(entry: Entry, wide = false) {
    const working = busy !== null && busy === (entry.id ?? `default:${category.id}`);
    if (entry.equipped) {
      return (
        <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-[min(var(--radius-md),12px)] border border-amethyst/35 bg-amethyst/[0.11] px-2.5 text-[0.8rem] font-medium text-amethyst select-none", wide && "justify-center")}>
          <Check aria-hidden className="size-3.5" />
          Equipped
        </span>
      );
    }
    if (entry.owned) {
      return (
        <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void equip(category, entry)} aria-label={entry.slug ? `Equip ${entry.name}` : `Restore the default ${category.label.toLowerCase()}`} className={cn(wide && "w-full sm:w-auto")}>
          {working ? <Loader2 aria-hidden className="animate-spin" /> : entry.slug ? <Check aria-hidden /> : <RotateCcw aria-hidden />}
          {entry.set ? "Equip set" : entry.slug ? "Equip" : "Use default"}
        </Button>
      );
    }
    if (!entry.available) {
      const season = entry.id ? seasonRewardSource(entry.id) : undefined;
      return (
        <Button size="sm" variant="outline" disabled className={cn("border-dashed text-muted-foreground disabled:opacity-65", wide && "w-full sm:w-auto")}>
          {season ? `${season.label.split(":")[0]} · ${season.track === "premium" ? "Premium" : "Free"} tier ${season.tier}` : "Not available"}
        </Button>
      );
    }
    if (balance < entry.price) {
      return (
        <Button size="sm" variant="outline" disabled aria-label={`${entry.name}: you need ${coinsText(entry.price - balance)} more`} className={cn("border-dashed text-muted-foreground disabled:opacity-65", wide && "w-full sm:w-auto")}>
          <Lock aria-hidden />
          Need {(entry.price - balance).toLocaleString("en")} more
        </Button>
      );
    }
    return (
      <Button size="sm" disabled={busy !== null} onClick={() => setPurchase({ entry, category, stage: "confirm" })} aria-label={`Buy ${entry.name} for ${coinsText(entry.price)}`} className={cn(wide && "w-full sm:w-auto")}>
        <Coins aria-hidden />
        {entry.set ? (entry.set.missing < entry.set.pieces.length ? "Complete set" : "Buy set") : "Buy"}
      </Button>
    );
  }

  const Icon = CATEGORY_ICONS[category.icon];
  const buying = purchase !== null && busy === purchase.entry.id && purchase.stage === "confirm";

  return (
    <div className="grid gap-5">
      <section aria-label="Coin balance" className={cn("arcade-counter", compact && "py-2")}>
        <span aria-hidden className="arcade-counter-coin">
          <Coins className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">
            <span className="coin-ink text-lg tabular-nums" aria-live="polite">
              {balance.toLocaleString("en")}
            </span>{" "}
            coin{balance === 1 ? "" : "s"}
          </span>
        </span>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <CatalogSearch value={query} onChange={setQuery} label={`Search the ${shop.title} shop`} placeholder={`Search ${shop.title} items`} />
        <OwnershipFilter value={ownership} onChange={setOwnership} />
      </div>

      <div role="group" aria-label={`${shop.title} cosmetic categories`} className="-mt-1 grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
        {categories.map((cat) => {
          const CatIcon = CATEGORY_ICONS[cat.icon];
          const items = entriesOf(cat).filter((entry) => entry.slug);
          const owned = items.filter((entry) => entry.owned).length;
          const hits = filtering ? visibleIn(cat).length : null;
          const selected = cat.id === category.id;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setCategoryId(cat.id)}
              className={cn("inv-kind select-none", hits === 0 && !selected && "opacity-60")}
            >
              <span aria-hidden className="inv-kind-icon">
                <CatIcon className="size-4" />
              </span>
              <span className="min-w-0">
                {hits !== null ? (
                  <span className="inv-kind-count" aria-label={`${hits} ${hits === 1 ? "match" : "matches"}`}>
                    {hits}
                  </span>
                ) : (
                  <span className="inv-kind-count" aria-label={`${owned} of ${items.length} owned`}>
                    {owned}
                    <span className="text-sm font-medium text-muted-foreground">/{items.length}</span>
                  </span>
                )}
                <span className="inv-kind-label">{cat.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className={cn("grid items-start gap-5", compact ? "md:grid-cols-[minmax(16rem,22rem)_1fr]" : "lg:grid-cols-[minmax(18rem,26rem)_1fr]")}>
        <section
          ref={previewRef}
          aria-labelledby="game-preview-heading"
          className={cn("scroll-mt-24 rounded-2xl border border-border bg-[radial-gradient(70%_40%_at_50%_0%,rgb(var(--accent-rgb)/0.13),transparent_75%),var(--card)] p-4", compact ? "md:sticky md:top-0" : "lg:sticky lg:top-24")}
        >
          <h2 id="game-preview-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Eye aria-hidden className="size-4 text-amethyst" />
            Preview
            {tryingOn.length ? (
              <button
                type="button"
                onClick={() => setTrying({})}
                className="ml-auto inline-flex h-6 items-center gap-1 rounded-full border border-amethyst/35 bg-amethyst/[0.08] px-2.5 text-xs font-medium text-amethyst transition-[background-color,border-color,scale] duration-150 outline-none hover:border-amethyst/65 hover:bg-amethyst/[0.16] focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
              >
                <RotateCcw aria-hidden className="size-3" />
                Show what I have equipped
              </button>
            ) : null}
          </h2>
          <CosmeticPreview game={data.game} look={previewLook} focus={category.id === SETS.id ? "scenery" : category.id} effects={effects} />
          <div aria-live="polite" className="mt-4">
            <p className="text-xs font-medium text-muted-foreground">{category.label}</p>
            <p className="mt-0.5 flex items-center justify-between gap-3 text-base font-semibold text-foreground">
              {focus ? focus.name : "What you have equipped"}
              {!focus || focus.owned || (!focus.available && focus.price === 0) ? null : <Price value={focus.price} />}
            </p>
          </div>
          {focus ? <div className="mt-3 flex flex-wrap items-center gap-2">{action(focus, true)}</div> : <p className="mt-1 text-xs leading-5 text-muted-foreground">Pick a set to see all of it together.</p>}
          <p className="mt-3 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
            Previewing is free and changes nothing. {tryingOn.length > 1 ? "The preview combines everything you’re trying on. " : ""}Cosmetics never change hitboxes, timing,
            scoring or rewards.
          </p>
        </section>

        <section aria-labelledby="game-items-heading" className="min-w-0">
          <h2 id="game-items-heading" className="flex items-center gap-2 text-base font-semibold">
            <Icon aria-hidden className="size-4 text-amethyst" />
            {category.label}
          </h2>
          {category.id === SETS.id ? (
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Pieces that belong together. Buying a set costs 20% less than its pieces, and you never pay again for one you own. Every piece can also be mixed with anything else.
            </p>
          ) : null}
          {shown.length === 0 ? (
            <div className="mt-4">
              <CatalogEmpty
                query={query}
                onReset={() => {
                  setQuery("");
                  setOwnership("all");
                }}
              >
                {elsewhere.length ? (
                  <p className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <span>Found in</span>
                    {elsewhere.map(({ cat, count }) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-foreground/[0.025] px-2.5 text-xs font-medium text-foreground transition-[border-color,background-color,scale] duration-150 outline-none hover:border-amethyst/50 hover:bg-amethyst/[0.08] focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
                      >
                        {cat.label} <span className="text-muted-foreground tabular-nums">{count}</span>
                      </button>
                    ))}
                  </p>
                ) : null}
              </CatalogEmpty>
            </div>
          ) : null}
          <ul className={cn("mt-4 grid grid-cols-1 gap-3", compact || category.id === SETS.id ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3")}>
            {shown.map((entry) => {
              const isFocus = focus !== undefined && entry.slug === focus.slug;
              return (
                <li key={entry.slug ?? "default"} className="min-w-0">
                  <article className="group/game-card inv-tile" data-selected={isFocus}>
                    <button
                      data-shape="keep"
                      type="button"
                      onClick={() => preview(entry)}
                      aria-pressed={isFocus}
                      aria-label={`Preview ${entry.name}`}
                      className="flex flex-1 flex-col gap-1 rounded-t-[inherit] p-3.5 text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground transition-colors group-hover/game-card:text-amethyst">{entry.name}</span>
                        <StateBadge entry={entry} />
                      </span>
                      <span className="text-xs leading-5 text-muted-foreground">{entry.description}</span>
                      {entry.set ? (
                        <span className="mt-2 grid grid-cols-4 gap-2">
                          {entry.set.pieces.map((piece) => (
                            <span key={piece.id} className="flex min-w-0 flex-col gap-1.5">
                              <span className="relative block aspect-square overflow-hidden rounded-lg border border-border bg-foreground/[0.03]">
                                <GameThumb id={piece.id} eager={false} className="size-full object-cover" fallback={null} />
                                {piece.owned ? (
                                  <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-amethyst text-background">
                                    <Check aria-hidden className="size-3" />
                                  </span>
                                ) : null}
                              </span>
                              <span className="text-[0.6875rem] leading-4 text-muted-foreground">
                                {piece.name}
                                {piece.owned ? <span className="sr-only"> (owned)</span> : null}
                              </span>
                            </span>
                          ))}
                        </span>
                      ) : null}
                      {entry.slug ? null : <span className="text-xs font-medium text-muted-foreground">Default · free</span>}
                    </button>
                    <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
                      <button
                        type="button"
                        onClick={() => preview(entry)}
                        tabIndex={-1}
                        aria-hidden
                        className={cn(
                          "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs whitespace-nowrap transition-[color,border-color,background-color,scale] duration-150 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100",
                          isFocus
                            ? "border-amethyst/45 bg-amethyst/15 font-medium text-amethyst"
                            : "border-border bg-foreground/[0.02] text-muted-foreground hover:border-amethyst/40 hover:bg-amethyst/[0.08] hover:text-foreground",
                        )}
                      >
                        <Eye aria-hidden className="size-3" />
                        {isFocus ? "In preview" : "Preview"}
                      </button>
                      {action(entry)}
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <AlertDialog
        open={purchase !== null}
        onOpenChange={(open) => {
          if (!open && !buying) setPurchase(null);
        }}
      >
        {purchase ? (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{purchase.stage === "done" ? (purchase.already ? "Already yours" : `${purchase.entry.name} is yours`) : `Buy ${purchase.entry.name}?`}</AlertDialogTitle>
              <AlertDialogDescription>
                {purchase.stage === "done" ? (
                  <>
                    {purchase.already ? "You already owned this, so no coins were taken." : `Paid ${coinsText(purchase.entry.price)}. You have ${coinsText(balance)} left.`} Equip it now or any time
                    later from this shop.
                  </>
                ) : (
                  <>
                    {shop.title} · {purchase.category.label}. This costs <Price value={purchase.entry.price} className="text-foreground" />, leaving you{" "}
                    {coinsText(Math.max(0, balance - purchase.entry.price))}.{" "}
                    {purchase.entry.set ? `You get ${purchase.entry.set.pieces.filter((piece) => !piece.owned).map((piece) => piece.name).join(", ")}. ` : ""}It’s a permanent unlock: equipping it or switching back is always free.
                  </>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {purchase.error ? (
              <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {purchase.error}
              </p>
            ) : null}
            <AlertDialogFooter>
              {purchase.stage === "done" ? (
                <>
                  <AlertDialogCancel disabled={busy !== null}>Not now</AlertDialogCancel>
                  <Button disabled={busy !== null} onClick={() => void equip(purchase.category, { ...purchase.entry, owned: true })}>
                    {busy !== null ? <Loader2 aria-hidden className="animate-spin" /> : <Check aria-hidden />}
                    Equip now
                  </Button>
                </>
              ) : (
                <>
                  <AlertDialogCancel disabled={buying}>Cancel</AlertDialogCancel>
                  <Button disabled={buying} onClick={() => void buy()}>
                    {buying ? <Loader2 aria-hidden className="animate-spin" /> : <Coins aria-hidden />}
                    Buy for {purchase.entry.price.toLocaleString("en")}
                  </Button>
                </>
              )}
            </AlertDialogFooter>
          </AlertDialogContent>
        ) : null}
      </AlertDialog>
    </div>
  );
}
