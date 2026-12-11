"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { ArcadeProvider, useArcade } from "@/components/arcade/game-shell";
import { Button } from "@/components/ui/button";
import { showGift } from "@/components/arcade/gift-note";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  CASINO_BETS,
  CRASH_BETS,
  crashChance,
  crashMultiplier,
  crashSeconds,
  CRASH_MAX,
  fmtCoins,
  fmtMultiplier,
  oneIn,
  type CrashResult,
  type CrashRound,
  type CrashState,
} from "@/lib/casino";
import { announceBalance, BetPicker, CasinoHeader, CasinoLayout, coins, RecentList, SessionStats, signed, useCasinoSession, useCasinoSound, type RecentRow } from "./casino-ui";

export type CrashHistoryRow = { id: string; bet: number; crashPoint: number; cashedAt: number | null; payout: number };
type Props = { state: CrashState; history: CrashHistoryRow[] };
type Pending = { id: string; bet: number; autoCashout: number | null };

/** The display runs this far behind the server clock, so it always learns of a crash before drawing past it. */
const LAG_MS = 600;
const POLL_MS = 250;
const MAX_HISTORY = 10;
const TARGETS = [1.5, 2, 3, 5, 10, 25, 100, 1000];

export function Crash(props: Props) {
  return (
    <ArcadeProvider>
      <CrashGame {...props} />
    </ArcadeProvider>
  );
}

