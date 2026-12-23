"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { useMotionLevel } from "@/components/showcase/motion";
import { follow, spring } from "@/components/showcase/three-kit-spring";
import { lootCaseInfo } from "@/lib/lootboxes";
import { CaseArt } from "./parts";

/**
 * "ready" waits for the player to hold the case, "strain" rattles against the clasp until the server answered,
 * "open" lifts the lid once, "rest" keeps the open case glowing at the bottom, below the cards.
 */
export type StageMode = "ready" | "strain" | "open" | "rest";

/** The last frame that still strains against the clasp; every later one belongs to the opening lid. */
const STRAIN = 7;
const HOLD_MS = 600;
const TAP_MS = 360;
const OPEN_MS = 780;
/** Where the light leaves the case, as fractions of its picture. */
const MOUTH = { x: 0.52, y: 0.57 };

/** Shiny spots on the closed case, as fractions of its picture. */
const GLINTS = [
  [0.52, 0.65],
  [0.43, 0.32],
  [0.82, 0.56],
  [0.55, 0.34],
  [0.22, 0.57],
];

type Movie = { frames: ImageBitmap[]; glow: ImageBitmap[] };

/** One file: a JSON header with the byte ranges, then every WebP picture of the movement and of the light inside. */
async function loadMovie(url: string, signal: AbortSignal): Promise<Movie> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("The case could not be loaded");
  const buffer = await response.arrayBuffer();
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Record<"frames" | "glow", [number, number][]>;
  const decode = (ranges: [number, number][]) =>
    Promise.all(ranges.map(([offset, size]) => createImageBitmap(new Blob([new Uint8Array(buffer, 4 + length + offset, size)], { type: "image/webp" }))));
  const [frames, glow] = await Promise.all([decode(header.frames), decode(header.glow)]);
  return { frames, glow };
}

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** A soft shaft of light and a soft dot in one colour. */
function lightSprites(color: string) {
  const ray = sheet(96, 384);
  const dot = sheet(64, 64);
  const r = ray.getContext("2d");
  const d = dot.getContext("2d");
  if (r) {
    const across = r.createLinearGradient(0, 0, 96, 0);
    for (let i = 0; i <= 12; i++) across.addColorStop(i / 12, `rgb(255 255 255 / ${Math.exp(-(((i / 12 - 0.5) * 5) ** 2)).toFixed(3)})`);
    r.fillStyle = across;
    r.fillRect(0, 0, 96, 384);
    r.globalCompositeOperation = "destination-in";
    const along = r.createLinearGradient(0, 0, 0, 384);
    along.addColorStop(0, "rgb(0 0 0 / 0)");
    along.addColorStop(0.55, "rgb(0 0 0 / 0.35)");
    along.addColorStop(0.95, "rgb(0 0 0 / 1)");
    along.addColorStop(1, "rgb(0 0 0 / 0)");
    r.fillStyle = along;
    r.fillRect(0, 0, 96, 384);
    r.globalCompositeOperation = "source-in";
    r.fillStyle = color;
    r.fillRect(0, 0, 96, 384);
  }
  if (d) {
    const fade = d.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgb(0 0 0 / 1)");
    fade.addColorStop(0.35, "rgb(0 0 0 / 0.35)");
    fade.addColorStop(1, "rgb(0 0 0 / 0)");
    d.fillStyle = fade;
    d.fillRect(0, 0, 64, 64);
    d.globalCompositeOperation = "source-in";
    d.fillStyle = color;
    d.fillRect(0, 0, 64, 64);
  }
  return { ray, dot };
}

type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number };

export type StageHandle = { press: () => void; release: () => void; tap: () => void };

