"use client";

import { useEffect, useReducer, useRef, useState, type KeyboardEvent } from "react";
import { Download, EyeOff, Heart, Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LabProps } from ".";

type Choice = { label: string; ok: boolean; reply: string };
type Demand =
  | { at: number; kind: "choice"; ask: string; options: Choice[] }
  | { at: number; kind: "cheer"; ask: string; count: number }
  | { at: number; kind: "type"; ask: string; phrase: string }
  | { at: number; kind: "away"; ask: string; seconds: number }
  | { at: number; kind: "hug"; ask: string; ms: number };

const DEMANDS: Demand[] = [
  {
    at: 12,
    kind: "choice",
    ask: "I’m nervous. Could you say something encouraging?",
    options: [
      { label: "Just load already.", ok: false, reply: "Wow. Okay. I’ll remember that." },
      { label: "You’ve got this!", ok: true, reply: "I… I do have this." },
      { label: "Have you tried turning yourself off and on again?", ok: false, reply: "That’s how I lost my last 40%." },
    ],
  },
  { at: 31, kind: "cheer", ask: "I need a crowd. Cheer for me. Ten times. With feeling.", count: 10 },
  {
    at: 47,
    kind: "choice",
    ask: "Halfway is the scariest part. Say something nice about my colour.",
    options: [
      { label: "It’s fine, I guess.", ok: false, reply: "“Fine.” FINE." },
      { label: "Have you considered green?", ok: false, reply: "I’m not changing for you." },
      { label: "What a confident, trustworthy blue.", ok: true, reply: "I was going for trustworthy! You noticed!" },
    ],
  },
  { at: 64, kind: "type", ask: "Say it like you mean it. Type: you are a very good bar", phrase: "you are a very good bar" },
  { at: 83, kind: "away", ask: "I can’t load while you’re watching. Please look away for a moment.", seconds: 3 },
  { at: 99, kind: "hug", ask: "So close. I just need… a hug. Press and hold.", ms: 1800 },
];
const FACES = ["(•‿•)", "(°ㅁ°)", "(ᵔᴥᵔ)", "(◕‿◕)", "(⊙_⊙)", "(ノ﹏ヽ)", "(✿◠‿◠)"];

type State = { started: boolean; pct: number; stage: number; waiting: boolean; reply: string };
type Action = { type: "start" } | { type: "tick"; step: number; easy: boolean } | { type: "satisfy"; reply: string };

function reducer(state: State, action: Action): State {
  if (action.type === "start") return { ...state, started: true, reply: "Here we go. Gently, please." };
  if (action.type === "satisfy") return { ...state, waiting: false, stage: state.stage + 1, reply: action.reply };
  if (!state.started || state.waiting || state.pct >= 100) return state;
  const pct = Math.min(100, state.pct + action.step * (action.easy ? 3 : 1));
  // Easy mode waves every demand through, so leaving it later never rewinds the bar.
  if (action.easy) return { ...state, pct, stage: Math.max(state.stage, DEMANDS.filter((item) => item.at <= pct).length) };
  const demand = DEMANDS[state.stage];
  if (demand && pct >= demand.at) return { ...state, pct: demand.at, waiting: true };
  return { ...state, pct };
}