function CrashGame({ state, history: initialHistory }: Props) {
  const { effects } = useArcade();
  const play = useCasinoSound();
  const [balance, setBalance] = useState(state.balance);
  const [history, setHistory] = useState(initialHistory);
  const { session, record, reset: resetSession } = useCasinoSession();
  const [bet, setBet] = useState<number>(CASINO_BETS[2]);
  const [autoOn, setAutoOn] = useState(false);
  const [autoText, setAutoText] = useState("2.00");
  const [round, setRound] = useState<CrashRound | null>(state.round);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [shown, setShown] = useState(1);
  /** The display has reached the crash point (or the round's end) — the round is over on screen too. */
  const [ended, setEnded] = useState(!state.round);
  const endedRef = useRef(ended);
  const [fresh, setFresh] = useState(false);

  /** Server clock minus this device's clock, in ms. */
  const offset = useRef(0);
  useEffect(() => {
    offset.current = Date.parse(state.serverNow) - Date.now();
  }, [state.serverNow]);
  const roundRef = useRef(round);
  const canvas = useRef<HTMLCanvasElement>(null);
  const particles = useRef<{ x: number; y: number; vx: number; vy: number; life: number; hue: number }[]>([]);
  const stars = useRef<{ x: number; y: number; z: number }[]>([]);
  const boomAt = useRef(0);
  const lastStep = useRef(0);
  const effectsRef = useRef(effects);

  useEffect(() => {
    roundRef.current = round;
    effectsRef.current = effects;
  }, [round, effects]);

  const flying = round?.status === "flying";
  const autoValue = Number(autoText);
  const autoValid = Number.isFinite(autoValue) && autoValue >= 1.01 && autoValue <= CRASH_MAX;
  const reason = bet > balance ? "Not enough coins for that bet." : autoOn && !autoValid ? "Auto cash-out must be between 1.01× and 1,000×." : null;

  /** Seconds into the round as the display shows it. */
  const displaySeconds = useCallback((r: CrashRound) => (Date.now() + offset.current - Date.parse(r.startedAt) - LAG_MS) / 1000, []);

  const settle = useCallback(
    (result: CrashRound & { balance?: number }) => {
      setRound(result);
      if (result.status !== "flying") {
        if (typeof result.balance === "number") {
          setBalance(result.balance);
          announceBalance(result.balance);
        }
        setHistory((h) =>
          [{ id: result.roundId, bet: result.bet, crashPoint: result.crashPoint ?? 1, cashedAt: result.cashedAt, payout: result.payout }, ...h.filter((r) => r.id !== result.roundId)].slice(0, MAX_HISTORY),
        );
        if (result.status === "cashed") play(result.cashedAt! >= 10 ? "big" : result.cashedAt! >= 2 ? "win" : "small");
        record(result.roundId, result.net, result.cashedAt ?? 0);
        showGift(result.gift);
      }
    },
    [play, record],
  );

  // While a rocket flies, ask the server how it's going; it settles crashes and auto cash-outs.
  useEffect(() => {
    if (!flying) return;
    let stop = false;
    const id = round!.roundId;
    const poll = async () => {
      while (!stop) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        if (stop) return;
        try {
          const next = await apiFetch<CrashState>("/api/arcade/crash");
          if (stop) return;
          if (next.round?.roundId === id) {
            if (next.round.status !== "flying") settle({ ...next.round, balance: next.balance });
          } else if (!next.round && roundRef.current?.roundId === id && roundRef.current.status === "flying") {
            // Settled elsewhere (another tab); pick up the final state from the cash-out route, which is safe to repeat.
            const done = await apiFetch<CrashResult>("/api/arcade/crash", { method: "POST", json: { action: "cashout", roundId: id } });
            if (!stop) settle(done);
          }
        } catch {
          // Keep polling; a dropped request changes nothing on the server.
        }
      }
    };
    void poll();
    return () => {
      stop = true;
    };
  }, [flying, round, settle]);

  // The animation loop: readout, curve, rocket, stars and the crash burst.
  useEffect(() => {
    let frame = 0;
    if (stars.current.length === 0) stars.current = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 }));
    const node = canvas.current!;
    const ctx = node.getContext("2d")!;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const r = roundRef.current;
      const w = node.clientWidth;
      const h = node.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (node.width !== Math.round(w * dpr)) {
        node.width = Math.round(w * dpr);
        node.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      let seconds = 0;
      let m = 1;
      let crashedOnScreen = false;
      if (r) {
        seconds = Math.max(0, displaySeconds(r));
        // Once the end is known, draw up to the crash point and never past it.
        if (r.crashPoint !== null && seconds >= crashSeconds(r.crashPoint)) {
          seconds = crashSeconds(r.crashPoint);
          crashedOnScreen = true;
        }
        m = crashedOnScreen ? r.crashPoint! : crashMultiplier(seconds);
      }

      // Stars stream past faster as the rocket climbs.
      const speed = r && !crashedOnScreen ? 0.02 + Math.min(0.5, Math.log(m) * 0.12) : 0.01;
      ctx.fillStyle = "rgba(233, 213, 255, 0.7)";
      for (const s of stars.current) {
        s.x -= speed * s.z * dt * (effectsRef.current === "off" ? 0 : 1);
        s.y += speed * s.z * dt * 0.4 * (effectsRef.current === "off" ? 0 : 1);
        if (s.x < 0) s.x += 1;
        if (s.y > 1) s.y -= 1;
        ctx.globalAlpha = 0.25 + s.z * 0.5;
        ctx.fillRect(s.x * w, s.y * h, s.z * 1.6, s.z * 1.6);
      }
      ctx.globalAlpha = 1;

      // Axes: time to the right, multiplier up, both stretching as the round goes on.
      const padL = 40;
      const padB = 26;
      const padT = 18;
      const padR = 22;
      const spanT = Math.max(8, seconds * 1.18);
      const spanM = Math.max(1.8, 1 + (m - 1) * 1.25);
      const X = (t: number) => padL + (t / spanT) * (w - padL - padR);
      const Y = (v: number) => h - padB - ((v - 1) / (spanM - 1)) * (h - padB - padT);
      const step = niceStep(spanM - 1);
      ctx.font = "600 10px ui-sans-serif, system-ui";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let v = 1; v <= spanM + 1e-9; v += step) {
        const y = Y(v);
        ctx.strokeStyle = "rgba(196, 181, 253, 0.09)";
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
        ctx.fillStyle = "rgba(196, 181, 253, 0.55)";
        ctx.fillText(`${v >= 10 ? Math.round(v) : +v.toFixed(2)}×`, padL - 6, y);
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const tStep = spanT > 40 ? 10 : spanT > 16 ? 5 : 2;
      for (let t = 0; t <= spanT; t += tStep) {
        ctx.fillStyle = "rgba(196, 181, 253, 0.45)";
        ctx.fillText(`${t}s`, X(t), h - padB + 8);
      }

      if (r) {
        // The curve and its glow.
        const red = crashedOnScreen && (r.status === "crashed" || r.cashedAt === null);
        const line = red ? "#fb7185" : r.status === "cashed" ? "#fde68a" : "#d8b4fe";
        const steps = 80;
        ctx.beginPath();
        for (let k = 0; k <= steps; k++) {
          const t = (k / steps) * seconds;
          const v = Math.min(m, Math.exp(0.1 * t));
          if (k === 0) ctx.moveTo(X(t), Y(v));
          else ctx.lineTo(X(t), Y(v));
        }
        const tipX = X(seconds);
        const tipY = Y(m);
        ctx.save();
        ctx.lineTo(tipX, Y(1));
        ctx.lineTo(X(0), Y(1));
        ctx.closePath();
        const fill = ctx.createLinearGradient(0, tipY, 0, Y(1));
        fill.addColorStop(0, red ? "rgba(244, 63, 94, 0.28)" : "rgba(168, 85, 247, 0.32)");
        fill.addColorStop(1, "rgba(168, 85, 247, 0)");
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        for (let k = 0; k <= steps; k++) {
          const t = (k / steps) * seconds;
          const v = Math.min(m, Math.exp(0.1 * t));
          if (k === 0) ctx.moveTo(X(t), Y(v));
          else ctx.lineTo(X(t), Y(v));
        }
        ctx.lineWidth = 3;
        ctx.strokeStyle = line;
        ctx.shadowColor = line;
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Where the player cashed out, marked on the curve.
        if (r.cashedAt !== null) {
          const tc = crashSeconds(r.cashedAt);
          if (tc <= seconds + 1e-6) {
            ctx.fillStyle = "#fde68a";
            ctx.beginPath();
            ctx.arc(X(tc), Y(r.cashedAt), 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (!crashedOnScreen) {
          // The gem rocket at the tip, pointing along the curve, with a flame.
          const slope = Math.atan2(Y(Math.exp(0.1 * (seconds + 0.3))) - tipY, X(seconds + 0.3) - tipX);
          rocket(ctx, tipX, tipY, slope, now, effectsRef.current !== "off");
          boomAt.current = 0;
        } else if (boomAt.current === 0) {
          boomAt.current = now;
          if (effectsRef.current !== "off") {
            for (let k = 0; k < (effectsRef.current === "full" ? 70 : 28); k++) {
              const a = Math.random() * Math.PI * 2;
              const v = 40 + Math.random() * 220;
              particles.current.push({ x: tipX, y: tipY, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, hue: Math.random() < 0.5 ? 340 : 275 });
            }
          }
        }
      }

      // Burst particles.
      particles.current = particles.current.filter((p) => p.life > 0);
      for (const p of particles.current) {
        p.life -= dt * 1.1;
        p.vy += 160 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = `hsl(${p.hue} 90% 70%)`;
        ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      }
      ctx.globalAlpha = 1;

      // Readout and per-step clicks, pushed to React only when the shown value changes.
      setShown((prev) => (prev === m ? prev : m));
      if (r?.status === "flying") {
        // A soft clink every half step up.
        const half = Math.floor(m * 2);
        if (half !== lastStep.current && m > 1) {
          lastStep.current = half;
          play("count", Math.min(1, (m - 1) / 10));
        }
      }
      const isEnded = !r || (r.status !== "flying" && crashedOnScreen);
      if (isEnded !== endedRef.current) {
        endedRef.current = isEnded;
        setEnded(isEnded);
        if (isEnded && r?.status === "crashed") {
          play("lose");
          setFresh(true);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [displaySeconds, play]);

  async function send(launch: Pending) {
    setSending(true);
    setMessage(null);
    try {
      const sentAt = Date.now();
      const result = await apiFetch<CrashResult>("/api/arcade/crash", { method: "POST", json: { action: "launch", roundId: launch.id, bet: launch.bet, autoCashout: launch.autoCashout } });
      // Sync to the server clock, splitting the round trip.
      offset.current = Date.parse(result.serverNow) - (sentAt + Date.now()) / 2;
      setPending(null);
      setBalance(result.balance);
      announceBalance(result.balance);
      setFresh(false);
      lastStep.current = 2;
      particles.current = [];
      endedRef.current = false;
      setEnded(false);
      settle(result);
    } catch (error) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        setMessage(error.message);
        setPending(null);
      } else {
        setPending(launch);
        setMessage("Connection lost at launch. Check it; a launch is never charged twice.");
      }
    } finally {
      setSending(false);
    }
  }

  function launch() {
    if (reason || pending || sending || flying) return;
    play("spin");
    void send({ id: crypto.randomUUID(), bet, autoCashout: autoOn ? Math.round(autoValue * 100) / 100 : null });
  }

  async function cashout() {
    if (!round || round.status !== "flying" || sending) return;
    setSending(true);
    play("click");
    try {
      const result = await apiFetch<CrashResult>("/api/arcade/crash", { method: "POST", json: { action: "cashout", roundId: round.roundId } });
      settle(result);
      if (result.status === "crashed") setMessage("Too late: it crashed before your cash-out arrived.");
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "The cash-out didn’t reach the pad. Try again; it is safe to repeat.");
    } finally {
      setSending(false);
    }
  }

  // Space launches or cashes out, the way players expect from crash games.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, button, select, [contenteditable]")) return;
      event.preventDefault();
      document.getElementById("crash-action")?.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const liveCash = round && flying ? Math.floor(round.bet * shown) : 0;
  const stageState = !round ? "idle" : round.status === "cashed" ? "cashed" : ended && round.status === "crashed" ? "crashed" : "flying";
  const sub = !round
    ? "Ready for launch"
    : round.status === "cashed"
      ? `Cashed out · ${signed(round.net)}${ended && round.crashPoint ? ` · crashed at ${fmtMultiplier(round.crashPoint)}` : ""}`
      : stageState === "crashed"
        ? `Crashed · −${fmtCoins(round.bet)}`
        : round.autoCashout
          ? `Auto cash-out at ${fmtMultiplier(round.autoCashout)}`
          : "Flying";
  const readout = round?.status === "cashed" && round.cashedAt !== null && !flying ? round.cashedAt : shown;

  const recent: RecentRow[] = history.map((row) => ({
    id: row.id,
    label: (
      <>
        <span className={row.cashedAt ? "text-amber-200" : undefined}>{row.cashedAt ? fmtMultiplier(row.cashedAt) : "Crashed"}</span>
        <small>at {fmtMultiplier(row.crashPoint)}</small>
      </>
    ),
    description: row.cashedAt ? `Cashed out at ${fmtMultiplier(row.cashedAt)}, crashed at ${fmtMultiplier(row.crashPoint)}` : `Crashed at ${fmtMultiplier(row.crashPoint)}`,
    bet: row.bet,
    net: row.payout - row.bet,
  }));

  return (
    <CasinoLayout
      header={<CasinoHeader title="Crash" balance={balance} />}
      stage={
        <div className="slots-cabinet">
          <div className="crash-history" aria-label="Recent crash points">
            {history.length === 0 ? <span className="crash-pill">No flights yet</span> : null}
            {history.map((row) => (
              <span key={row.id} className="crash-pill" data-high={row.crashPoint >= 2 || undefined}>
                {fmtMultiplier(row.crashPoint)}
              </span>
            ))}
          </div>
          <div className="casino-screen crash-stage" data-state={stageState} data-fresh={fresh || undefined}>
            <canvas ref={canvas} aria-hidden />
            <div className="crash-readout">
              <span className="crash-mult">{fmtMultiplier(readout)}</span>
              <span className="crash-sub">{sub}</span>
            </div>
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {round && ended ? (round.status === "cashed" ? `Cashed out at ${fmtMultiplier(round.cashedAt!)}, won ${coins(round.payout)}.` : `Crashed at ${fmtMultiplier(round.crashPoint ?? 1)}.`) : ""}
          </p>
        </div>
      }
      console={
        <>
          <BetPicker bet={bet} onChange={setBet} balance={balance} disabled={flying || sending} bets={CRASH_BETS} />
          <fieldset disabled={flying || sending}>
            <legend className="slots-label">Auto cash-out</legend>
            <div className="casino-seg mb-2">
              <button type="button" className="slots-chip" data-on={!autoOn || undefined} aria-pressed={!autoOn} onClick={() => setAutoOn(false)}>
                Off
              </button>
              <button type="button" className="slots-chip" data-on={autoOn || undefined} aria-pressed={autoOn} onClick={() => setAutoOn(true)}>
                On
              </button>
            </div>
            {autoOn ? (
              <label className="casino-input">
                <input inputMode="decimal" value={autoText} onChange={(event) => setAutoText(event.target.value.replace(/[^\d.]/g, ""))} aria-label="Auto cash-out multiplier" />
                <span>×</span>
              </label>
            ) : null}
            <p className="slots-note">{autoOn ? (autoValid ? `Pays ${fmtCoins(Math.floor(bet * autoValue))} · reached ${oneIn(crashChance(autoValue))}. Works even if you leave.` : "Enter 1.01 to 1,000.") : "Without it, leaving mid-flight loses the bet."}</p>
          </fieldset>
          <SessionStats session={session} onReset={resetSession} noun="Flights" />
          {flying ? (
            <button id="crash-action" type="button" className="slots-spin" onClick={() => void cashout()} disabled={sending || ended}>
              {sending ? <Loader2 aria-hidden className="size-6 animate-spin" /> : <span className="flex flex-col items-center leading-tight">Cash out<small className="text-sm font-bold opacity-80">{fmtCoins(liveCash)}</small></span>}
            </button>
          ) : (
            <button id="crash-action" type="button" className="slots-spin" onClick={launch} disabled={Boolean(reason) || Boolean(pending) || sending} aria-describedby={reason ? "crash-reason" : undefined}>
              {sending ? <Loader2 aria-hidden className="size-6 animate-spin" /> : "Launch"}
            </button>
          )}
          {reason && !flying ? (
            <p id="crash-reason" className="slots-note">
              {reason}
            </p>
          ) : null}
          {pending ? (
            <Button variant="outline" size="sm" className="w-full" onClick={() => void send(pending)}>
              <RotateCcw aria-hidden />
              Check the launch
            </Button>
          ) : null}
          {message ? <p className="slots-note">{message}</p> : null}
          <p className="slots-fine">Space to launch or cash out · coins only</p>
        </>
      }
      panels={
        <>
          <section aria-labelledby="crash-odds" className="slots-panel">
            <h2 id="crash-odds" className="slots-heading">
              Odds
            </h2>
            <table className="casino-odds">
              <thead>
                <tr>
                  <th scope="col">Cash out at</th>
                  <th scope="col">Coins</th>
                  <th scope="col">Reached</th>
                  <th scope="col">After</th>
                </tr>
              </thead>
              <tbody>
                {TARGETS.map((x) => (
                  <tr key={x} data-on={(autoOn && autoValid && Math.abs(autoValue - x) < 1e-9) || undefined}>
                    <td className="casino-mult">{fmtMultiplier(x)}</td>
                    <td>{fmtCoins(Math.floor(bet * x))}</td>
                    <td>{oneIn(crashChance(x))}</td>
                    <td>{crashSeconds(x).toFixed(1)}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <details className="slots-details">
              <summary>Odds and rules</summary>
              <p className="mt-2">
                The multiplier grows from 1.00× and the rocket crashes at a point drawn securely by the server at launch and kept secret until the flight ends. A flight reaches
                any multiplier x with chance 0.97 ÷ x, so every cash-out target returns 97% of coins wagered over time. 3% of flights crash at 1.00×. Top multiplier 1,000×.
              </p>
              <p className="mt-1">
                The server&apos;s clock decides your cash-out; the display runs a split second behind it, so you are paid at least what you see. Up to 60 launches a minute.
              </p>
            </details>
          </section>
          <RecentList title="Recent flights" rows={recent} empty="No flights yet." />
        </>
      }
    />
  );
}

/** A grid step that gives four to six lines over `span`. */
function niceStep(span: number) {
  const raw = span / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3.5 ? 2.5 : n < 7.5 ? 5 : 10) * pow;
}

/** The gem rocket: a cut amethyst hull with a flickering flame, rotated along the curve. */
function rocket(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, now: number, flicker: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const f = flicker ? 0.75 + Math.sin(now / 40) * 0.15 + Math.random() * 0.1 : 0.85;
  const flame = ctx.createLinearGradient(-34 * f, 0, -6, 0);
  flame.addColorStop(0, "rgba(244, 114, 182, 0)");
  flame.addColorStop(0.5, "rgba(251, 191, 36, 0.8)");
  flame.addColorStop(1, "rgba(255, 255, 255, 0.95)");
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(-6, -5);
  ctx.quadraticCurveTo(-30 * f, 0, -6, 5);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
  glow.addColorStop(0, "rgba(216, 180, 254, 0.5)");
  glow.addColorStop(1, "rgba(216, 180, 254, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  // Hull: an elongated brilliant, lit on top.
  const hull = ctx.createLinearGradient(0, -8, 0, 8);
  hull.addColorStop(0, "#f5d0fe");
  hull.addColorStop(0.5, "#a855f7");
  hull.addColorStop(1, "#3b0764");
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(4, -8);
  ctx.lineTo(-8, -6);
  ctx.lineTo(-8, 6);
  ctx.lineTo(4, 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, 0);
  ctx.moveTo(4, -8);
  ctx.lineTo(4, 8);
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  ctx.beginPath();
  ctx.moveTo(10, -1.5);
  ctx.lineTo(4, -6);
  ctx.lineTo(1, -1.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