/** The case itself with its light, sparks and movement, drawn on one canvas that fills the opening. */
export function CaseStage({
  caseId,
  mode,
  color,
  handleRef,
  onCommit,
  onTick,
  onSnap,
  onOpened,
}: {
  caseId: string;
  mode: StageMode;
  /** The light's colour once the results are known. */
  color: string | null;
  handleRef: RefObject<StageHandle | null>;
  onCommit: () => void;
  onTick: (progress: number) => void;
  onSnap: () => void;
  onOpened: () => void;
}) {
  const info = lootCaseInfo(caseId);
  const motion = useMotionLevel();
  const canvas = useRef<HTMLCanvasElement>(null);
  const fallback = useRef<HTMLDivElement>(null);
  const movie = useRef<Movie | null>(null);
  const [snapped, setSnapped] = useState(false);
  const live = useRef({ mode, color, motion });
  useEffect(() => {
    live.current = { mode, color, motion };
  }, [mode, color, motion]);

  const commit = useEffectEvent(onCommit);
  const tick = useEffectEvent(onTick);
  const snap = useEffectEvent(onSnap);
  const opened = useEffectEvent(onOpened);

  useEffect(() => {
    if (!info.model) return;
    const abort = new AbortController();
    const still = new Image();
    still.src = `${info.model}.webp`;
    // The still is the first frame, so the case is there before the movement has loaded.
    still.decode().then(
      async () => {
        const first = await createImageBitmap(still);
        if (!abort.signal.aborted && !movie.current) movie.current = { frames: [first], glow: [] };
      },
      () => undefined,
    );
    loadMovie(`${info.model}.bin`, abort.signal).then(
      (loaded) => {
        if (!abort.signal.aborted) movie.current = loaded;
      },
      () => undefined,
    );
    return () => {
      abort.abort();
      movie.current?.frames.forEach((frame) => frame.close());
      movie.current?.glow.forEach((frame) => frame.close());
      movie.current = null;
    };
  }, [info.model]);

  useEffect(() => {
    const target = canvas.current;
    const ctx = target?.getContext("2d");
    if (!target || !ctx) return;
    const tint = sheet(480, 480);
    const tintCtx = tint.getContext("2d");
    let painted = info.glow;
    let sprites = lightSprites(painted);
    const sparks: Spark[] = [];
    const place = spring(0);
    let held = false;
    let progress = 0;
    let committed = false;
    let ticks = 0;
    let frame = 0;
    let openedFor = false;
    let light = 0;
    let flash = 0;
    let clock = 0;
    let knock = 0;
    let calm = 0;
    let last = performance.now();
    let raf = 0;

    handleRef.current = {
      press: () => {
        held = true;
      },
      release: () => {
        held = false;
      },
      // A click needs no hold: the request goes out at once and the lid strains while it runs.
      tap: () => {
        if (committed || live.current.mode !== "ready") return;
        committed = true;
        tick(0.4);
        commit();
      },
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      // Behind the reels half the pictures are enough, which leaves the time to them.
      if (live.current.mode === "rest" && place.value > 0.97 && now - last < 30) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt;
      const { mode: current, color: tone, motion: level } = live.current;
      const full = level === "full";
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = target.clientWidth;
      const h = target.clientHeight;
      if (target.width !== Math.round(w * ratio) || target.height !== Math.round(h * ratio)) {
        target.width = Math.round(w * ratio);
        target.height = Math.round(h * ratio);
      }

      // The movement: holding strains the lid, letting go lets it sink back.
      if (current === "ready" && frame > STRAIN) {
        // Opening again: the lid falls shut before the case can be held once more.
        frame = Math.max(STRAIN, frame - dt * 95);
        progress = 0.99;
        committed = held = openedFor = false;
        if (frame === STRAIN) setSnapped(false);
      } else if (current === "ready") {
        const before = progress;
        if (held) progress = Math.min(1, progress + (dt * 1000) / HOLD_MS);
        else progress = Math.max(0, progress - dt * 3);
        if (progress > before && Math.floor(progress * STRAIN) >= ticks && progress < 1) {
          ticks += 1;
          tick(progress);
        }
        if (progress === 0) ticks = 0;
        // Left alone, something inside knocks against the lid now and then.
        const beat = (clock + 2.6) % 4.4;
        knock = full && progress === 0 && beat < 0.55 ? Math.sin((beat / 0.55) * Math.PI) * Math.abs(Math.cos(beat * 17)) : 0;
        frame = Math.max(progress, knock * 0.42) * STRAIN;
        if (progress >= 1 && !committed) {
          committed = true;
          commit();
        }
      } else if (current === "strain") {
        if (frame > STRAIN) {
          progress = 1;
          // The next batch: the lid falls shut first.
          frame = Math.max(STRAIN, frame - dt * 95);
          if (frame === STRAIN) setSnapped(false);
        } else {
          frame = Math.min(STRAIN, frame + (dt * 1000 * STRAIN) / TAP_MS);
          progress = frame / STRAIN;
        }
        openedFor = false;
      } else {
        const end = Math.max(STRAIN + 1, (movie.current?.frames.length ?? 0) - 1, 43);
        // A quick answer still lets the lid finish straining.
        if (current === "open" && !openedFor && frame < STRAIN) frame = Math.min(STRAIN, frame + (dt * 1000 * STRAIN) / TAP_MS);
        else if (current === "open" && !openedFor && frame <= STRAIN) {
          openedFor = true;
          frame = STRAIN + 0.01;
          flash = 1;
          progress = 0;
          setSnapped(true);
          snap();
          window.setTimeout(() => opened(), OPEN_MS * 0.58);
          const count = full ? 70 : 18;
          for (let i = 0; i < count; i++) {
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
            const speed = 0.25 + Math.random() * 0.95;
            sparks.push({ x: (Math.random() - 0.5) * 0.5, y: 0, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: 0.7 + Math.random() * 1.3, size: 0.006 + Math.random() * 0.016 });
          }
        }
        if (openedFor) frame = Math.min(end, frame + (dt * 1000 * (end - STRAIN)) / OPEN_MS);
      }

      const isOpen = frame > STRAIN;
      const wanted = isOpen ? (current === "rest" ? 0.62 : 1) : 0.75 * (frame / STRAIN) ** 1.5;
      light += (wanted - light) * Math.min(1, dt * (isOpen ? 7 : 12));
      flash = Math.max(0, flash - dt * 2.4);
      place.target = current === "rest" ? 1 : 0;
      follow(place, 0.55, dt);

      const shade = (isOpen || current === "open" ? tone : null) ?? info.glow;
      if (shade !== painted) {
        painted = shade;
        sprites = lightSprites(shade);
      }

      // Where the case stands: in the middle, then lower so the reels have the room. The fan of rewards (case-fan.css) uses the same size.
      const base = w < 700 ? Math.min(w, h * 0.52) : Math.min(w * 0.54, h * 0.62, 760);
      const size = base * (1 - place.value * 0.12);
      const rattle = full ? (current === "strain" && !isOpen ? 1 : Math.max(progress ** 2, knock * 0.7)) : 0;
      // Resting, the case floats a little.
      calm += ((current === "ready" && !isOpen && progress === 0 && full ? 1 : 0) - calm) * Math.min(1, dt * 6);
      const jx = Math.sin(clock * 71) * rattle * size * 0.0045;
      const jy = Math.sin(clock * 93 + 1) * rattle * size * 0.0035;
      const cx = w / 2 + jx;
      const middle = h * 0.45 - base * 0.1;
      const stand = middle + (h * 0.84 - middle) * place.value;
      const cy = stand + jy - flash * size * 0.012 + Math.sin(clock * 1.5) * calm * size * 0.011;
      const left = cx - size / 2;
      const top = cy - size / 2;
      const mx = left + size * MOUTH.x;
      const my = top + size * MOUTH.y;

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";

      // The case's light spilling around it, and a pool of it on the floor.
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = light * 0.4;
      ctx.drawImage(sprites.dot, cx - size * 0.95, top + size * 0.42, size * 1.9, size * 0.95);
      ctx.globalAlpha = light * 0.5;
      ctx.drawImage(sprites.dot, mx - size * 0.9, my - size * 0.95, size * 1.8, size * 1.8);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.4;
      ctx.drawImage(sprites.dot, cx - size * 0.62, stand + size * 0.3, size * 1.24, size * 0.16);

      const film = movie.current;
      ctx.globalAlpha = 1;
      if (film) {
        const at = Math.min(film.frames.length - 1, Math.round(frame));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.sin(clock * 57) * rattle * 0.006 + Math.sin(clock * 0.95) * calm * 0.009);
        ctx.drawImage(film.frames[at], -size / 2, -size / 2, size, size);
        const inner = film.glow[at];
        if (inner && tintCtx && light > 0.01) {
          tintCtx.globalCompositeOperation = "source-over";
          tintCtx.clearRect(0, 0, 480, 480);
          tintCtx.drawImage(inner, 0, 0, 480, 480);
          tintCtx.globalCompositeOperation = "source-in";
          tintCtx.fillStyle = painted;
          tintCtx.fillRect(0, 0, 480, 480);
          ctx.globalCompositeOperation = "lighter";
          const strength = light * (1 + Math.sin(clock * 2.1) * 0.08) + flash;
          for (let rest = strength; rest > 0; rest -= 1) {
            ctx.globalAlpha = Math.min(1, rest);
            ctx.drawImage(tint, -size / 2, -size / 2, size, size);
          }
        }
        ctx.restore();
      }
      if (fallback.current) {
        fallback.current.style.transform = `translate(-50%, -50%) translate(${cx - w / 2}px, ${cy + size * 0.1 - h / 2}px) scale(${size / base})`;
        fallback.current.style.setProperty("--lb-case-size", `${base * 0.6}px`);
      }

      // Shafts of light out of the open lid.
      ctx.globalCompositeOperation = "lighter";
      if (film && calm > 0.05) {
        // Glints wander over the gem, the crystals and the corners.
        GLINTS.forEach(([gx, gy], i) => {
          const at = (clock * 0.42 + i * 0.37) % GLINTS.length;
          if (at > 1) return;
          const power = Math.sin(at * Math.PI) ** 3 * calm;
          const long = size * 0.13 * power;
          const thin = size * 0.011;
          const x = left + size * gx;
          const y = top + size * gy;
          ctx.globalAlpha = power;
          ctx.drawImage(sprites.dot, x - long, y - thin, long * 2, thin * 2);
          ctx.drawImage(sprites.dot, x - thin, y - long, thin * 2, long * 2);
          ctx.drawImage(sprites.dot, x - long * 0.35, y - long * 0.35, long * 0.7, long * 0.7);
        });
      }
      if (isOpen) {
        for (let i = 0; i < 7; i++) {
          const lean = (i - 3) * 0.17 + Math.sin(clock * 0.35 + i * 2.1) * 0.05;
          const tall = size * (0.95 + 0.25 * Math.sin(i * 4.7)) * (0.6 + light * 0.6);
          const wide = size * (0.2 + 0.09 * Math.sin(i * 2.9 + clock * 0.5));
          ctx.save();
          ctx.translate(mx + (i - 3) * size * 0.07, my);
          ctx.rotate(lean);
          ctx.globalAlpha = Math.min(1, light * (0.22 + 0.08 * Math.sin(clock * 0.9 + i * 1.7)) + flash * 0.3);
          ctx.drawImage(sprites.ray, -wide / 2, -tall, wide, tall);
          ctx.restore();
        }
      }
      if (flash > 0) {
        ctx.globalAlpha = flash * 0.75;
        ctx.drawImage(sprites.dot, mx - size, my - size, size * 2, size * 2);
      }

      // Sparks from the clasp, then slow dust in the light.
      if ((isOpen && light > 0.3 && Math.random() < dt * (full ? 14 : 3)) || (calm > 0.5 && Math.random() < dt * 5)) {
        sparks.push({ x: (Math.random() - 0.5) * 0.62, y: (Math.random() - 0.5) * 0.08, vx: (Math.random() - 0.5) * 0.05, vy: -0.06 - Math.random() * 0.13, age: 0, life: 2.4 + Math.random() * 2.4, size: 0.004 + Math.random() * 0.007 });
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const spark = sparks[i];
        spark.age += dt;
        if (spark.age > spark.life) {
          sparks.splice(i, 1);
          continue;
        }
        const drag = Math.exp(-dt * 1.5);
        spark.vx *= drag;
        if (spark.vy < -0.12 || spark.vy > 0) spark.vy = spark.vy * drag + dt * 0.12;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        const life = spark.age / spark.life;
        const s = size * spark.size;
        const x = mx + spark.x * size;
        const y = my + spark.y * size;
        ctx.globalAlpha = Math.min(1, life * 8) * (1 - life);
        ctx.drawImage(sprites.dot, x - s * 2, y - s * 2, s * 4, s * 4);
        ctx.fillStyle = "#fff";
        ctx.fillRect(x - s * 0.18, y - s * 0.18, s * 0.36, s * 0.36);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      handleRef.current = null;
    };
  }, [handleRef, info.glow]);

  return (
    <>
      <canvas ref={canvas} className="co-canvas" aria-hidden />
      {info.model ? null : (
        <div ref={fallback} className="co-fallback" data-open={snapped || undefined} aria-hidden>
          <CaseArt id={caseId} />
        </div>
      )}
    </>
  );
}