export function ProgressNegotiator({ assist, celebrate }: LabProps) {
  const [state, dispatch] = useReducer(reducer, { started: false, pct: 0, stage: 0, waiting: false, reply: "" });
  const done = state.pct >= 100;
  const demand = state.waiting && !assist ? DEMANDS[state.stage] : null;
  const pending = state.waiting && assist;

  useEffect(() => {
    if (!state.started || done || (state.waiting && !assist)) return;
    const id = setInterval(() => dispatch({ type: "tick", step: 0.35 + Math.random() * 1.1, easy: assist }), 110);
    return () => clearInterval(id);
  }, [state.started, state.waiting, done, assist]);
  useEffect(() => {
    if (done) celebrate();
  }, [done, celebrate]);

  const face = done ? "(ᵔ◡ᵔ)" : demand ? FACES[(state.stage + 1) % FACES.length] : FACES[0];
  const line = done
    ? "Download complete! I couldn’t have done it without you. Literally."
    : demand
      ? demand.ask
      : assist
        ? pending
          ? "Easy mode: no conditions. Carrying on."
          : state.started
            ? "Easy mode: downloading without any emotional support required."
            : "Easy mode: a perfectly ordinary download."
        : state.reply || "Hi, I’m Percy, your progress bar. I’m a little sensitive, but I’m sure we’ll be fine.";

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="lab-box space-y-3 p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <Download aria-hidden className="size-4 shrink-0 text-(--lab-muted)" />
            <span className="truncate font-medium">definitely-a-real-file.zip</span>
          </span>
          <span className="lab-mono shrink-0 text-xs text-muted-foreground tabular-nums">
            {Math.floor(state.pct)}% of 4.2 MB · pretend
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Pretend download"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.floor(state.pct)}
          aria-valuetext={`${Math.floor(state.pct)}%${demand ? ", stalled until you help" : ""}`}
          className="relative h-6 overflow-hidden rounded-full border border-(--lab-line-strong) bg-(--lab-sunken)"
        >
          <span
            className={cn("absolute inset-y-0 left-0 rounded-full transition-[width] duration-150 ease-linear", done ? "bg-(--lab-good)" : "bg-(--lab-accent)", demand && "lab-throb")}
            style={{ width: `${state.pct}%` }}
          />
        </div>
        <div className="flex items-start gap-3">
          <span aria-hidden className={cn("lab-mono shrink-0 text-lg", demand && "lab-wobble")}>
            {face}
          </span>
          <p aria-live="polite" className="min-h-10 text-sm font-medium">
            {line}
          </p>
        </div>
      </div>

      {!state.started ? (
        <button type="button" onClick={() => dispatch({ type: "start" })} className="lab-btn lab-btn-primary lab-btn-lg">
          <Download aria-hidden className="size-5" />
          Start download
        </button>
      ) : demand ? (
        <DemandPanel key={state.stage} demand={demand} onDone={(reply) => dispatch({ type: "satisfy", reply })} />
      ) : pending ? (
        <button type="button" onClick={() => dispatch({ type: "satisfy", reply: "Thank you. Carrying on." })} className="lab-btn">
          Continue
        </button>
      ) : done ? (
        <div className="lab-box lab-pop flex items-center gap-4 p-4">
          <span role="img" aria-label="A duck" className="text-4xl">
            🦆
          </span>
          <div>
            <p className="font-semibold">You downloaded: one high-resolution picture of a duck.</p>
            <p className="text-sm text-muted-foreground">It isn’t saved anywhere, which the duck says is fine.</p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Percy is working. Try not to hover.</p>
      )}
    </div>
  );
}

function DemandPanel({ demand, onDone }: { demand: Demand; onDone: (reply: string) => void }) {
  if (demand.kind === "choice") return <ChoiceDemand options={demand.options} onDone={onDone} />;
  if (demand.kind === "cheer") return <CheerDemand count={demand.count} onDone={onDone} />;
  if (demand.kind === "type") return <TypeDemand phrase={demand.phrase} onDone={onDone} />;
  if (demand.kind === "away") return <AwayDemand seconds={demand.seconds} onDone={onDone} />;
  return <HugDemand ms={demand.ms} onDone={onDone} />;
}

function ChoiceDemand({ options, onDone }: { options: Choice[]; onDone: (reply: string) => void }) {
  const [snub, setSnub] = useState("");
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Pick something to say" className="grid gap-2">
        {options.map((option) => (
          <button key={option.label} type="button" onClick={() => (option.ok ? onDone(option.reply) : setSnub(option.reply))} className="lab-btn lab-btn-wrap justify-start text-left">
            “{option.label}”
          </button>
        ))}
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-(--lab-bad)">
        {snub}
      </p>
    </div>
  );
}

