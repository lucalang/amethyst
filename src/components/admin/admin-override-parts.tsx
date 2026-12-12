"use client";

/** The controls of the override panels: the fixed result of each gambling game, and the gift note. */

import { EyeOff, Gift } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NOTE_MAX, OVERRIDE_DIFFICULTIES, PLINKO_SPOTS, canGift, difficultyLabel, type DifficultyGame, type PlinkoSpot } from "@/lib/overrides";

export type GiftNote = { gift: boolean; note: string };
export const NO_GIFT: GiftNote = { gift: false, note: "" };
/** The note as the API takes it, left out when the player would never see it. */
export const giftJson = (value: GiftNote, mode: string) => {
  const gift = value.gift && canGift(mode);
  return { gift, note: gift ? value.note.trim() || undefined : undefined };
};

export function GiftPicker({ mode, sender, value, onChange }: { mode: string; sender: string; value: GiftNote; onChange: (next: GiftNote) => void }) {
  if (!canGift(mode)) return null;
  return (
    <div className="dash-step">
      <span className="dash-label">How they get it</span>
      <div className="dash-chips" role="group" aria-label="Secret or sent to their Inbox">
        <button type="button" className="dash-chip" aria-pressed={!value.gift} onClick={() => onChange({ ...value, gift: false })}>
          <EyeOff aria-hidden className="size-3.5" /> Secret
        </button>
        <button type="button" className="dash-chip" aria-pressed={value.gift} onClick={() => onChange({ ...value, gift: true })}>
          <Gift aria-hidden className="size-3.5" /> Send to their Inbox
        </button>
      </div>
      {value.gift ? (
        <>
          <Input value={value.note} maxLength={NOTE_MAX} onChange={(event) => onChange({ ...value, note: event.target.value })} placeholder="Add a message (optional)" aria-label="Message to the player" />
          <p className="dash-hint">
            It waits in their Inbox as a gift from {sender}
            {value.note.trim() ? " with your message" : ""} and only starts working once they claim it. It never expires.
          </p>
        </>
      ) : (
        <p className="dash-hint">Works on their next try. They’re never told.</p>
      )}
    </div>
  );
}

export function PlinkoPicker({ spot, onChange }: { spot: PlinkoSpot; onChange: (spot: PlinkoSpot) => void }) {
  return (
    <div className="dash-step">
      <span className="dash-label">Where the ball lands</span>
      <div className="dash-chips" role="group" aria-label="Where the ball lands">
        {PLINKO_SPOTS.map((option) => (
          <button key={option.mode} type="button" className="dash-chip" aria-pressed={option.mode === spot} onClick={() => onChange(option.mode)}>
            {option.label}
          </button>
        ))}
      </div>
      <p className="dash-hint" aria-live="polite">
        {PLINKO_SPOTS.find((option) => option.mode === spot)?.hint}
      </p>
    </div>
  );
}

/** Which Plinko risk or Towers difficulty the override waits for; null takes the next run on any. */
export function DifficultyPicker({ game, value, onChange }: { game: DifficultyGame; value: string | null; onChange: (value: string | null) => void }) {
  return (
    <div className="dash-step">
      <span className="dash-label">{game === "plinko" ? "Risk" : "Difficulty"}</span>
      <div className="dash-chips" role="group" aria-label={game === "plinko" ? "Risk" : "Difficulty"}>
        <button type="button" className="dash-chip" aria-pressed={value === null} onClick={() => onChange(null)}>
          Any
        </button>
        {OVERRIDE_DIFFICULTIES[game].map((option) => (
          <button key={option.id} type="button" className="dash-chip" aria-pressed={value === option.id} onClick={() => onChange(option.id)}>
            {option.label}
          </button>
        ))}
      </div>
      <p className="dash-hint" aria-live="polite">
        {value ? `Waits until they play on ${difficultyLabel(game, value)}; other ${game === "plinko" ? "drops" : "climbs"} play normally.` : `Takes their next ${game === "plinko" ? "drop" : "climb"}, whatever they choose.`}
      </p>
    </div>
  );
}

/** A multiplier typed as text, so half-finished input is fine; `valid` says whether it can be queued. */
export function MultiplierField({ label, value, valid, min, onChange }: { label: string; value: string; valid: boolean; min: number; onChange: (next: string) => void }) {
  return (
    <label className="dash-step">
      <span className="dash-label">{label}</span>
      <span className="dash-mult">
        <span aria-hidden>×</span>
        <Input inputMode="decimal" value={value} aria-invalid={!valid} onChange={(event) => onChange(event.target.value.replace(",", "."))} />
      </span>
      {valid ? null : <span className="text-sm text-destructive">Enter a number from {min} to 1,000.</span>}
    </label>
  );
}

export function SafePicker({ game, max, safe, then, onChange }: { game: "mines" | "towers"; max: number; safe: number; then: "normal" | "lose"; onChange: (safe: number, then: "normal" | "lose") => void }) {
  const [spots, trap] = game === "mines" ? ["tiles", "mine"] : ["floors", "trap"];
  return (
    <>
      <label className="dash-step">
        <span className="dash-label">
          Safe {spots} · <span className="tabular-nums">{safe >= max ? "all" : safe}</span>
        </span>
        <input type="range" className="dash-range" min={0} max={max} value={safe} onChange={(event) => onChange(Number(event.target.value), then)} />
      </label>
      {safe >= max ? null : (
        <div className="dash-step">
          <span className="dash-label">Then</span>
          <div className="dash-chips" role="group" aria-label="What happens after that">
            <button type="button" className="dash-chip" aria-pressed={then === "lose"} onClick={() => onChange(safe, "lose")}>
              The next pick is a {trap}
            </button>
            <button type="button" className="dash-chip" aria-pressed={then === "normal"} onClick={() => onChange(safe, "normal")}>
              Normal luck
            </button>
          </div>
        </div>
      )}
    </>
  );
}
