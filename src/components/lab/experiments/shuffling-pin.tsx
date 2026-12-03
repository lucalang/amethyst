"use client";

import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { Delete, Lock, LockOpen, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LabProps } from ".";

/** The pretend vault code. Written on a pretend sticky note, naturally. */
const PIN = "271828";
const PLAIN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const ROMAN = ["nulla", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
const TALLY = ["∅", "|", "||", "|||", "||||", "𝍸", "𝍸 |", "𝍸 ||", "𝍸 |||", "𝍸 ||||"];

type Look = "digit" | "word" | "sum" | "roman" | "tally" | "mirror";
/** How the keys are labelled after n digits: the keypad gets more paranoid as you go. */
const LOOKS: Look[] = ["digit", "digit", "word", "sum", "roman", "tally"];
const MOODS = [
  "Enter the vault code. The keypad is keeping an eye out for spies.",
  "Was someone looking over your shoulder? Reshuffled, just in case.",
  "Spies can read numerals, so the numbers are spelled out now.",
  "Arithmetic mode. Only the worthy may press.",
  "Roman numerals. Ancient. Impenetrable.",
  "Tally marks for the last digit. The keypad is sweating.",
];
const DENIED = [
  "Access denied. The keypad reshuffled itself out of sheer embarrassment.",
  "Nope. The keypad suggests the sticky note.",
  "Denied again. The keypad has started to pity you a little.",
];

function label(digit: number, look: Look, salt: number) {
  if (look === "word") return WORDS[digit];
  if (look === "roman") return ROMAN[digit];
  if (look === "tally") return TALLY[digit];
  if (look === "sum") {
    if (digit === 0) return "1−1";
    const a = (digit * 7 + salt) % (digit + 1);
    return a === 0 ? `${digit}×1` : `${a}+${digit - a}`;
  }
  return String(digit);
}

function shuffled(previous: number[]) {
  let next = previous;
  // Insist on a different layout, otherwise the paranoia isn't convincing.
  while (next.every((digit, i) => digit === previous[i])) {
    next = [...previous];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
  }
  return next;
}

export function ShufflingPin({ assist, celebrate }: LabProps) {
  const [order, setOrder] = useState(PLAIN);
  const [entry, setEntry] = useState("");
  const [shuffles, setShuffles] = useState(0);
  const [misses, setMisses] = useState(0);
  const [denied, setDenied] = useState(0);
  const [open, setOpen] = useState(false);
  const layout = assist ? PLAIN : order;
  const look: Look = assist ? "digit" : misses >= 2 && entry.length === 5 ? "mirror" : LOOKS[Math.min(entry.length, LOOKS.length - 1)];

  function reshuffle() {
    if (assist) return;
    setOrder((value) => shuffled(value));
    setShuffles((value) => value + 1);
  }

  function press(digit: number) {
    if (open || entry.length >= PIN.length) return;
    const next = entry + digit;
    setDenied(0);
    if (next.length < PIN.length) {
      setEntry(next);
      reshuffle();
      return;
    }
    if (next === PIN) {
      setEntry(next);
      setOpen(true);
      celebrate();
      return;
    }
    setEntry("");
    setMisses((value) => value + 1);
    setDenied((value) => value + 1);
    reshuffle();
  }

  function back() {
    if (open || !entry) return;
    setEntry(entry.slice(0, -1));
    reshuffle();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      press(Number(event.key));
    } else if (event.key === "Backspace") {
      event.preventDefault();
      back();
    }
  }

  const mood = open
    ? "Vault open. Inside: one (1) fictional rubber duck. It looks pleased to see you."
    : denied
      ? DENIED[Math.min(misses - 1, DENIED.length - 1)]
      : assist
        ? "Easy mode: the keypad has calmed down and stays in the usual order."
        : MOODS[Math.min(entry.length, MOODS.length - 1)];

  const key = (digit: number, i: number) => (
    <button
      key={digit}
      type="button"
      aria-label={String(digit)}
      onClick={() => press(digit)}
      disabled={open}
      className="lab-btn h-14 text-lg tabular-nums sm:h-16"
    >
      <span
        key={shuffles}
        aria-hidden
        className={cn("lab-pop inline-block", look === "mirror" && "-scale-x-100", (look === "word" || look === "roman") && "text-sm", look === "sum" && "text-base")}
        style={{ "--i": i } as CSSProperties}
      >
        {label(digit, look === "mirror" ? "digit" : look, shuffles)}
      </span>
    </button>
  );

  return (
    <div className="mx-auto grid max-w-3xl items-start gap-6 md:grid-cols-[1fr_17rem]">
      <div className="space-y-4">
        <div className="lab-box flex items-center gap-3 p-4">
          {open ? <LockOpen aria-hidden className="size-6 shrink-0 text-(--lab-good)" /> : <Lock aria-hidden className="size-6 shrink-0 text-(--lab-muted)" />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Pretend Vault No. 7</p>
            <div aria-hidden className={cn("mt-2 flex gap-2", denied && "lab-shake")} key={`d${misses}`}>
              {Array.from({ length: PIN.length }, (_, i) => (
                <span key={i} className={cn("size-3.5 rounded-full border-2 transition-colors", i < entry.length ? (open ? "border-(--lab-good) bg-(--lab-good)" : "border-(--lab-accent) bg-(--lab-accent)") : "border-(--lab-line-strong)")} />
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              {open ? "Correct code. Vault open." : `${entry.length} of ${PIN.length} digits entered.`}
            </p>
          </div>
        </div>
        <p aria-live="polite" className="min-h-10 text-sm font-medium">
          {mood}
        </p>
        <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2 text-xs text-muted-foreground">
          <p>
            Shuffles: <span className="lab-mono tabular-nums">{shuffles}</span>
          </p>
          <p className="text-right">
            Wrong codes: <span className="lab-mono tabular-nums">{misses}</span>
          </p>
        </div>
        <div className="flex items-start gap-2 rounded-lg border border-(--lab-warn)/35 bg-(--lab-warn)/8 p-3 text-sm -rotate-1">
          <StickyNote aria-hidden className="mt-0.5 size-4 shrink-0 text-(--lab-warn)" />
          <p>
            Sticky note on the monitor: <strong className="lab-mono tracking-widest">{PIN.split("").join(" ")}</strong>
            <span className="block text-xs text-muted-foreground">A made-up code for a made-up vault. Not a real PIN anywhere.</span>
          </p>
        </div>
      </div>

      <div
        role="group"
        aria-label="Keypad. You can also type digits and Backspace while focus is here."
        onKeyDown={onKeyDown}
        className="mx-auto w-full max-w-[17rem] space-y-2"
      >
        <div className="grid grid-cols-3 gap-2">
          {layout.slice(0, 9).map((digit, i) => key(digit, i))}
          <button type="button" aria-label="Delete last digit" onClick={back} disabled={open || !entry} className="lab-btn h-14 sm:h-16">
            <Delete aria-hidden className="size-5" />
          </button>
          {key(layout[9], 9)}
          <span aria-hidden className="grid place-items-center text-xs text-muted-foreground">
            {open ? "✓" : `${entry.length}/${PIN.length}`}
          </span>
        </div>
        <p className="text-center text-xs text-muted-foreground">Tip: with a key focused, type digits on your keyboard. The keypad can’t see those coming.</p>
      </div>
    </div>
  );
}
