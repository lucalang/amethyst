"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { ArcadeProvider, useArcade } from "@/components/arcade/game-shell";
import { Button } from "@/components/ui/button";
import { showGift } from "@/components/arcade/gift-note";
import { ApiError, apiFetch } from "@/lib/api-client";
import {
  boardKey,
  CASINO_BETS,
  fmtCoins,
  fmtMultiplier,
  oneIn,
  plinkoChances,
  plinkoReturn,
  PLINKO_RISKS,
  PLINKO_ROWS,
  type PlinkoBoard,
  type PlinkoDropResult,
  type PlinkoRisk,
  type PlinkoRows,
} from "@/lib/casino";
import { announceBalance, BetPicker, CasinoHeader, CasinoLayout, coins, RecentList, SessionStats, signed, useCasinoSession, useCasinoSound, type RecentRow } from "./casino-ui";

export type PlinkoHistoryRow = { id: string; bet: number; rows: number; risk: string; multiplier: number; payout: number };
type Props = { boards: PlinkoBoard[]; balance: number; history: PlinkoHistoryRow[] };
type Pending = { id: string; bet: number; rows: PlinkoRows; risk: PlinkoRisk };

/** A gem in flight: the server's path, played back peg by peg. */
type Ball = { id: string; path: boolean[]; slot: number; rows: number; start: number; seg: number; landed: boolean; trail: { x: number; y: number }[] };

const MAX_HISTORY = 10;

export function Plinko(props: Props) {
  return (
    <ArcadeProvider>
      <PlinkoGame {...props} />
    </ArcadeProvider>
  );
}

