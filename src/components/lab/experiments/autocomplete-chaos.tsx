"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Sparkles, Undo2, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LabProps } from ".";

const MESSAGES = [
  { to: "Sam", text: "Can you feed the cat at noon" },
  { to: "Priya", text: "Running late, save me a seat" },
  { to: "Grandma", text: "Thanks for the lovely socks" },
];

/** Words Sparky can't resist "improving", from mildly to wildly helpful. */
const TRAPS: Record<string, string[]> = {
  can: ["canoe", "cannonball"],
  feed: ["feud with", "freestyle rap for"],
  cat: ["catapult", "cathedral"],
  noon: ["moon", "monsoon season"],
  running: ["ruminating", "rummaging"],
  late: ["latte", "chocolate"],
  save: ["shave", "salsa-dance"],
  me: ["meme", "medieval"],
  seat: ["sea turtle", "seatbelt"],
  thanks: ["thankfully", "Thanksgiving"],
  lovely: ["lobster-y", "lovingly haunted"],
  socks: ["sockets", "sentient socks"],
};
const FILLERS = ["llama", "synergy", "pudding", "kazoo", "croissant", "spreadsheet", "wizard", "thunder", "banana", "glitter"];
const QUIPS = [
  "Sparky: Fixed that for you! You’re welcome.",
  "Sparky: I knew what you meant. Better than you did.",
  "Sparky: Upgraded! No need to thank me. (Please thank me.)",
  "Sparky: I’ve been reading a thesaurus. It shows.",
  "Sparky: Trust the process.",
];

type Pending = { prefix: string; original: string; replaced: string; suffix: string };

const fold = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();
const words = (text: string) => fold(text).split(" ").filter(Boolean);
const matchCase = (original: string, word: string) => (/^[A-Z]/.test(original) ? word[0].toUpperCase() + word.slice(1) : word);

