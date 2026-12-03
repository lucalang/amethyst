"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, FileCheck2, Gavel, Stamp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LabProps } from ".";

type Op = "+" | "−" | "×" | "÷";
const OPS: Op[] = ["÷", "×", "−", "+"];
const KEYS: (string | Op)[] = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "C", "0", "=", "+"];
const DEPARTMENT: Record<Op, string> = {
  "+": "the Department of Addition",
  "−": "the Bureau of Taking Away",
  "×": "the Ministry of Multiplication",
  "÷": "the Division Division",
};
const STEPS = ["Statement of purpose", "Operand authenticity", "Departmental stamp", "Committee vote", "Your initials"];
const PURPOSES = [
  { label: "Personal curiosity", reply: "Curiosity noted. Curiosity is permitted on weekdays." },
  { label: "Settling a bet", reply: "Gambling-adjacent. Escalated to a slightly sterner clerk." },
  { label: "Homework (someone else’s)", reply: "We did not read that. Proceeding." },
  { label: "I just like numbers", reply: "Same, honestly. Off the record." },
];
const STAMP_WORDS = ["Stamp", "Firmer", "FIRMER", "Approved"];
const FORWARD_MS = 800;

function compute(a: number, op: Op, b: number) {
  if (op === "+") return String(a + b);
  if (op === "−") return String(a - b);
  if (op === "×") return String(a * b);
  if (b === 0) return null;
  return String(Number((a / b).toFixed(6)));
}

