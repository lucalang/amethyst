import type { CSSProperties } from "react";
import { powerOf } from "./feel-2048";
import "./cosmetics-2048.css";

/** Text size for the plain fonts; the standard look sizes its own digits by `data-digits`. */
const fontScale = (digits: number) => (digits <= 2 ? 0.46 : digits === 3 ? 0.38 : digits === 4 ? 0.3 : 0.24);

/** What a `.g2048-tile` needs to know about its value. Steps: 1 for a 2 up to 11 for 2048 and 16 for 65536 and beyond. */
export function tileProps(value: number) {
  const digits = String(value).length;
  const step = Math.min(16, Math.log2(value));
  return {
    "data-step": step,
    "data-digits": digits,
    style: { "--fs": fontScale(digits), "--p": powerOf(value).toFixed(2), "--sx": (step - 1) % 4, "--sy": Math.floor((step - 1) / 4) } as CSSProperties,
  };
}

/** The part of a tile that carries its look; the game and the shop preview both draw it. */
export function TileFace({ value }: { value: number }) {
  return (
    <span className="g2048-face">
      <b className="g2048-num">{value}</b>
    </span>
  );
}
