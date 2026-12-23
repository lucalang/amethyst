"use client";

import { useState, type ReactNode } from "react";

/** Bump the folder when the pictures are retaken (`scripts/cosmetic-thumbs.mjs`): the files are cached for good. */
const FOLDER = "/cosmetics/v2";

/** A game cosmetic as it looks in the game. Shows `fallback` for one that has no picture yet. */
export function GameThumb({ id, eager, className, fallback }: { id: string; eager: boolean; className: string; fallback: ReactNode }) {
  const [missing, setMissing] = useState(false);
  if (missing) return fallback;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small, already sized and cached for good
    <img src={`${FOLDER}/${id}.webp`} alt="" width={224} height={224} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} className={className} onError={() => setMissing(true)} />
  );
}