export function OverqualifiedCalculator({ assist, celebrate }: LabProps) {
  const [a, setA] = useState("");
  const [op, setOp] = useState<Op | null>(null);
  const [b, setB] = useState("");
  const [filed, setFiled] = useState(false);
  const [step, setStep] = useState(0);
  const [forwarding, setForwarding] = useState(false);
  const [purpose, setPurpose] = useState<number | null>(null);
  const [sure, setSure] = useState([false, false]);
  const [stamps, setStamps] = useState(0);
  const [biscuit, setBiscuit] = useState(false);
  const [battery, setBattery] = useState(false);
  const [initials, setInitials] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const done = filed && step >= STEPS.length;

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (done) celebrate();
  }, [done, celebrate]);

  if (assist) return <PlainCalculator />;

  function key(value: string) {
    if (filed) return;
    if (value === "C") {
      setA("");
      setOp(null);
      setB("");
    } else if (value === "=") {
      if (a && op && b) setFiled(true);
    } else if (OPS.includes(value as Op)) {
      if (a && !b) setOp(value as Op);
    } else if (op) {
      setB((current) => (current === "0" ? value : (current + value).slice(0, 6)));
    } else {
      setA((current) => (current === "0" ? value : (current + value).slice(0, 6)));
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    const map: Record<string, string> = { "+": "+", "-": "−", "*": "×", x: "×", "/": "÷", Enter: "=", "=": "=", Escape: "C", Backspace: "C" };
    const value = /^\d$/.test(event.key) ? event.key : map[event.key];
    if (!value || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    key(value);
  }

  function approve() {
    setForwarding(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setForwarding(false);
      setStep((value) => value + 1);
    }, FORWARD_MS);
  }

  const display = `${a || "0"}${op ? ` ${op} ` : ""}${b}`;
  const result = op && a && b ? compute(Number(a), op, Number(b)) : null;
  const member = (name: string, vote: string, ok: boolean) => (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-(--lab-line) px-3 py-2 text-sm">
      <span>{name}</span>
      <span className={cn("font-semibold", ok ? "text-(--lab-good)" : "text-(--lab-bad)")}>{vote}</span>
    </li>
  );

  return (
    <div className="grid items-start gap-6 md:grid-cols-[16rem_1fr]">
      <div onKeyDown={onKeyDown} className="lab-box mx-auto w-full max-w-[16rem] space-y-3 p-3">
        <output aria-label="Calculator display" className="lab-mono block truncate rounded-lg bg-(--lab-sunken) px-3 py-3 text-right text-2xl tabular-nums">
          {display}
        </output>
        <div role="group" aria-label="Calculator keys" className="grid grid-cols-4 gap-1.5">
          {KEYS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => key(value)}
              disabled={filed || (value === "=" && !(a && op && b))}
              aria-label={value === "C" ? "Clear" : value === "=" ? "Equals: submit for approval" : undefined}
              className={cn("lab-btn h-12 text-lg", value === "=" && "lab-btn-primary", OPS.includes(value as Op) && "text-(--lab-accent-text)")}
            >
              {value}
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-muted-foreground">One operation per request, please. Keyboard works too.</p>
      </div>

      <div className="min-w-0 space-y-4">
        {!filed ? (
          <div className="lab-arena grid min-h-56 place-items-center p-6 text-center">
            <div className="max-w-sm space-y-2">
              <Gavel aria-hidden className="mx-auto size-8 text-(--lab-muted)" />
              <p className="font-semibold">Calculation Request Form 2+2-B</p>
              <p className="text-sm text-muted-foreground">Type a simple sum and press = . Your request will be reviewed by the appropriate authorities in a timely-ish manner.</p>
            </div>
          </div>
        ) : (
          <>
            <ol aria-label="Approval progress" className="flex flex-wrap gap-1.5">
              {STEPS.map((name, i) => (
                <li
                  key={name}
                  aria-current={i === step ? "step" : undefined}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs",
                    i < step ? "border-(--lab-good)/40 bg-(--lab-good)/8 text-(--lab-good)" : i === step ? "border-(--lab-accent-text) bg-(--lab-accent-soft)" : "border-(--lab-line) text-muted-foreground",
                  )}
                >
                  {i < step ? <Check aria-hidden className="size-3" /> : null}
                  {name}
                  <span className="sr-only">{i < step ? " (approved)" : i === step ? " (in review)" : " (pending)"}</span>
                </li>
              ))}
            </ol>

            <p aria-live="polite" className="sr-only">
              {forwarding ? "Approved. Forwarding to the next desk." : done ? `Certificate issued: ${display} equals ${result ?? "undefined"}.` : `Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}.`}
            </p>
            <section className="lab-box space-y-3 p-4">
              {forwarding ? (
                <p className="lab-muted flex items-center gap-2 text-sm">
                  <Stamp aria-hidden className="size-4" />
                  Approved. Forwarding to the next desk…
                </p>
              ) : step === 0 ? (
                <fieldset className="space-y-2">
                  <legend className="font-semibold">Step 1 · Statement of purpose</legend>
                  <p className="text-sm text-muted-foreground">Why do you require the answer to {display}?</p>
                  {PURPOSES.map((item, i) => (
                    <label key={item.label} className="flex items-center gap-2 text-sm">
                      <input type="radio" name="calc-purpose" checked={purpose === i} onChange={() => setPurpose(i)} className="size-4 accent-(--lab-accent)" />
                      {item.label}
                    </label>
                  ))}
                  <p className="min-h-5 text-sm italic">{purpose !== null ? PURPOSES[purpose].reply : ""}</p>
                  <button type="button" onClick={approve} disabled={purpose === null} className="lab-btn lab-btn-primary">
                    Submit statement
                  </button>
                </fieldset>
              ) : step === 1 ? (
                <fieldset className="space-y-2">
                  <legend className="font-semibold">Step 2 · Operand authenticity check</legend>
                  {[
                    `I confirm that ${a} is the ${a} I meant, and not a ${Number(a) + 1} in a clever disguise.`,
                    `I confirm that ${b} is a real number and has consented to this ${op === "÷" ? "division" : "calculation"}.`,
                  ].map((text, i) => (
                    <label key={i} className="flex items-start gap-2 text-sm">
                      <input type="checkbox" checked={sure[i]} onChange={() => setSure(sure.map((v, j) => (j === i ? !v : v)))} className="mt-0.5 size-4 shrink-0 accent-(--lab-accent)" />
                      {text}
                    </label>
                  ))}
                  <button type="button" onClick={approve} disabled={!sure.every(Boolean)} className="lab-btn lab-btn-primary">
                    Certify operands
                  </button>
                </fieldset>
              ) : step === 2 ? (
                <div className="space-y-3">
                  <h2 className="font-semibold">Step 3 · Stamp from {op ? DEPARTMENT[op] : "the department"}</h2>
                  <p className="text-sm text-muted-foreground">The clerk requires a stamp. A proper one. Three presses, increasingly committed.</p>
                  <div aria-hidden className="flex min-h-12 flex-wrap gap-2">
                    {Array.from({ length: stamps }, (_, i) => (
                      <span key={i} className="lab-stamp inline-block rounded border-2 border-(--lab-bad) px-2 py-0.5 text-xs font-bold tracking-widest text-(--lab-bad) uppercase" style={{ rotate: `${(i * 13) % 17 - 8}deg` }}>
                        {i === 2 ? "Approved" : "Received"}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStamps(stamps + 1);
                      if (stamps + 1 >= 3) approve();
                    }}
                    disabled={stamps >= 3}
                    className={cn("lab-btn lab-btn-primary", stamps === 2 && "lab-btn-lg")}
                  >
                    <Stamp aria-hidden className="size-4" />
                    {STAMP_WORDS[stamps]}
                  </button>
                </div>
              ) : step === 3 ? (
                <div className="space-y-3">
                  <h2 className="font-semibold">Step 4 · The Committee of Three</h2>
                  <p className="text-sm text-muted-foreground">Arithmetic requires a unanimous vote.</p>
                  <ul className="space-y-1.5">
                    {member("Ms. Abacus", "Aye", true)}
                    {member("Professor Slide Rule", biscuit ? "Aye (mouth full)" : "Nay (feeling peckish)", biscuit)}
                    {member("Mr. Calculator Watch", battery ? "Aye" : "Abstains (low battery)", battery)}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setBiscuit(true)} disabled={biscuit} className="lab-btn">
                      Offer the professor a biscuit
                    </button>
                    <button type="button" onClick={() => setBattery(true)} disabled={battery} className="lab-btn">
                      Replace the watch battery
                    </button>
                  </div>
                  <button type="button" onClick={approve} disabled={!biscuit || !battery} className="lab-btn lab-btn-primary">
                    Call the vote
                  </button>
                </div>
              ) : step === 4 ? (
                <form
                  className="space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (/^[a-z]{1,4}$/i.test(initials.trim())) approve();
                  }}
                >
                  <h2 className="font-semibold">Step 5 · Initial here, here and, briefly, here</h2>
                  <label htmlFor="calc-initials" className="block text-sm text-muted-foreground">
                    Your initials (1–4 letters, any letters, nobody checks)
                  </label>
                  <input
                    id="calc-initials"
                    value={initials}
                    onChange={(event) => setInitials(event.target.value.slice(0, 4))}
                    autoComplete="off"
                    className="lab-input lab-mono max-w-40 uppercase"
                  />
                  <button type="submit" disabled={!/^[a-z]{1,4}$/i.test(initials.trim())} className="lab-btn lab-btn-primary">
                    Initial the request
                  </button>
                </form>
              ) : (
                <div className="space-y-2 text-center">
                  <FileCheck2 aria-hidden className="mx-auto size-8 text-(--lab-good)" />
                  <p className="text-xs tracking-widest text-muted-foreground uppercase">Certificate of Arithmetic</p>
                  <p className="lab-mono text-3xl font-bold tabular-nums">
                    {display} = {result ?? "undefined"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {result === null
                      ? "The Division Division declined on philosophical grounds. Their decision is final and slightly smug."
                      : `Reviewed by 5 desks, 3 committee members and ${DEPARTMENT[op!]}. Signed ${initials.toUpperCase()}.`}
                  </p>
                  <p className="text-xs text-muted-foreground">Certificate valid until someone checks it on a normal calculator.</p>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

/** Easy mode: a calculator that simply calculates. */
function PlainCalculator() {
  const [a, setA] = useState("12");
  const [op, setOp] = useState<Op>("+");
  const [b, setB] = useState("30");
  const valid = a.trim() !== "" && b.trim() !== "" && Number.isFinite(Number(a)) && Number.isFinite(Number(b));
  const result = valid ? compute(Number(a), op, Number(b)) : null;

  return (
    <form onSubmit={(event) => event.preventDefault()} className="mx-auto max-w-md space-y-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <label className="space-y-1 text-sm font-medium">
          First number
          <input type="number" inputMode="decimal" value={a} onChange={(event) => setA(event.target.value)} className="lab-input" />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Operation
          <select value={op} onChange={(event) => setOp(event.target.value as Op)} className="lab-input">
            <option value="+">+ plus</option>
            <option value="−">− minus</option>
            <option value="×">× times</option>
            <option value="÷">÷ divided by</option>
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Second number
          <input type="number" inputMode="decimal" value={b} onChange={(event) => setB(event.target.value)} className="lab-input" />
        </label>
      </div>
      <p className="lab-box p-3 text-center text-lg">
        Result:{" "}
        <output aria-live="polite" className="lab-mono font-semibold tabular-nums">
          {!valid ? "enter two numbers" : (result ?? "undefined (division by zero)")}
        </output>
      </p>
      <p className="text-xs text-muted-foreground">Easy mode skips every committee. Nothing is saved.</p>
    </form>
  );
}
