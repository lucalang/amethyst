"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Coins, Crown, Dices, Gift as GiftIcon, Loader2, Sparkles, Zap, type LucideIcon } from "lucide-react";
import { IntentLink as Link } from "@/components/layout/intent-link";
import { MomentOverlay, momentSound, type GeodeMoment } from "@/components/admin/admin-dashboard-moments";
import { useMotionLevel } from "@/components/showcase/motion";
import { playGeodeSound } from "@/components/vault/vault-audio";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { claimSchema, giftText, type Gift, type GiftKind, type InboxState } from "@/lib/inbox";
import { setInboxCount } from "./inbox-count";
import "./inbox.css";

const ICONS: Record<GiftKind, LucideIcon> = { coins: Coins, premium: Crown, cosmetic: Sparkles, booster: Zap, override: Dices };
const GAME_HREF: Record<string, string> = {
  loot: "/shop/cases",
  slots: "/arcade/slots",
  plinko: "/arcade/plinko",
  crash: "/arcade/crash",
  mines: "/arcade/mines",
  towers: "/arcade/towers",
};

const AGO = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
function ago(iso: string) {
  const minutes = Math.round((Date.parse(iso) - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return AGO.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return AGO.format(hours, "hour");
  return AGO.format(Math.round(hours / 24), "day");
}

/** The gem colours of the claim scene, one set per kind of gift. */
function sceneColors(gift: Gift): CSSProperties {
  const { color } = giftText(gift);
  const gems: Record<GiftKind, [string, string, string]> = {
    coins: ["#f5b942", "#ff8a3d", "#fff1b8"],
    premium: ["#fbbf24", "#f472b6", "#fff4c2"],
    cosmetic: [color, "#ff6ad5", "#e9e2ff"],
    booster: [color, "#7ee8ff", "#eafff4"],
    override: ["#a774ff", "#ff6ad5", "#7ee8ff"],
  };
  const [a, b, c] = gems[gift.kind];
  return { "--gem-a": a, "--gem-b": b, "--gem-c": c } as CSSProperties;
}

function momentOf(gift: Gift): GeodeMoment {
  const text = giftText(gift);
  switch (gift.kind) {
    case "coins":
      return { kind: "coins", amount: gift.payload.amount ?? 0 };
    case "premium":
      return { kind: "crown", kicker: "Season Pass", title: "Premium" };
    case "cosmetic":
      return { kind: "gift", kicker: text.detail, title: text.title, color: text.color };
    case "booster":
      return { kind: "surge", kicker: text.title, title: `+${(gift.payload.charges ?? 0).toLocaleString("en")}` };
    case "override":
      return { kind: "key", kicker: text.detail || "Your next run", title: text.title.replace(/^A /, "") };
  }
}

/** Where a claimed gift is put to use. */
function linkFor(gift: Gift): { href: string; label: string } {
  switch (gift.kind) {
    case "coins":
      return { href: "/shop", label: "Spend them" };
    case "premium":
      return { href: "/arcade/season", label: "Open the Season Pass" };
    case "cosmetic":
      return { href: "/inventory", label: "See it in your inventory" };
    case "booster":
      return { href: "/shop/cases", label: "Open a case" };
    case "override":
      return { href: GAME_HREF[gift.override?.game ?? "loot"] ?? "/arcade", label: "Play it now" };
  }
}

type Scene = { n: number; gift: Gift; line: string };

export function InboxView({ initial }: { initial: InboxState }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const motion = useMotionLevel();
  const sceneCount = useRef(0);

  useEffect(() => setInboxCount(state.waiting.length), [state.waiting.length]);

  // The scene clears itself once its moment has played (the caption fades at about 3 s).
  useEffect(() => {
    if (!scene) return;
    const timer = setTimeout(() => setScene(null), 3600);
    return () => clearTimeout(timer);
  }, [scene]);

  async function claim(gift: Gift) {
    setBusy(gift.id);
    setError(null);
    try {
      const result = claimSchema.parse(await apiFetch<unknown>(`/api/inbox/${gift.id}`, { method: "POST" }));
      const claimed = result.gift;
      const line =
        typeof result.balance === "number"
          ? `New balance: ${result.balance.toLocaleString("en")} coins`
          : result.already
            ? "You already had it, so nothing changed."
            : claimed.kind === "override"
              ? "It works on your next try."
              : "";
      setState((current) => ({
        waiting: current.waiting.filter((row) => row.id !== claimed.id),
        claimed: [claimed, ...current.claimed.filter((row) => row.id !== claimed.id)].slice(0, 12),
      }));
      setFresh(claimed.id);
      if (motion !== "off") {
        sceneCount.current += 1;
        setScene({ n: sceneCount.current, gift: claimed, line });
        playGeodeSound(momentSound(momentOf(claimed)));
      } else {
        playGeodeSound("confirm");
      }
    } catch (caught) {
      setError({ id: gift.id, message: caught instanceof Error && caught.message ? caught.message : "That gift couldn’t be claimed. Try again." });
    } finally {
      setBusy(null);
    }
  }

  const { waiting, claimed } = state;
  return (
    <div className="inbox mx-auto w-full max-w-3xl px-4 py-8 md:px-6 md:py-12">
      <header className="inbox-head">
        <span className="inbox-crest" aria-hidden>
          <GiftIcon className="size-6" />
        </span>
        <div className="min-w-0">
          <h1 className="inbox-title">Inbox</h1>
          <p className="inbox-sub">
            {waiting.length
              ? `${waiting.length} ${waiting.length === 1 ? "gift is" : "gifts are"} waiting for you. Nothing lands until you claim it.`
              : "Gifts from the Amethyst team show up here. They wait until you claim them."}
          </p>
        </div>
      </header>

      {waiting.length ? (
        <ul className="inbox-list" aria-label="Waiting gifts">
          {waiting.map((gift, index) => {
            const text = giftText(gift);
            const Icon = ICONS[gift.kind];
            return (
              <li key={gift.id} className="inbox-gift" style={{ "--tone": text.color, "--i": index } as CSSProperties}>
                <span className="inbox-ribbon" aria-hidden />
                <span className="inbox-icon" aria-hidden>
                  <Icon className="size-6" />
                </span>
                <div className="inbox-body">
                  <p className="inbox-from">
                    {gift.from ? `From ${gift.from}` : "A gift"} · <span suppressHydrationWarning>{ago(gift.createdAt)}</span>
                  </p>
                  <p className="inbox-what">{text.title}</p>
                  {text.detail ? <p className="inbox-detail">{text.detail}</p> : null}
                  {gift.note ? <p className="inbox-note">“{gift.note}”</p> : null}
                  {error?.id === gift.id ? (
                    <p role="alert" className="mt-2 text-sm text-destructive">
                      {error.message}
                    </p>
                  ) : null}
                </div>
                <Button className="inbox-claim" onClick={() => void claim(gift)} disabled={busy !== null}>
                  {busy === gift.id ? <Loader2 aria-hidden className="animate-spin" /> : <GiftIcon aria-hidden />}
                  Claim
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="inbox-empty">
          <GiftIcon aria-hidden className="size-8" />
          <p>All caught up. New gifts get a red badge on your avatar.</p>
        </div>
      )}

      {claimed.length ? (
        <section className="inbox-claimed" aria-labelledby="inbox-claimed-title">
          <h2 id="inbox-claimed-title" className="inbox-section">
            Claimed
          </h2>
          <ul className="grid gap-1.5">
            {claimed.map((gift) => {
              const text = giftText(gift);
              const Icon = ICONS[gift.kind];
              const link = linkFor(gift);
              return (
                <li key={gift.id} className="inbox-past" data-fresh={gift.id === fresh || undefined} style={{ "--tone": text.color } as CSSProperties}>
                  <Icon aria-hidden className="inbox-past-icon size-4" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{text.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {gift.from ? `From ${gift.from} · ` : ""}
                      claimed <span suppressHydrationWarning>{gift.claimedAt ? ago(gift.claimedAt) : ""}</span>
                    </span>
                  </span>
                  <Link href={link.href} className="inbox-past-link">
                    {link.label}
                  </Link>
                  <Check aria-hidden className="size-4 text-emerald-400" />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {scene ? (
        <div className="inbox-scene" style={sceneColors(scene.gift)} onClick={() => setScene(null)} role="presentation">
          <MomentOverlay key={scene.n} moment={momentOf(scene.gift)} />
          <p className="inbox-scene-line" aria-live="polite">
            <span className="sr-only">Claimed {giftText(scene.gift).title}. </span>
            {scene.line}
          </p>
        </div>
      ) : null}
    </div>
  );
}
