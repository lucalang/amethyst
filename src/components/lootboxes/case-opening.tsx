"use client";

import "./case-opening.css";
import { startTransition, useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { FastForward, Loader2, PackageOpen, Percent, RotateCcw, Square, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { showGift } from "@/components/arcade/gift-note";
import type { ArtProfile, ArtSamples } from "@/components/inventory/item-art";
import { useSettings } from "@/components/layout/settings-context";
import { useFixedSound } from "@/components/layout/ui-sound";
import { useMotionLevel } from "@/components/showcase/motion";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ApiError, apiFetch } from "@/lib/api-client";
import { boostedOpenings, luckColor, type Boost } from "@/lib/boosters";
import { OPEN_BATCH, OPEN_PRESETS, lootCaseInfo, typeLabel, type LootCase, type LootClaim, type LootOpening, type LootResult, type RefundRates } from "@/lib/lootboxes";
import { RARITIES, isCutsceneRarity, rarityRank, type CutsceneRarity } from "@/lib/rarities";
import { CloverField, LuckBadge } from "./booster-parts";
import { LUCK_NO_GUARANTEE } from "./booster-shop";
import { CaseFan } from "./case-fan";
import { CaseReel, buildLane, type Lane } from "./case-reel";
import { RewardArt, Spotlight, flyCoins, pullName, pullTier } from "./case-rewards";
import { CaseStage, type StageHandle, type StageMode } from "./case-stage";
import { CaseArt, DUPLICATE_NOTE, OddsList, RefundRateList, caseStyle, rarityStyle } from "./parts";
import { PullCutscene } from "./pull-cutscene";

export type OpenPlan = { kind: "new"; caseId: string } | { kind: "resume"; openings: LootOpening[] };

/** ready → waiting (server) → lifting → reel (spins, then `landed`), batch by batch; "fast" opens the rest unseen; "done" lists everything. */
type Phase = "ready" | "waiting" | "lifting" | "reel" | "fast" | "done" | "error";

/** Openings one claim request takes. */
const CLAIM_STEP = 50;
const plural = (count: number, word: string) => `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;
const best = (results: readonly LootResult[]) => [...results].sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity))[0];
const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function openError(error: unknown): { message: string; retry: boolean } {
  if (error instanceof ApiError) {
    if (error.code === "not_enough_cases") return { message: "You don’t have enough of these cases left, so they weren’t opened.", retry: false };
    if (error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) return { message: error.message, retry: false };
  }
  return { message: "The connection dropped while opening. Try again: the same cases are resumed and never opened twice.", retry: true };
}

/** A balance that counts up to its new value. */
function Balance({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now() + 550;
    const begin = from.current;
    if (begin === value) return;
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 600));
      from.current = Math.round(begin + (value - begin) * t);
      setShown(from.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown.toLocaleString("en")}</>;
}

/**
 * The opening, full screen. The server rolls, stores and claims a batch before the lid lifts, so the rewards already
 * belong to the player and leaving at any point loses nothing: everything here only shows them.
 */
export function CaseOpening({
  plan,
  cases,
  refundRates,
  boost: initialBoost,
  profile,
  samples,
  onClose,
}: {
  plan: OpenPlan;
  cases: LootCase[];
  refundRates: RefundRates;
  boost: Boost;
  profile: ArtProfile;
  samples: ArtSamples;
  onClose: () => void;
}) {
  const router = useRouter();
  const motion = useMotionLevel();
  const { pullCutscenes } = useSettings();
  const sound = useFixedSound("cases");
  const lootCase = plan.kind === "new" ? cases.find((entry) => entry.id === plan.caseId) : undefined;

  const [phase, setPhase] = useState<Phase>("ready");
  const [amount, setAmount] = useState("1");
  const [owned, setOwned] = useState(lootCase?.quantity ?? 0);
  const [left, setLeft] = useState(0);
  const [saved, setSaved] = useState(plan.kind === "resume" ? plan.openings : []);
  const [opening, setOpening] = useState<LootOpening | null>(null);
  const [lanes, setLanes] = useState<Lane[]>([]);
  const [landed, setLanded] = useState(false);
  const [spot, setSpot] = useState<number | null>(null);
  const [history, setHistory] = useState<LootResult[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [unclaimed, setUnclaimed] = useState(false);
  const [boost, setBoost] = useState(initialBoost);
  const [details, setDetails] = useState(false);
  const [error, setError] = useState<{ message: string; retry: boolean; from: "waiting" | "fast" } | null>(null);
  const [stopping, setStopping] = useState(false);
  const [cutscene, setCutscene] = useState<{ rarity: CutsceneRarity; name: string } | null>(null);

  const alive = useRef(true);
  const stop = useRef(false);
  const pendingOpen = useRef<{ id: string; quantity: number } | null>(null);
  const busy = useRef(false);
  const claimedSaved = useRef(false);
  const savedBalance = useRef<number | null>(null);
  const sceneDone = useRef<(() => void) | null>(null);
  const stage = useRef<StageHandle | null>(null);
  const pressedAt = useRef(0);
  const landing = useRef(false);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const layer = useRef<HTMLDivElement>(null);
  const purse = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      sceneDone.current?.();
    };
  }, []);

  const caseId = opening?.case ?? (plan.kind === "new" ? plan.caseId : (plan.openings[0]?.case ?? "release"));
  const info = lootCaseInfo(caseId);
  const results = opening?.results ?? [];
  const single = results.length === 1;
  const waitingSaved = saved.reduce((sum, entry) => sum + entry.results.length, 0);
  const remaining = plan.kind === "new" ? left : waitingSaved;
  const batchLuck = Math.max(1, ...results.map((result) => result.luck));
  // Refunds are credited already, but the balance keeps them back until the reels have landed.
  const hidden = phase === "done" ? 0 : (landed ? 0 : results.reduce((sum, result) => sum + (result.duplicate ? result.refund : 0), 0)) + saved.reduce((sum, entry) => sum + entry.results.reduce((part, result) => part + (result.duplicate ? result.refund : 0), 0), 0);

  const parsed = /^\d+$/.test(amount.trim()) ? Number(amount) : NaN;
  const amountError = !Number.isInteger(parsed) || parsed < 1 ? "Enter a whole number of cases." : parsed > owned ? `You have ${plural(owned, "case")}.` : null;

  /** Opens (or takes from the saved ones) the next batch. Its rewards are the player's once this returns. */
  async function nextBatch(count: number): Promise<{ opening: LootOpening; left: number; balance: number | null; saved: LootOpening[] }> {
    if (plan.kind === "resume") {
      if (!claimedSaved.current) {
        const ids = plan.openings.map((entry) => entry.id);
        for (let at = 0; at < ids.length; at += CLAIM_STEP) {
          const claim = await apiFetch<LootClaim>("/api/lootboxes/claim", { method: "POST", json: { openings: ids.slice(at, at + CLAIM_STEP) } });
          savedBalance.current = claim.balance;
        }
        claimedSaved.current = true;
      }
      const [next, ...rest] = saved;
      setHistory((current) => [...current, ...next.results]);
      return { opening: next, left: 0, balance: savedBalance.current, saved: rest };
    }
    const request = pendingOpen.current ?? { id: crypto.randomUUID(), quantity: Math.min(OPEN_BATCH, count) };
    pendingOpen.current = request;
    const next = await apiFetch<LootOpening>("/api/lootboxes/open", { method: "POST", json: { opening: request.id, case: plan.caseId, quantity: request.quantity } });
    pendingOpen.current = null;
    if (typeof next.remaining === "number") setOwned(next.remaining);
    if (next.boost) setBoost(next.boost);
    let claim = next.claim;
    // Opened but not claimed: one more try here, otherwise the rewards wait in the Inventory.
    if (!claim) claim = await apiFetch<LootClaim>("/api/lootboxes/claim", { method: "POST", json: { openings: [next.id] } }).catch(() => undefined);
    if (!claim) setUnclaimed(true);
    setHistory((current) => [...current, ...next.results]);
    const after = count - request.quantity;
    setLeft(after);
    return { opening: next, left: after, balance: claim?.balance ?? null, saved };
  }

  function fail(caught: unknown, from: "waiting" | "fast") {
    const problem = openError(caught);
    if (!problem.retry) pendingOpen.current = null;
    setError({ message: problem.message, retry: problem.retry, from });
    setPhase("error");
  }

  async function openNext(count: number) {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    setSpot(null);
    setLeft(count);
    setPhase("waiting");
    try {
      const [{ opening: next, balance: credited, saved: rest }] = await Promise.all([nextBatch(count), pause(history.length ? 420 : 0)]);
      tiles.current = [];
      landing.current = false;
      setLanded(false);
      setLanes(next.results.map((result) => buildLane(result, cases.find((entry) => entry.id === next.case), next.results.length === 1)));
      setOpening(next);
      // Together with the results, so the balance never gives a refund away early.
      setSaved(rest);
      if (credited !== null) setBalance(credited);
      setPhase("lifting");
    } catch (caught) {
      fail(caught, "waiting");
    } finally {
      busy.current = false;
      if (!alive.current) router.refresh();
    }
  }

  /** Every remaining batch without its reels, straight to the overview. */
  async function openRest(count: number) {
    if (busy.current) return;
    busy.current = true;
    stop.current = false;
    setStopping(false);
    setError(null);
    setSpot(null);
    setLeft(count);
    setPhase("fast");
    try {
      if (plan.kind === "resume") {
        // Claiming takes all saved openings at once, so only the first step talks to the server.
        const { balance: credited } = await nextBatch(0);
        if (credited !== null) setBalance(credited);
        setHistory(plan.openings.flatMap((entry) => entry.results));
        setSaved([]);
      } else {
        for (let rest = count; rest > 0 && !stop.current && alive.current; ) {
          const step = await nextBatch(rest);
          rest = step.left;
          if (step.balance !== null) setBalance(step.balance);
        }
      }
      setPhase("done");
    } catch (caught) {
      fail(caught, "fast");
    } finally {
      busy.current = false;
      if (!alive.current) router.refresh();
    }
  }

  function begin() {
    if (plan.kind === "new" && amountError) return;
    setDetails(false);
    const count = plan.kind === "new" ? parsed : 0;
    if (motion === "off") void openRest(count);
    else void openNext(count);
  }

  function again() {
    setAmount(String(Math.min(Number.isInteger(parsed) && parsed > 0 ? parsed : 1, owned)));
    setHistory([]);
    setOpening(null);
    setLanded(false);
    setSpot(null);
    setLeft(0);
    setPhase("ready");
  }

  function playScene(result: LootResult) {
    const { rarity } = result;
    if (!isCutsceneRarity(rarity) || !pullCutscenes.includes(rarity)) return Promise.resolve();
    return new Promise<void>((resolve) => {
      sceneDone.current = resolve;
      setCutscene({ rarity, name: pullName(result) });
    });
  }

  function endScene() {
    setCutscene(null);
    const resolve = sceneDone.current;
    sceneDone.current = null;
    resolve?.();
  }

  function reelStopped(index: number) {
    const { rarity } = results[index];
    if (single || pullTier(rarity) >= 1) sound("reveal", 0.85 + rarityRank(rarity) * 0.05);
    else sound("place", 0.95 + Math.random() * 0.1);
  }

  /** The reels stopped (or were skipped): the best pull's scene, then the rewards, with a closer look at a great one. */
  async function land() {
    if (landing.current) return;
    landing.current = true;
    const top = results.indexOf(best(results));
    await playScene(results[top]);
    if (!alive.current) return;
    setLanded(true);
    if (single || pullTier(results[top].rarity) >= 3) setSpot(top);
    await pause(single ? 700 : 450);
    const to = purse.current?.getBoundingClientRect();
    if (!alive.current || !layer.current || !to) return;
    const middle = new DOMRect(window.innerWidth / 2 - 20, window.innerHeight * 0.42, 40, 40);
    let coins = false;
    results.forEach((result, index) => {
      if (!result.duplicate || result.refund <= 0 || !layer.current) return;
      coins = true;
      flyCoins(layer.current, tiles.current[index]?.getBoundingClientRect() ?? middle, to, result.refund);
    });
    if (coins) sound("coin");
  }

  function close(open: boolean) {
    if (open) return;
    if (balance !== null) window.dispatchEvent(new CustomEvent("archive:coins", { detail: balance }));
    if (phase === "waiting" || phase === "fast") toast.info("Everything already opened is in your Inventory.");
    else if ((phase === "lifting" || phase === "reel") && !landed) toast.info("All of these rewards are in your Inventory.");
    if (history.length || busy.current) router.refresh();
    onClose();
  }

  const onOpened = useCallback(() => {
    // The strips hold a lot of artwork, so they are prepared without stopping the lid.
    startTransition(() => setPhase((current) => (current === "lifting" ? "reel" : current)));
  }, []);
  useEffect(() => {
    if (landed) showGift(opening?.gift);
  }, [landed, opening]);

  // Holding strains the lid; a short click, Enter or Space plays the same movement on its own.
  const canOpen = plan.kind === "resume" || amountError === null;
  const press = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pressedAt.current = event.timeStamp;
    stage.current?.press();
  };
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    stage.current?.release();
    if (event.type === "pointerup" && event.timeStamp - pressedAt.current < 260) stage.current?.tap();
  };

  const onKey = (event: KeyboardEvent) => {
    if (spot === null || single) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      const next = spot + (event.key === "ArrowRight" ? 1 : -1);
      if (next >= 0 && next < results.length) setSpot(next);
    }
  };

  const mode: StageMode = phase === "ready" ? "ready" : phase === "lifting" ? "open" : phase === "reel" ? "rest" : "strain";
  // The case shines in its own colour until the reels have landed, so it gives nothing away.
  const light = opening && phase === "reel" && landed ? RARITIES[spot !== null ? results[spot].rarity : best(results).rarity].color : null;
  const onStage = phase !== "done" && phase !== "fast" && phase !== "error" && motion !== "off";
  const progress =
    phase === "ready"
      ? plan.kind === "new"
        ? `You have ${plural(owned, "case")}`
        : `${plural(waitingSaved, "reward")} waiting for you`
      : phase === "reel" || phase === "lifting"
        ? remaining > 0
          ? `${plural(remaining, "case")} left to open`
          : ""
        : "";

  // The overview lists each item once, best first.
  const grouped = [...history.reduce((map, result) => {
    const entry = map.get(result.item);
    if (entry) {
      entry.count += 1;
      entry.refund += result.duplicate ? result.refund : 0;
      entry.fresh ||= !result.duplicate;
    } else map.set(result.item, { result, count: 1, refund: result.duplicate ? result.refund : 0, fresh: !result.duplicate });
    return map;
  }, new Map<string, { result: LootResult; count: number; refund: number; fresh: boolean }>()).values()].sort((a, b) => rarityRank(b.result.rarity) - rarityRank(a.result.rarity));
  const refunded = history.reduce((sum, result) => sum + (result.duplicate ? result.refund : 0), 0);
  const fresh = history.filter((result) => !result.duplicate).length;

  const ending = (
    <>
      {plan.kind === "new" && owned > 0 ? (
        <button type="button" className="co-btn" onClick={again}>
          <RotateCcw aria-hidden />
          Open again
        </button>
      ) : null}
      <button type="button" className="co-btn" data-main onClick={() => close(false)}>
        Done
      </button>
    </>
  );

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        showCloseButton={false}
        className="co-root inset-0 top-0 left-0 block h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 overflow-hidden rounded-none bg-transparent p-0 ring-0 sm:max-w-none data-open:zoom-in-100 data-closed:zoom-out-100"
        data-level={motion}
        style={caseStyle(caseId)}
        onKeyDown={onKey}
        onEscapeKeyDown={(event) => {
          if (cutscene) event.preventDefault();
          else if (spot !== null && !single) {
            event.preventDefault();
            setSpot(null);
          }
        }}
        onInteractOutside={(event) => event.preventDefault()}
      >
        {cutscene ? <PullCutscene rarity={cutscene.rarity} name={cutscene.name} onDone={endScene} /> : null}
        {onStage && batchLuck > 1 ? (
          <div className="co-clovers" aria-hidden>
            <CloverField color={luckColor(batchLuck, boost.boosters)} />
          </div>
        ) : null}
        {lootCase && (onStage || phase === "ready") ? <CaseFan lootCase={lootCase} inside={phase !== "ready"} profile={profile} samples={samples} /> : null}
        {onStage ? (
          <CaseStage
            caseId={caseId}
            mode={mode}
            color={light}
            handleRef={stage}
            onCommit={begin}
            onTick={(at) => sound("tick", 0.75 + at * 0.35)}
            onSnap={() => sound("crack")}
            onOpened={onOpened}
          />
        ) : null}

        <header className="co-top">
          <div className={phase === "ready" ? "sr-only" : "min-w-0"}>
            <DialogTitle className="co-title">{phase === "done" ? "Your rewards" : info.name}</DialogTitle>
            <DialogDescription className="co-sub" aria-live="polite">
              {progress}
            </DialogDescription>
          </div>
          <div className="co-tools">
            {phase === "ready" && boost.luck > 1 && plan.kind === "new" ? <LuckBadge luck={boost.luck} tiers={boost.boosters} /> : batchLuck > 1 && phase === "reel" ? <LuckBadge luck={batchLuck} tiers={boost.boosters} /> : null}
            {balance !== null ? (
              <span ref={purse} className="co-purse" aria-label="Coin balance">
                <span aria-hidden className="co-coin-still" />
                <Balance value={balance - hidden} />
              </span>
            ) : null}
            {phase === "ready" && lootCase ? (
              <button type="button" className="co-btn" aria-expanded={details} onClick={() => setDetails(!details)}>
                <Percent aria-hidden />
                Odds
              </button>
            ) : null}
            <DialogClose className="co-btn co-close" aria-label="Close">
              <X aria-hidden />
            </DialogClose>
          </div>
        </header>

        {phase === "ready" ? (
          <>
            {motion === "off" ? (
              <div className="co-plain">
                <CaseArt id={caseId} size="min(20rem, 60vw)" />
              </div>
            ) : (
              <button
                type="button"
                className="co-hold"
                disabled={!canOpen}
                onPointerDown={press}
                onPointerUp={release}
                onPointerCancel={release}
                onContextMenu={(event) => event.preventDefault()}
                onClick={(event) => {
                  if (event.detail === 0) stage.current?.tap();
                }}
                aria-label={plan.kind === "new" ? `Open ${plural(Number.isInteger(parsed) ? parsed : 1, "case")}` : "Reveal your saved rewards"}
              />
            )}
            <div className="co-bottom co-start">
              <div className="co-heading" aria-hidden>
                <p className="co-name">{plan.kind === "new" ? info.name : "Saved rewards"}</p>
                <p className="co-stock">{progress}</p>
              </div>
              {plan.kind === "new" ? (
                <div className="co-bar">
                  <div role="group" aria-label="How many to open" className="co-amounts">
                    {OPEN_PRESETS.filter((preset) => preset <= owned).map((preset) => (
                      <button key={preset} type="button" className="co-amount" aria-pressed={parsed === preset} onClick={() => setAmount(String(preset))}>
                        {preset}
                      </button>
                    ))}
                    {owned > 1 && !OPEN_PRESETS.some((preset) => preset === owned) ? (
                      <button type="button" className="co-amount" aria-pressed={parsed === owned} onClick={() => setAmount(String(owned))}>
                        All {owned.toLocaleString("en")}
                      </button>
                    ) : null}
                    {owned > 1 ? (
                      <label className="co-custom">
                        <span>Amount</span>
                        <input inputMode="numeric" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} aria-invalid={amountError !== null} />
                      </label>
                    ) : null}
                  </div>
                  <button type="button" className="co-btn co-go" data-main disabled={!canOpen} onClick={() => (motion === "off" ? begin() : stage.current?.tap())}>
                    <PackageOpen aria-hidden />
                    Open {Number.isInteger(parsed) && parsed > 1 ? parsed.toLocaleString("en") : ""}
                  </button>
                </div>
              ) : (
                <div className="co-actions">
                  {motion !== "off" ? (
                    <button type="button" className="co-btn" onClick={() => void openRest(0)}>
                      <FastForward aria-hidden />
                      Skip to results
                    </button>
                  ) : null}
                  <button type="button" className="co-btn" data-main onClick={() => (motion === "off" ? begin() : stage.current?.tap())}>
                    <PackageOpen aria-hidden />
                    Show rewards
                  </button>
                </div>
              )}
              <p className="co-hint" data-error={amountError && plan.kind === "new" ? true : undefined} aria-live="polite">
                {plan.kind === "new" && amountError ? amountError : motion === "off" ? "" : "Or press and hold the case"}
              </p>
            </div>
            {details && lootCase ? (
              <aside className="co-details" aria-label="Odds and refunds">
                {boost.luck > 1 ? (
                  <p>
                    Luck Boosters apply to your next {plural(boostedOpenings(boost), "case")} opened, in order. {LUCK_NO_GUARANTEE}
                  </p>
                ) : null}
                <OddsList tiers={lootCase.tiers} luck={boost.luck} />
                <h3>Duplicates</h3>
                <p>{DUPLICATE_NOTE}</p>
                <RefundRateList rates={refundRates} />
              </aside>
            ) : null}
          </>
        ) : null}

        {phase === "waiting" ? (
          <p role="status" className="sr-only">
            Opening…
          </p>
        ) : null}

        {phase === "reel" && opening ? (
          <>
            <CaseReel
              key={opening.id}
              lanes={lanes}
              results={results}
              landed={landed}
              locked={spot !== null}
              profile={profile}
              samples={samples}
              onTick={() => sound("tick")}
              onStop={reelStopped}
              onLanded={() => void land()}
              onPick={setSpot}
              refs={tiles}
            />
            {spot !== null ? <Spotlight key={spot} result={results[spot]} profile={profile} samples={samples} onClose={single ? undefined : () => setSpot(null)} /> : null}
            <div className="co-bottom co-over">
              {unclaimed ? <p className="co-hint">These rewards are saved, but couldn’t be added yet. They’re waiting in your Inventory.</p> : null}
              <div className="co-actions">
                {spot !== null && !single ? (
                  <button type="button" className="co-btn" data-main autoFocus onClick={() => setSpot(null)}>
                    Continue
                  </button>
                ) : !landed ? (
                  <button type="button" className="co-btn" onClick={() => void land()}>
                    <FastForward aria-hidden />
                    Skip
                  </button>
                ) : remaining > 0 ? (
                  <>
                    <button type="button" className="co-btn" onClick={() => setPhase("done")}>
                      Stop here
                    </button>
                    <button type="button" className="co-btn" onClick={() => void openRest(remaining)}>
                      <FastForward aria-hidden />
                      Skip to results
                    </button>
                    <button type="button" className="co-btn" data-main onClick={() => void openNext(left)}>
                      {plan.kind === "new" ? `Open next ${Math.min(OPEN_BATCH, left)}` : "Next rewards"}
                    </button>
                  </>
                ) : history.length > results.length ? (
                  <button type="button" className="co-btn" data-main onClick={() => setPhase("done")}>
                    See everything
                  </button>
                ) : (
                  ending
                )}
              </div>
            </div>
          </>
        ) : null}

        {phase === "fast" ? (
          <div role="status" className="co-center">
            <CaseArt id={caseId} size="11rem" float />
            <p className="flex items-center gap-2">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              {plan.kind === "new" ? `${plural(history.length, "case")} opened, ${left.toLocaleString("en")} to go` : "Collecting your rewards"}
            </p>
            {plan.kind === "new" && left > OPEN_BATCH ? (
              <button
                type="button"
                className="co-btn"
                disabled={stopping}
                onClick={() => {
                  stop.current = true;
                  setStopping(true);
                }}
              >
                <Square aria-hidden />
                {stopping ? "Stopping" : "Stop"}
              </button>
            ) : null}
          </div>
        ) : null}

        {phase === "error" && error ? (
          <div role="alert" className="co-center">
            <TriangleAlert aria-hidden className="size-7 text-rose" />
            <p className="max-w-md text-center">{error.message}</p>
            <div className="co-actions">
              {history.length ? (
                <button type="button" className="co-btn" onClick={() => setPhase("done")}>
                  See my rewards
                </button>
              ) : null}
              {error.retry ? (
                <button type="button" className="co-btn" data-main onClick={() => void (error.from === "fast" ? openRest(left) : openNext(left))}>
                  <RotateCcw aria-hidden />
                  Try again
                </button>
              ) : (
                <button type="button" className="co-btn" data-main onClick={() => close(false)}>
                  Close
                </button>
              )}
            </div>
          </div>
        ) : null}

        {phase === "done" ? (
          <div className="co-overview">
            <p className="co-sum">
              {fresh.toLocaleString("en")} new, {(history.length - fresh).toLocaleString("en")} already owned
              {refunded > 0 ? (
                <>
                  , <span className="co-coins">+{refunded.toLocaleString("en")} Coins</span>
                </>
              ) : null}
              {unclaimed ? ". Some rewards couldn’t be added yet and are waiting in your Inventory" : ""}
              {remaining > 0 ? `. ${plan.kind === "new" ? `${plural(remaining, "case")} stayed` : `${plural(remaining, "more reward")} went`} in your Inventory` : ""}
            </p>
            <ul className="co-list">
              {grouped.map(({ result, count, refund, fresh: isNew }) => (
                <li key={result.item} className="co-item" style={rarityStyle(result.rarity)}>
                  <span className="co-item-art" aria-hidden>
                    <span>
                      <RewardArt result={result} profile={profile} samples={samples} />
                    </span>
                  </span>
                  <span className="co-front-name">
                    {pullName(result)}
                    {count > 1 ? <span className="co-count"> ×{count.toLocaleString("en")}</span> : null}
                  </span>
                  <span className="co-front-rarity">
                    {RARITIES[result.rarity].label} · {typeLabel(result.kind)}
                  </span>
                  <span className="co-item-foot">
                    {isNew ? <span className="co-new">New</span> : <span className="co-owned">Already owned</span>}
                    {refund > 0 ? <span className="co-coins">+{refund.toLocaleString("en")}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
            <div className="co-actions co-foot">{ending}</div>
          </div>
        ) : null}
        <div ref={layer} className="co-layer" aria-hidden />
      </DialogContent>
    </Dialog>
  );
}
