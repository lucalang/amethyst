"use client";

import { useId, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import type { FrameLookId } from "@/lib/frames";
import { isPaintedFrame, paintedFit, paintedFrame, paintedSrc, type PaintedFit, type PaintedFrameId } from "@/lib/painted-frames";
import { cn } from "@/lib/utils";

/**
 * Artwork with an optional decorative frame drawn around its edges (some pieces reach over the art).
 * The decoration ignores pointer events, so it can't block clicks or controls.
 * Styles: `.art-frame` in globals.css. Width must come from the layout (it is a size container).
 * `fit`: "cover" keeps real covers full size; "tile" keeps a small preview's ornaments inside its box.
 * `eager` loads a painted frame's picture at once, for covers that are about to move into view.
 */
export function ArtworkFrame({
  frame,
  className,
  style,
  fit: room = "tile",
  eager = false,
  children,
}: {
  frame: FrameLookId;
  className?: string;
  style?: CSSProperties;
  fit?: PaintedFit;
  eager?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Painted frames lean toward a hovering mouse (see .art-frame[data-painted]).
  const painted = isPaintedFrame(frame) ? frame : null;
  const lean = (event: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || event.pointerType !== "mouse") return;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--px", (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(3));
    el.style.setProperty("--py", (((event.clientY - box.top) / box.height) * 2 - 1).toFixed(3));
  };
  const rest = () => {
    ref.current?.style.removeProperty("--px");
    ref.current?.style.removeProperty("--py");
  };
  const fit = painted ? paintedFit(painted, room) : null;
  return (
    <div
      ref={ref}
      data-frame={frame}
      data-painted={painted ? true : undefined}
      className={cn("art-frame", className)}
      style={fit ? ({ ...style, "--fit": fit.scale.toFixed(3), "--fit-y": `${fit.origin.toFixed(1)}%`, "--drop": `${(fit.drop * 100).toFixed(1)}%` } as CSSProperties) : style}
      onPointerMove={painted ? lean : undefined}
      onPointerLeave={painted ? rest : undefined}
    >
      {children}
      {painted ? <PaintedDecoration frame={painted} eager={eager} /> : frame === "none" ? null : <FrameDecoration frame={frame as DrawnFrameId} />}
    </div>
  );
}

/** The rendered picture for the cover's shape; the other shape stays hidden by CSS and is never downloaded. */
function PaintedDecoration({ frame, eager }: { frame: PaintedFrameId; eager: boolean }) {
  const { glow } = paintedFrame(frame);
  const loading = eager ? "eager" : "lazy";
  return (
    <span aria-hidden className="art-frame-deco art-frame-paint">
      {[false, true].map((square) => (
        <picture key={String(square)} data-square={square || undefined}>
          <img src={paintedSrc(frame, square, "-s")} srcSet={`${paintedSrc(frame, square, "-s")} 480w, ${paintedSrc(frame, square)} 1200w`} sizes="auto, 300px" loading={loading} decoding="async" draggable={false} alt="" />
          {/* eslint-disable-next-line @next/next/no-img-element -- a small static picture */}
          {glow ? <img src={paintedSrc(frame, square, "-g")} loading="lazy" decoding="async" draggable={false} alt="" className="art-frame-light" /> : null}
        </picture>
      ))}
    </span>
  );
}

/** Frames drawn in CSS and SVG. */
type DrawnFrameId = Exclude<FrameLookId, "none" | PaintedFrameId>;

function FrameDecoration({ frame }: { frame: DrawnFrameId }) {
  const id = useId();
  const traced = frame === "aurora" || frame === "celestial-prism";
  return (
    <span aria-hidden className="art-frame-deco">
      {frame === "holo" || traced ? (
        <span className="art-frame-glow">
          <span className="art-frame-ring" />
        </span>
      ) : null}
      <span className="art-frame-ring" />
      {traced ? <span className="art-frame-ring art-frame-trace" /> : null}
      {frame === "celestial-prism" ? <CelestialPrismOrnaments /> : null}
      {frame === "seraph-wings" ? <SeraphOrnaments id={id} /> : null}
    </span>
  );
}

const CORNERS = ["tl", "tr", "bl", "br"] as const;

function CelestialPrismOrnaments() {
  return (
    <>
      {CORNERS.map((position) => (
        <svg key={position} className="art-frame-corner" data-corner={position} viewBox="0 0 40 40" fill="none" focusable="false">
          <circle cx="8" cy="8" r="5.5" stroke="#a5f3fc" strokeOpacity="0.7" strokeWidth="0.9" />
          <path d="M8 0.5 L9.4 6.6 L15.5 8 L9.4 9.4 L8 15.5 L6.6 9.4 L0.5 8 L6.6 6.6 Z" fill="#e0f2fe" />
          <path d="M8 8 L26 3 M8 8 L3 26" stroke="#c4b5fd" strokeOpacity="0.6" strokeWidth="0.8" />
        </svg>
      ))}
    </>
  );
}

/** Feathers as [angle°, length] fanning from the wing root; the same tiers as the 3D build. */
const SERAPH_TIERS: { width: number; fill: string; feathers: [number, number][] }[] = [
  { width: 8.4, fill: "#efe4d0", feathers: [[6, 29], [16, 38], [26, 46], [36, 49], [46, 48], [56, 43], [66, 36], [76, 28]] },
  { width: 9, fill: "#f7f0e2", feathers: [[12, 24], [26, 30], [40, 32], [54, 30], [68, 23]] },
  { width: 9, fill: "#fffaf0", feathers: [[18, 13], [38, 16], [58, 13]] },
];
const featherPath = (l: number, w: number) =>
  `M0 0C${0.15 * l} ${-0.55 * w} ${0.62 * l} ${-0.62 * w} ${l} ${-0.1 * w}C${0.86 * l} ${0.2 * w} ${0.56 * l} ${0.48 * w} ${0.26 * l} ${0.4 * w}Q${0.05 * l} ${0.26 * w} 0 0Z`;

function SeraphOrnaments({ id }: { id: string }) {
  const gold = `${id}-seraph-gold`;
  return (
    <>
      <svg className="art-frame-defs" width="0" height="0" focusable="false">
        <defs>
          <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff4d6" />
            <stop offset="0.5" stopColor="#e3bd72" />
            <stop offset="1" stopColor="#8a6424" />
          </linearGradient>
        </defs>
      </svg>
      {(["l", "r"] as const).map((side) => (
        <svg key={side} className="art-frame-wing" data-side={side} viewBox="0 0 56 56" focusable="false">
          {SERAPH_TIERS.map((tier, t) =>
            tier.feathers.map(([angle, length]) => (
              <path
                key={`${t}-${angle}`}
                d={featherPath(length, tier.width)}
                transform={`translate(5 51) rotate(${-angle})`}
                fill={tier.fill}
                stroke="#b08a45"
                strokeOpacity="0.55"
                strokeWidth="0.5"
              />
            )),
          )}
          <circle cx="5" cy="50" r="2.6" fill="#fffaf0" stroke={`url(#${gold})`} strokeWidth="1.3" />
        </svg>
      ))}
      <svg className="art-frame-crest" viewBox="0 0 44 26" fill="none" focusable="false">
        <path d="M22 26V20.5" stroke={`url(#${gold})`} strokeWidth="1.2" strokeLinecap="round" />
        <ellipse cx="22" cy="14" rx="18" ry="6.5" stroke={`url(#${gold})`} strokeWidth="2" />
        <path d="M22 6.5 L23.9 12.1 L29.5 14 L23.9 15.9 L22 21.5 L20.1 15.9 L14.5 14 L20.1 12.1Z" fill="#fff1cc" stroke="#e3bd72" strokeWidth="0.5" />
      </svg>
      <span className="art-frame-pearl" data-corner="bl" />
      <span className="art-frame-pearl" data-corner="br" />
    </>
  );
}
