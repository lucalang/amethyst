"use client";

import { useEffect, useState } from "react";
import { Eye, Lightbulb, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LabProps } from ".";

/**
 * Each box flips itself plus its `flips` when toggled (Lights Out on a tiny graph). The links have
 * full rank, so every arrangement has exactly one solution and players can never get stuck.
 */
const BOXES = [
  { name: "Read the terms", label: "I have read the terms.", flips: [1], why: "Reading them changed your mind about agreeing." },
  { name: "Agree", label: "I agree to the terms.", flips: [0, 2], why: "Agreeing that fast? The terms suspect you didn’t read them. Also, blankets." },
  { name: "Picnic blanket", label: "I would like a picnic blanket.", flips: [6], why: "A blanket implies sandwiches. Everyone knows this." },
  { name: "Not a robot", label: "I am not a robot.", flips: [4], why: "The robots took that personally." },
  { name: "Fond of robots", label: "I am, however, fond of robots.", flips: [3, 5], why: "Suspiciously pro-robot. Humanity needs re-confirming. Postcards reconsidered." },
  { name: "Moon postcards", label: "Send me postcards from the moon.", flips: [8], why: "Moon postcards attract moon geese." },
  { name: "Sandwiches", label: "Bring sandwiches.", flips: [7], why: "The ordinary sandwiches offended the good sandwiches." },
  { name: "Good sandwiches", label: "Bring the good sandwiches.", flips: [6, 8, 4], why: "Good sandwiches outrank ordinary ones, tempt the geese and upset the robots, who can’t eat." },
  { name: "No goose feeding", label: "I promise not to feed the moon geese.", flips: [5, 0], why: "The geese cancelled your postcards in protest and scribbled on the terms." },
] as const;
/** Pre-ticked, like every good sign-up form. */
const START = BOXES.map((_, i) => i === 2 || i === 5);
const PAR = 4;

const short = (i: number) => BOXES[i].name;

function toggle(state: readonly boolean[], i: number) {
  const next = [...state];
  for (const j of [i, ...BOXES[i].flips]) next[j] = !next[j];
  return next;
}

/** The smallest set of boxes to click to tick everything (brute force over 2⁹ options). */
function solve(state: readonly boolean[]) {
  let best: number[] | null = null;
  for (let mask = 0; mask < 1 << BOXES.length; mask += 1) {
    const picks = BOXES.map((_, i) => i).filter((i) => mask & (1 << i));
    if (best && picks.length >= best.length) continue;
    if (picks.reduce(toggle, state).every(Boolean)) best = picks;
  }
  return best ?? [];
}

export function CheckboxCascade({ assist, celebrate }: LabProps) {
  const [checked, setChecked] = useState<boolean[]>(START);
  const [moves, setMoves] = useState(0);
  const [log, setLog] = useState<{ n: number; text: string }[]>([]);
  const [flash, setFlash] = useState<{ n: number; ids: number[] }>({ n: 0, ids: [] });
  const [hint, setHint] = useState<number | null>(null);
  const [hints, setHints] = useState(0);
  const [fine, setFine] = useState(false);
  const done = checked.every(Boolean);

  useEffect(() => {
    if (done) celebrate();
  }, [done, celebrate]);

  function onToggle(i: number) {
    if (done) return;
    setMoves(moves + 1);
    setHint(null);
    if (assist) {
      setChecked(checked.map((value, j) => (j === i ? !value : value)));
      return;
    }
    const next = toggle(checked, i);
    setChecked(next);
    setFlash({ n: flash.n + 1, ids: [...BOXES[i].flips] });
    const changes = BOXES[i].flips.map((j) => `“${short(j)}” ${next[j] ? "ticked" : "unticked"}`).join(", ");
    setLog([{ n: moves, text: `${BOXES[i].why} (${changes}.)` }, ...log].slice(0, 4));
  }

  function showHint() {
    setHint(solve(checked)[0] ?? null);
    setHints(hints + 1);
  }

  const rating = moves <= PAR ? "Flawless. The geese are in awe." : moves <= PAR * 3 ? "Very respectable. The robots approve." : "A scenic route, but you got there.";

  return (
    <div className="mx-auto grid max-w-3xl items-start gap-6 md:grid-cols-[1fr_15rem]">
      <fieldset className="lab-box space-y-1 p-4">
        <legend className="sr-only">Moon Picnic Club sign-up</legend>
        <p aria-hidden className="mb-2 font-semibold">
          Moon Picnic Club · Membership form
        </p>
        <p className="mb-3 text-sm text-muted-foreground">{assist ? "Easy mode: each box only changes itself." : "Tick every box to join. The boxes have feelings about each other."}</p>
        {BOXES.map((box, i) => (
          <div
            key={`${i}-${flash.ids.includes(i) ? flash.n : 0}`}
            className={cn("rounded-lg px-2 py-1.5 transition-colors", flash.ids.includes(i) && "lab-flash", hint === i && "ring-2 ring-(--lab-accent-text)")}
          >
            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="checkbox" checked={checked[i]} onChange={() => onToggle(i)} disabled={done} className="mt-0.5 size-5 shrink-0 accent-(--lab-accent)" />
              <span>
                {box.label}
                {fine && !assist ? <span className="block text-xs text-muted-foreground">Also flips: {box.flips.map(short).join(", ")}</span> : null}
              </span>
            </label>
          </div>
        ))}
      </fieldset>

      <div className="space-y-3">
        <p className="lab-mono text-xs text-muted-foreground tabular-nums">
          Ticked {checked.filter(Boolean).length} / {BOXES.length} · Clicks {moves} · Par {PAR}
        </p>
        {done ? (
          <div className="lab-box lab-pop space-y-1 p-3">
            <ListChecks aria-hidden className="size-6 text-(--lab-good)" />
            <p className="font-semibold">Welcome to the Moon Picnic Club!</p>
            <p className="text-sm text-muted-foreground">
              {moves} clicks{hints ? `, ${hints} hint${hints === 1 ? "" : "s"}` : ""}. {rating} Membership is entirely fictional, as is the moon’s picnic area.
            </p>
          </div>
        ) : (
          <div aria-live="polite" className="space-y-2">
            {log.length ? (
              <ol className="space-y-1.5 text-sm">
                {log.map((entry, i) => (
                  <li key={entry.n} className={cn("rounded-md border border-(--lab-line) px-2.5 py-1.5", i > 0 && "text-xs text-muted-foreground")}>
                    {entry.text}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">Two boxes came pre-ticked, as is tradition.</p>
            )}
            {hint !== null ? <p className="text-sm font-medium">Hint: try “{short(hint)}”.</p> : null}
          </div>
        )}
        {!done && !assist ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={showHint} className="lab-btn">
              <Lightbulb aria-hidden className="size-4" />
              Hint
            </button>
            <button type="button" aria-pressed={fine} onClick={() => setFine(!fine)} className="lab-btn">
              <Eye aria-hidden className="size-4" />
              Fine print
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