function PlinkoGame({ boards, balance: initialBalance, history: initialHistory }: Props) {
  const { effects } = useArcade();
  const play = useCasinoSound();
  const [balance, setBalance] = useState(initialBalance);
  const [history, setHistory] = useState(initialHistory);
  const [bet, setBet] = useState<number>(CASINO_BETS[2]);
  const [rows, setRows] = useState<PlinkoRows>(12);
  const [risk, setRisk] = useState<PlinkoRisk>("medium");
  const [inFlight, setInFlight] = useState(0);
  const [requests, setRequests] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [last, setLast] = useState<PlinkoDropResult | null>(null);
  const [hits, setHits] = useState<Record<number, number>>({});
  /** Profit and loss since this page was opened (or last reset), counted as each gem lands. */
  const { session, record, reset: resetSession } = useCasinoSession();

  const boardMap = useMemo(() => new Map(boards.map((b) => [boardKey(b.rows, b.risk), b])), [boards]);
  const board = boardMap.get(boardKey(rows, risk)) ?? boards[0];

  const canvas = useRef<HTMLCanvasElement>(null);
  const balls = useRef<Ball[]>([]);
  const flashes = useRef(new Map<string, number>());
  const frame = useRef(0);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const rowsRef = useRef(rows);
  const effectsRef = useRef(effects);
  const latest = useRef<{ at: string; balance: number } | null>(null);
  const draw = useRef<(now: number) => void>(() => {});

  useEffect(() => {
    rowsRef.current = rows;
    effectsRef.current = effects;
    draw.current(performance.now());
  }, [rows, effects]);

  // Board geometry for the current number of rows at the canvas's CSS size.
  function geometry(w: number, n: number) {
    const gap = w / (n + 2);
    const rowGap = gap * 0.8;
    const top = gap * 0.95;
    const pegR = Math.max(1.6, gap * 0.085);
    const ballR = gap * 0.24;
    const h = top + (n - 1) * rowGap + gap * 0.75;
    return { gap, rowGap, top, pegR, ballR, h };
  }

  // Size the canvas to its box and redraw; height follows the board's shape.
  useEffect(() => {
    const node = canvas.current!;
    const resize = () => {
      const w = node.parentElement!.clientWidth;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const { h } = geometry(w, rowsRef.current);
      size.current = { w, h, dpr };
      node.width = Math.round(w * dpr);
      node.height = Math.round(h * dpr);
      node.style.height = `${h}px`;
      draw.current(performance.now());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node.parentElement!);
    resize();
    return () => observer.disconnect();
  }, [rows]);

  // Where a ball is `t` seconds into its drop, and which pegs it has struck.
  function ballAt(ball: Ball, now: number, g: ReturnType<typeof geometry>, w: number) {
    const elapsed = (now - ball.start) / 1000;
    const contact = (i: number) => {
      let rights = 0;
      for (let r = 0; r < i; r++) if (ball.path[r]) rights++;
      return { x: w / 2 + (rights - i / 2) * g.gap, y: g.top + i * g.rowGap - g.pegR - g.ballR * 0.9 };
    };
    const segIndex = Math.floor(elapsed / ball.seg);
    const t = (elapsed - segIndex * ball.seg) / ball.seg;
    if (segIndex <= 0) {
      const to = contact(0);
      const from = { x: w / 2, y: -g.ballR };
      const e = Math.max(0, t) ** 2;
      return { x: from.x, y: from.y + (to.y - from.y) * e, row: -1, done: false };
    }
    const i = segIndex - 1;
    if (i >= ball.rows) {
      const x = w / 2 + (ball.slot - ball.rows / 2) * g.gap;
      return { x, y: size.current.h + g.ballR * 2, row: ball.rows, done: true };
    }
    const from = contact(i);
    const to =
      i + 1 < ball.rows
        ? contact(i + 1)
        : { x: w / 2 + (ball.slot - ball.rows / 2) * g.gap, y: size.current.h + g.ballR * 2 };
    const ease = 1 - (1 - t) ** 2;
    const hop = g.rowGap * 0.32;
    return { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * t * t - hop * 4 * t * (1 - t), row: i, done: false };
  }

  function paint(now: number) {
    const node = canvas.current;
    if (!node) return;
    const ctx = node.getContext("2d")!;
    const { w, h, dpr } = size.current;
    const n = rowsRef.current;
    const g = geometry(w, n);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Pegs: pearl studs that flare when struck.
    for (let i = 0; i < n; i++) {
      const y = g.top + i * g.rowGap;
      for (let j = 0; j < i + 3; j++) {
        const x = w / 2 + (j - (i + 2) / 2) * g.gap;
        const hit = flashes.current.get(`${i}:${j}`);
        const glow = hit ? Math.max(0, 1 - (now - hit) / 320) : 0;
        if (glow > 0) {
          const halo = ctx.createRadialGradient(x, y, 0, x, y, g.pegR * 6);
          halo.addColorStop(0, `rgba(240, 171, 252, ${0.55 * glow})`);
          halo.addColorStop(1, "rgba(240, 171, 252, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(x, y, g.pegR * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        const fill = ctx.createRadialGradient(x - g.pegR * 0.35, y - g.pegR * 0.4, 0, x, y, g.pegR * 1.2);
        fill.addColorStop(0, glow > 0 ? "#ffffff" : "#f3e8ff");
        fill.addColorStop(1, glow > 0 ? "#f0abfc" : "#8b5cf6");
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x, y, g.pegR * (1 + glow * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Gems with a short glowing trail.
    for (const ball of balls.current) {
      if (ball.rows !== n) continue;
      const p = ballAt(ball, now, g, w);
      ball.trail.push({ x: p.x, y: p.y });
      if (ball.trail.length > 7) ball.trail.shift();
      ball.trail.forEach((q, k) => {
        const a = ((k + 1) / ball.trail.length) * 0.22;
        ctx.fillStyle = `rgba(192, 132, 252, ${a})`;
        ctx.beginPath();
        ctx.arc(q.x, q.y, g.ballR * (0.4 + (k / ball.trail.length) * 0.5), 0, Math.PI * 2);
        ctx.fill();
      });
      gem(ctx, p.x, p.y, g.ballR);
    }
  }

  function gem(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    glow.addColorStop(0, "rgba(216, 180, 254, 0.45)");
    glow.addColorStop(1, "rgba(216, 180, 254, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    // An octagonal cut with a lit crown and a darker pavilion.
    const sides = 8;
    const body = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    body.addColorStop(0, "#f5d0fe");
    body.addColorStop(0.45, "#a855f7");
    body.addColorStop(1, "#4c1d95");
    ctx.fillStyle = body;
    ctx.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + Math.PI / 8;
      ctx[k ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.moveTo(x - r * 0.5, y - r * 0.15);
    ctx.lineTo(x - r * 0.1, y - r * 0.6);
    ctx.lineTo(x + r * 0.15, y - r * 0.2);
    ctx.closePath();
    ctx.fill();
  }

  // Effects and the animation loop always paint with this render's values; each render repaints once
  // (this runs after the sizing effects above, so the first paint happens here).
  useEffect(() => {
    draw.current = paint;
    paint(performance.now());
  });

  // One loop for every gem in the air: strikes pegs, lands, then stops when the board is quiet.
  function loop() {
    cancelAnimationFrame(frame.current);
    const tick = () => {
      const { w } = size.current;
      const g = geometry(w, rowsRef.current);
      const now = performance.now();
      for (const ball of balls.current) {
        if (ball.landed) continue;
        const p = ballAt(ball, now, g, w);
        if (p.row >= 0 && p.row < ball.rows) {
          let rights = 0;
          for (let r = 0; r < p.row; r++) if (ball.path[r]) rights++;
          const key = `${p.row}:${rights + 1}`;
          const struck = `${ball.id}:${p.row}`;
          if (!flashes.current.has(struck)) {
            flashes.current.set(struck, now);
            flashes.current.set(key, now);
            play("tick", p.row / ball.rows);
          }
        }
        if (p.done) land(ball);
      }
      for (const [key, at] of flashes.current) if (now - at > 1500) flashes.current.delete(key);
      balls.current = balls.current.filter((b) => !b.landed);
      draw.current(now);
      if (balls.current.length || [...flashes.current.values()].some((at) => now - at < 320)) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const results = useRef(new Map<string, PlinkoDropResult>());

  function land(ball: Ball) {
    ball.landed = true;
    const result = results.current.get(ball.id);
    results.current.delete(ball.id);
    if (!result) return;
    finish(result);
  }

  function finish(result: PlinkoDropResult) {
    const m = result.multiplier;
    play(m >= 10 ? "big" : m >= 3 ? "win" : m > 1 ? "small" : m === 1 ? "ding" : "count", 0);
    setHits((h) => ({ ...h, [result.slot]: (h[result.slot] ?? 0) + 1 }));
    setLast(result);
    setBalance((b) => b + result.payout);
    record(result.dropId, result.net, result.multiplier);
    showGift(result.gift);
    setInFlight((n) => n - 1);
    setHistory((h) =>
      [{ id: result.dropId, bet: result.bet, rows: result.rows, risk: result.risk, multiplier: result.multiplier, payout: result.payout }, ...h.filter((r) => r.id !== result.dropId)].slice(0, MAX_HISTORY),
    );
  }

  // When nothing is in the air, show the server's exact balance.
  useEffect(() => {
    if (inFlight === 0 && requests === 0 && latest.current) {
      setBalance(latest.current.balance);
      announceBalance(latest.current.balance);
    }
  }, [inFlight, requests]);

  async function send(drop: Pending) {
    setMessage(null);
    setRequests((n) => n + 1);
    try {
      const result = await apiFetch<PlinkoDropResult>("/api/arcade/plinko", { method: "POST", json: { dropId: drop.id, bet: drop.bet, rows: drop.rows, risk: drop.risk } });
      if (!latest.current || result.createdAt >= latest.current.at) latest.current = { at: result.createdAt, balance: result.balance };
      setPending((p) => (p?.id === drop.id ? null : p));
      setInFlight((n) => n + 1);
      if (effectsRef.current === "off" || result.rows !== rowsRef.current) {
        finish(result);
      } else {
        const seg = (effectsRef.current === "subtle" ? 1.1 : 2.1) / (result.rows + 2);
        results.current.set(result.dropId, result);
        balls.current.push({ id: result.dropId, path: result.path, slot: result.slot, rows: result.rows, start: performance.now(), seg, landed: false, trail: [] });
        loop();
      }
    } catch (error) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        // A definite answer: refused, nothing charged.
        setBalance((b) => b + drop.bet);
        setMessage(error.message);
        setPending((p) => (p?.id === drop.id ? null : p));
      } else {
        setPending(drop);
        setMessage("Connection lost mid-drop. Check it; a drop is never charged twice.");
      }
    } finally {
      setRequests((n) => n - 1);
    }
  }

  const reason = bet > balance ? "Not enough coins for that bet." : null;

  function drop() {
    if (reason || pending || !board) return;
    play("click");
    setBalance((b) => b - bet);
    void send({ id: crypto.randomUUID(), bet, rows, risk });
  }

  const chances = plinkoChances(rows);
  const busy = inFlight > 0 || requests > 0;
  const recent: RecentRow[] = history.map((row) => ({
    id: row.id,
    label: (
      <>
        <span className={row.multiplier >= 1 ? "text-amber-200" : undefined}>{fmtMultiplier(row.multiplier)}</span>
        <small>
          {row.rows} rows · {row.risk}
        </small>
      </>
    ),
    description: `${fmtMultiplier(row.multiplier)} on ${row.rows} rows, ${row.risk} risk`,
    bet: row.bet,
    net: row.payout - row.bet,
  }));

  return (
    <CasinoLayout
      header={<CasinoHeader title="Plinko" balance={balance} />}
      stage={
        <div className="slots-cabinet">
          <div className="slots-marquee" data-result={last ? (last.payout > last.bet ? "win" : "lose") : undefined} style={{ minHeight: "5rem" }}>
            <span key={last?.dropId ?? "idle"} className="slots-title">
              {last ? fmtMultiplier(last.multiplier) : "Plinko"}
            </span>
            {last ? <span className="slots-sub">{last.payout > 0 ? `${signed(last.net)} coins` : `−${fmtCoins(last.bet)}`}</span> : null}
          </div>
          <div className="casino-screen plinko-board">
            <canvas ref={canvas} aria-hidden />
            <div className="plinko-slots" style={{ "--slots": rows + 1 } as CSSProperties} aria-hidden>
              {board?.multipliers.map((m, k) => {
                const edge = Math.abs(k - rows / 2) / (rows / 2);
                return (
                  <span key={`${rows}-${k}-${hits[k] ?? 0}`} className="plinko-slot" data-hit={hits[k] ? true : undefined} style={{ "--heat": edge ** 1.6 } as CSSProperties}>
                    {m >= 100 ? Math.round(m) : m}
                  </span>
                );
              })}
            </div>
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {last && inFlight === 0 ? `Landed on ${fmtMultiplier(last.multiplier)}. ${last.payout > 0 ? `Won ${coins(last.payout)}.` : `Lost ${coins(last.bet)}.`}` : ""}
          </p>
        </div>
      }
      console={
        <>
          <BetPicker bet={bet} onChange={setBet} balance={balance} />
          <fieldset disabled={busy}>
            <legend className="slots-label">Rows</legend>
            <div className="casino-seg">
              {PLINKO_ROWS.map((n) => (
                <button key={n} type="button" className="slots-chip" data-on={rows === n || undefined} aria-pressed={rows === n} onClick={() => {
                    play("click");
                    setHits({});
                    setRows(n);
                  }}>
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={busy}>
            <legend className="slots-label">Risk</legend>
            <div className="casino-seg">
              {PLINKO_RISKS.map((r) => (
                <button key={r} type="button" className="slots-chip" data-on={risk === r || undefined} aria-pressed={risk === r} onClick={() => {
                    play("click");
                    setRisk(r);
                  }}>
                  {r}
                </button>
              ))}
            </div>
          </fieldset>
          {busy ? <p className="slots-note">Board settings unlock when every gem has landed.</p> : null}
          <SessionStats session={session} onReset={resetSession} noun="Drops" />
          <button type="button" className="slots-spin" onClick={drop} disabled={Boolean(reason) || Boolean(pending) || !board} aria-describedby={reason ? "plinko-reason" : undefined}>
            {requests > 0 && inFlight === 0 ? <Loader2 aria-hidden className="size-6 animate-spin" /> : "Drop"}
          </button>
          {reason ? (
            <p id="plinko-reason" className="slots-note">
              {reason}
            </p>
          ) : null}
          {pending ? (
            <Button variant="outline" size="sm" className="w-full" onClick={() => void send(pending)}>
              <RotateCcw aria-hidden />
              Check the drop
            </Button>
          ) : null}
          {message ? <p className="slots-note">{message}</p> : null}
          <p className="slots-fine">Coins only · no cash value</p>
        </>
      }
      panels={
        <>
          <section aria-labelledby="plinko-odds" className="slots-panel">
            <h2 id="plinko-odds" className="slots-heading">
              Payouts · {rows} rows · {risk} risk
            </h2>
            <table className="casino-odds">
              <thead>
                <tr>
                  <th scope="col">Slot</th>
                  <th scope="col">Pays</th>
                  <th scope="col">Coins</th>
                  <th scope="col">Chance</th>
                </tr>
              </thead>
              <tbody>
                {board?.multipliers.slice(0, Math.floor(rows / 2) + 1).map((m, k) => {
                  const centre = k === rows / 2;
                  const chance = centre ? chances[k] : chances[k] * 2;
                  return (
                    <tr key={k}>
                      <td>{k === 0 ? "Edges" : centre ? "Centre" : `${k} in`}</td>
                      <td className="casino-mult">{fmtMultiplier(m)}</td>
                      <td>{fmtCoins(Math.floor(bet * m))}</td>
                      <td>{oneIn(chance)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <details className="slots-details">
              <summary>Odds and rules</summary>
              <p className="mt-2">
                The gem goes left or right at every row with equal chance, so it lands near the centre most often. Payouts are rounded down to whole coins.
              </p>
              <p className="mt-1">
                This board returns {board ? (plinkoReturn(board) * 100).toFixed(2) : "–"}% of coins wagered over time. The server draws each path securely when you press Drop; the
                board only plays it back. Up to 120 drops a minute.
              </p>
            </details>
          </section>
          <RecentList title="Recent drops" rows={recent} empty="No drops yet." />
        </>
      }
    />
  );
}