function CheerDemand({ count, onDone }: { count: number; onDone: (reply: string) => void }) {
  const [cheers, setCheers] = useState(0);
  const shouts = ["Go Percy!", "You can do it!", "Pixels! Pixels!", "Load that file!", "Percy! Percy!"];
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => {
          if (cheers + 1 >= count) onDone("I heard every one of those. I’m not crying, it’s a rendering artefact.");
          else setCheers(cheers + 1);
        }}
        className="lab-btn lab-btn-primary lab-btn-lg"
      >
        <Megaphone aria-hidden className="size-5" />
        Cheer
      </button>
      <p aria-live="polite" className="text-sm">
        {cheers ? `“${shouts[cheers % shouts.length]}” ` : ""}
        <span className="lab-mono text-xs text-muted-foreground tabular-nums">
          {cheers} / {count}
        </span>
      </p>
    </div>
  );
}

function TypeDemand({ phrase, onDone }: { phrase: string; onDone: (reply: string) => void }) {
  const [text, setText] = useState("");
  return (
    <div className="space-y-1.5">
      <label htmlFor="percy-type" className="text-sm font-medium">
        Your heartfelt words
      </label>
      <input
        id="percy-type"
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (next.toLowerCase().replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim() === phrase) onDone("I AM a very good bar. Look at me go.");
        }}
        placeholder={phrase}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="lab-input"
      />
      <p className="text-xs text-muted-foreground">Punctuation and capitals optional. Sincerity mandatory.</p>
    </div>
  );
}

function AwayDemand({ seconds, onDone }: { seconds: number; onDone: (reply: string) => void }) {
  const [left, setLeft] = useState<number | null>(null);
  const [peeks, setPeeks] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);

  function lookAway() {
    setLeft(seconds);
    clearInterval(timer.current);
    let remaining = seconds;
    timer.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer.current);
        onDone("Thank you for not looking. I did something embarrassing and feel much faster now.");
      } else setLeft(remaining);
    }, 1000);
  }
  function peek() {
    clearInterval(timer.current);
    setLeft(null);
    setPeeks(peeks + 1);
  }

  return left === null ? (
    <div className="space-y-2">
      <button type="button" onClick={lookAway} className="lab-btn lab-btn-primary">
        <EyeOff aria-hidden className="size-4" />
        Look away
      </button>
      {peeks ? <p className="text-sm text-(--lab-bad)">You peeked! Percy is mortified. Look away again, properly this time.</p> : null}
    </div>
  ) : (
    <div className="lab-arena grid min-h-28 place-items-center p-4 text-center">
      <div className="space-y-2">
        <p aria-live="polite" className="text-sm font-medium">
          Not looking… {left}
        </p>
        <button type="button" onClick={peek} className="lab-btn lab-btn-ghost">
          Peek
        </button>
      </div>
    </div>
  );
}

function HugDemand({ ms, onDone }: { ms: number; onDone: (reply: string) => void }) {
  const [held, setHeld] = useState(0);
  const [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const start = useRef(0);
  useEffect(() => () => clearInterval(timer.current), []);

  function begin() {
    if (timer.current) return;
    start.current = performance.now();
    setNote("");
    timer.current = setInterval(() => {
      const elapsed = performance.now() - start.current;
      if (elapsed >= ms) {
        clearInterval(timer.current);
        timer.current = undefined;
        onDone("That was exactly what I needed. Finishing up now!");
      } else setHeld(elapsed / ms);
    }, 40);
  }
  function end() {
    if (!timer.current) return;
    clearInterval(timer.current);
    timer.current = undefined;
    setHeld(0);
    setNote("That was more of a handshake. A longer hug, please.");
  }
  function onKeyDown(event: KeyboardEvent) {
    if ((event.key === " " || event.key === "Enter") && !event.repeat) {
      event.preventDefault();
      begin();
    }
  }
  function onKeyUp(event: KeyboardEvent) {
    if (event.key === " " || event.key === "Enter") end();
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          begin();
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={end}
        onContextMenu={(event) => event.preventDefault()}
        className="lab-btn lab-btn-primary lab-btn-lg relative touch-none overflow-hidden select-none"
      >
        <span aria-hidden className="absolute inset-y-0 left-0 bg-white/25" style={{ width: `${held * 100}%` }} />
        <Heart aria-hidden className="relative size-5" />
        <span className="relative">Hold to hug</span>
      </button>
      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
        {note || "Hold with a pointer or finger, or hold Space or Enter."}
      </p>
    </div>
  );
}