/** Splits a token into leading punctuation, word and trailing punctuation. */
function parts(token: string) {
  const match = token.match(/^([^A-Za-z']*)([A-Za-z']+)([^A-Za-z']*)$/);
  return match ? { lead: match[1], word: match[2], tail: match[3] } : null;
}

export function AutocompleteChaos({ assist, celebrate }: LabProps) {
  const [level, setLevel] = useState(0);
  const [value, setValue] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [learned, setLearned] = useState<string[]>([]);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [line, setLine] = useState("Sparky: Hi! I’m your autocomplete. Just start typing and I’ll take it from there.");
  const [sent, setSent] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const message = MESSAGES[level];
  const delivered = sent.length > level;
  const finished = sent.length === MESSAGES.length;

  useEffect(() => {
    if (finished) celebrate();
  }, [finished, celebrate]);

  /** Sparky's "help": rewrites the last word of `text` (ending at `suffix`) if it knows a better one. */
  function meddle(text: string, suffix: string) {
    const body = suffix ? text.slice(0, -suffix.length) : text;
    const token = body.match(/(\S+)$/)?.[1];
    const split = token ? parts(token) : null;
    if (!token || !split) return null;
    const key = split.word.toLowerCase();
    const options = TRAPS[key];
    if (!options || learned.includes(key)) return null;
    const count = hits[key] ?? 0;
    const replaced = split.lead + matchCase(split.word, options[Math.min(count, options.length - 1)]) + split.tail;
    setHits({ ...hits, [key]: count + 1 });
    setPending({ prefix: body.slice(0, -token.length), original: token, replaced, suffix });
    setLine(QUIPS[Object.values(hits).reduce((sum, n) => sum + n, 0) % QUIPS.length]);
    return body.slice(0, -token.length) + replaced + suffix;
  }

  function undo() {
    if (!pending) return;
    const key = parts(pending.original)?.word.toLowerCase();
    setValue(pending.prefix + pending.original + pending.suffix);
    setPending(null);
    if (key && !learned.includes(key)) setLearned([...learned, key]);
    setLine(`Sparky: Fine, “${pending.original}” it is. I’ve learned that word and won’t touch it again. Probably.`);
    input.current?.focus();
  }

  function onChange(next: string) {
    if (delivered) return;
    // Backspacing straight after a correction restores what you typed, like a phone keyboard.
    if (pending && next === value.slice(0, -1)) {
      undo();
      return;
    }
    setPending(null);
    if (!assist && next.length === value.length + 1 && next.startsWith(value) && next.endsWith(" ")) {
      const changed = meddle(next, " ");
      if (changed !== null) {
        setValue(changed);
        return;
      }
    }
    setValue(next);
  }

  function send() {
    if (delivered) return;
    const typed = words(value);
    const wanted = words(message.text);
    const same = typed.length === wanted.length && typed.every((word, i) => word.replace(/[^a-z']/g, "") === wanted[i].replace(/[^a-z']/g, ""));
    if (same && !assist && !pending) {
      // One last polish before sending. Sparky can't help itself.
      const changed = meddle(value.trimEnd(), "");
      if (changed !== null) {
        setValue(changed);
        setLine("Sparky: Ooh, one last touch before it goes out! Perfect.");
        return;
      }
    }
    if (!same) {
      const at = wanted.findIndex((word, i) => typed[i]?.replace(/[^a-z']/g, "") !== word.replace(/[^a-z']/g, ""));
      setLine(
        at === -1
          ? "Sparky: That’s more words than you meant. I may have been generous."
          : typed[at]
            ? `Not quite: word ${at + 1} should be “${wanted[at]}”, not “${typed[at]}”.`
            : `Not quite: it still needs “${wanted.slice(at).join(" ")}”.`,
      );
      return;
    }
    setPending(null);
    setSent([...sent, value.trim()]);
    setLine(level === MESSAGES.length - 1 ? "Sparky: Three messages, zero improvements. I’m going to go lie down." : "Delivered exactly as intended. Sparky is sulking.");
  }

  function next() {
    setLevel(level + 1);
    setValue("");
    setPending(null);
    setLine("Sparky: New message! I’ve been practising.");
    setTimeout(() => input.current?.focus(), 0);
  }

  // The strip offers the right word, but Sparky keeps moving it around.
  const typedWords = value.split(" ");
  const partial = value.endsWith(" ") ? "" : (typedWords.at(-1) ?? "");
  const target = message.text.split(" ")[typedWords.length - 1] ?? "";
  const correct = target && target.toLowerCase().startsWith(partial.toLowerCase()) ? target : null;
  const seed = [...partial].reduce((sum, char) => sum + char.charCodeAt(0), value.length);
  const funny = [FILLERS[seed % FILLERS.length], FILLERS[(seed * 7 + 3) % FILLERS.length]];
  const strip = assist ? (correct ? [correct] : []) : correct ? [funny[0], funny[1], correct].sort((x, y) => ((x.length * 31 + seed) % 7) - ((y.length * 31 + seed) % 7)) : funny;

  function pick(word: string) {
    if (delivered) return;
    const base = value.endsWith(" ") || !value ? value : value.slice(0, value.length - partial.length);
    setPending(null);
    setValue(`${base}${word} `);
    if (word !== correct) setLine(`Sparky: “${word}”! Bold choice. I respect it.`);
    input.current?.focus();
  }

  return (
    <div className="mx-auto grid max-w-3xl items-start gap-6 md:grid-cols-[1fr_15rem]">
      <div className="lab-box overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-(--lab-line) px-4 py-2.5 text-sm">
          <span>
            To: <strong>{message.to}</strong> <span className="text-xs text-muted-foreground">(fictional)</span>
          </span>
          <span className="lab-mono text-xs text-muted-foreground">
            Message {level + 1} / {MESSAGES.length}
          </span>
        </div>
        <ol aria-label="Sent messages" className="min-h-28 space-y-2 bg-(--lab-sunken) p-4">
          {sent.map((text, i) => (
            <li key={i} className="lab-pop ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-(--lab-accent) px-3 py-1.5 text-sm text-(--lab-accent-ink)">
              {text}
            </li>
          ))}
          {!sent.length ? <li className="text-center text-xs text-muted-foreground">No messages yet. Sparky is ready to assist.</li> : null}
        </ol>
        <div className="space-y-2 border-t border-(--lab-line) p-3">
          {strip.length ? (
            <div role="group" aria-label="Suggestions" className="flex gap-1.5 overflow-x-auto">
              {strip.map((word) => (
                <button key={word} type="button" onClick={() => pick(word)} disabled={delivered} className={cn("lab-btn h-8 rounded-full px-3 text-xs", assist && "lab-btn-primary")}>
                  {word}
                </button>
              ))}
            </div>
          ) : null}
          {pending ? (
            <button type="button" onClick={undo} className="lab-btn lab-btn-wrap w-full justify-start text-left text-xs">
              <Undo2 aria-hidden className="size-3.5 shrink-0" />
              Changed “{pending.original}” to “{pending.replaced}”. Undo (or press Backspace)
            </button>
          ) : null}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
            className="flex gap-2"
          >
            <label htmlFor="chaos-input" className="sr-only">
              Message to {message.to}
            </label>
            <input
              id="chaos-input"
              ref={input}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              readOnly={delivered}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="send"
              maxLength={120}
              placeholder={delivered ? "Delivered!" : "Type the message…"}
              className="lab-input"
            />
            <button type="submit" disabled={delivered || !value.trim()} aria-label="Send" className="lab-btn lab-btn-primary lab-btn-icon shrink-0">
              <Send aria-hidden className="size-4" />
            </button>
          </form>
        </div>
      </div>

      <div className="space-y-3">
        <div className="rounded-lg border border-(--lab-accent-text)/30 bg-(--lab-accent-soft) p-3">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">What you meant</p>
          <p className="mt-1 font-semibold">“{message.text}”</p>
        </div>
        <p aria-live="polite" className="flex min-h-12 items-start gap-2 text-sm">
          <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-(--lab-accent-text)" />
          {assist && !delivered ? "Easy mode: Sparky is on a break. Type normally, or use the suggestion button." : line}
        </p>
        {learned.length ? (
          <p className="text-xs text-muted-foreground">
            Words Sparky has learned to leave alone: <span className="lab-mono">{learned.join(", ")}</span>
          </p>
        ) : null}
        {assist && !delivered ? (
          <button type="button" onClick={() => setValue(message.text)} className="lab-btn">
            <Wand2 aria-hidden className="size-4" />
            Type it for me
          </button>
        ) : null}
        {delivered && !finished ? (
          <button type="button" onClick={next} className="lab-btn lab-btn-primary">
            Next message
          </button>
        ) : null}
        {finished ? <p className="font-semibold text-(--lab-good)">All three delivered intact. Nobody received a sea turtle.</p> : null}
      </div>
    </div>
  );
}
