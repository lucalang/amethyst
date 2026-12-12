"use client";

import { memo, useEffect, useRef, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import {
  ArrowLeftRight,
  Bird,
  Blender,
  Bot,
  Bomb,
  BrickWall,
  Contrast,
  Fence,
  Flashlight,
  Flower2,
  Gamepad2,
  Gauge,
  Ghost,
  Hourglass,
  InfinityIcon,
  KeyRound,
  Landmark,
  Layers,
  Lock,
  Minus,
  Mountain,
  Orbit,
  Package,
  Plus,
  Rabbit,
  Shrink,
  Skull,
  Timer,
  Trophy,
  Turtle,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  BLEND_MODE_IDS,
  FRUIT_COUNT,
  SNAKE_FRUIT_IDS,
  SNAKE_FRUIT_LABELS,
  SNAKE_MODES,
  SNAKE_SIZE_IDS,
  SNAKE_SIZES,
  SNAKE_SPEED_IDS,
  SNAKE_SPEEDS,
  activeModes,
  blendClash,
  snakeVariant,
  type BlendMode,
  type SnakeFruitChoice,
  type SnakeMode,
  type SnakeSetup,
  type SnakeSize,
  type SnakeSpeed,
} from "@/lib/snake";
import { cn } from "@/lib/utils";
import { drawFruitChoice } from "./snake-art";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/** A wedge of cheese with holes, drawn like the other line icons. */
function CheeseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 17 21 8v11H3z" />
      <path d="M3 17 13 4l8 4" />
      <circle cx="9" cy="16" r="1" />
      <circle cx="15.5" cy="14.5" r="1.5" />
      <circle cx="17" cy="18" r="0.6" />
    </svg>
  );
}

/** Icon and accent color per mode; new modes add a row here. */
const MODE_LOOK: Record<SnakeMode, { icon: Icon; color: string }> = {
  classic: { icon: Gamepad2, color: "#4fcf6a" },
  wrap: { icon: InfinityIcon, color: "#38bdf8" },
  peace: { icon: Flower2, color: "#f9a8d4" },
  obstacles: { icon: Mountain, color: "#a8a29e" },
  wall: { icon: BrickWall, color: "#e2725b" },
  portal: { icon: Orbit, color: "#a77bff" },
  twin: { icon: ArrowLeftRight, color: "#fbbf24" },
  winged: { icon: Bird, color: "#7dd3fc" },
  yinyang: { icon: Contrast, color: "#e5e7eb" },
  cheese: { icon: CheeseIcon, color: "#facc15" },
  ghost: { icon: Ghost, color: "#bae6fd" },
  key: { icon: KeyRound, color: "#f5b700" },
  sokoban: { icon: Package, color: "#d39457" },
  poison: { icon: Skull, color: "#a3a3b8" },
  statue: { icon: Landmark, color: "#a7b0a2" },
  light: { icon: Flashlight, color: "#fde68a" },
  dimension: { icon: Layers, color: "#2dd4bf" },
  minesweeper: { icon: Bomb, color: "#ff6a2e" },
  timed: { icon: Timer, color: "#60a5fa" },
  rival: { icon: Bot, color: "#f87171" },
  shrink: { icon: Shrink, color: "#fb923c" },
  maze: { icon: Fence, color: "#c08457" },
  blender: { icon: Blender, color: "#f472b6" },
};

/** The accent color of a mode, as its Setup tile shows it. */
export const modeColor = (mode: SnakeMode) => MODE_LOOK[mode].color;

/** Modes grouped by what they change, in the order the Setup panel shows them; every mode appears once. */
const MODE_GROUPS: { label: string; modes: SnakeMode[] }[] = [
  { label: "Rules", modes: ["classic", "wrap", "peace", "timed", "blender"] },
  { label: "Board", modes: ["obstacles", "maze", "wall", "portal", "minesweeper", "light", "dimension"] },
  { label: "Snake", modes: ["twin", "yinyang", "cheese", "ghost", "statue", "shrink", "rival"] },
  { label: "Fruit", modes: ["winged", "key", "sokoban", "poison"] },
];

export function ModeIcon({ mode, className }: { mode: SnakeMode; className?: string }) {
  const { icon: Glyph, color } = MODE_LOOK[mode];
  return <Glyph aria-hidden className={className} style={{ color }} />;
}

const SPEED_LOOK: Record<SnakeSpeed, { icon: Icon; color: string }> = {
  slow: { icon: Turtle, color: "#4fcf6a" },
  normal: { icon: Gauge, color: "#38bdf8" },
  fast: { icon: Rabbit, color: "#ff8a3d" },
};

/** A board-size glyph: more lines for bigger boards. */
function SizeIcon({ size, className }: { size: SnakeSize; className?: string }) {
  const n = { small: 2, medium: 3, large: 4, huge: 5 }[size];
  const lines = Array.from({ length: n - 1 }, (_, i) => 4 + ((i + 1) * 16) / n);
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden className={className}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      {lines.map((p) => (
        <g key={p} strokeWidth={1.4}>
          <path d={`M${p} 4v16`} />
          <path d={`M4 ${p}h16`} />
        </g>
      ))}
    </svg>
  );
}

/** The same artwork the board uses, as a small icon. */
export function FruitIcon({ fruit, size = 28, className }: { fruit: SnakeFruitChoice; size?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawFruitChoice(ctx, fruit, size / 2, size / 2, size * 0.9);
  }, [fruit, size]);
  return <canvas ref={ref} aria-hidden className={cn("shrink-0", className)} style={{ width: size, height: size }} />;
}

/** "Portal", or a mix such as "Portal + Ghost". */
export function setupTitle(setup: SnakeSetup) {
  if (setup.mode !== "blender") return SNAKE_MODES[setup.mode].label;
  const modes = activeModes(setup);
  return modes.length ? modes.map((mode) => SNAKE_MODES[mode].label).join(" + ") : `${SNAKE_MODES.blender.label} (empty)`;
}

export function describeSetup(setup: SnakeSetup) {
  return `${setupTitle(setup)} · ${SNAKE_SIZES[setup.size].label} · ${SNAKE_SPEEDS[setup.speed].label} · ${setup.fruitCount} × ${SNAKE_FRUIT_LABELS[setup.fruit]}`;
}

const tile =
  "relative grid place-items-center rounded-xl border-2 border-border bg-surface/50 transition-[transform,scale,background-color,border-color,box-shadow] duration-150 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:hover:scale-[1.03] hover:border-foreground/30 hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:active:translate-y-0 motion-safe:active:scale-95 disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 motion-safe:aria-disabled:hover:translate-y-0 motion-safe:aria-disabled:hover:scale-100 motion-safe:aria-disabled:active:scale-100";

/** Selected look: tinted with the option's color, plus a ring. */
const picked = (color: string) => ({ borderColor: color, backgroundColor: `color-mix(in oklab, ${color} 18%, transparent)`, boxShadow: `0 0 0 1px ${color}` });

function Tip({ label, tip, children }: { label: string; tip?: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="top" className="flex-col items-start gap-0">
        <span className="font-semibold">{label}</span>
        {tip ? <span className="opacity-80">{tip}</span> : null}
      </TooltipContent>
    </Tooltip>
  );
}

function Group({ title, value, children }: { title: string; value: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 flex w-full items-baseline gap-1.5 text-xs font-semibold text-muted-foreground">
        {title}
        <span aria-hidden>·</span>
        <span className="truncate font-medium tracking-normal text-foreground normal-case">{value}</span>
      </legend>
      {children}
    </fieldset>
  );
}

type SetupTab = "mode" | "fruit" | "board";

/** The picked mode spelled out: its icon, name and rule, or the modes in a Blender mix. */
function ModeCard({ setup, best }: { setup: SnakeSetup; best: number | undefined }) {
  const blending = setup.mode === "blender";
  const mix = activeModes(setup);
  const look = MODE_LOOK[setup.mode];
  return (
    <div
      className="relative flex min-h-[5.75rem] items-center gap-3 overflow-hidden rounded-xl border p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.07)]"
      style={{
        borderColor: `color-mix(in oklab, ${look.color} 40%, transparent)`,
        background: `radial-gradient(120% 140% at 0% 0%, color-mix(in oklab, ${look.color} 22%, transparent), transparent 60%), rgb(0 0 0 / 0.2)`,
      }}
    >
      <span
        className="grid size-14 shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_6px_14px_-6px_rgb(0_0_0/0.7)]"
        style={{ borderColor: `color-mix(in oklab, ${look.color} 50%, transparent)`, backgroundColor: `color-mix(in oklab, ${look.color} 22%, rgb(0 0 0 / 0.35))` }}
      >
        <look.icon aria-hidden className="size-7" style={{ color: look.color }} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-base font-bold tracking-tight">{blending ? "Blender" : SNAKE_MODES[setup.mode].label}</p>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/25 bg-amber-400/12 px-2 py-0.5 text-xs font-semibold text-amber-300 tabular-nums" aria-label={best ? `Best here ${best}` : "No best here yet"}>
            <Trophy aria-hidden className="size-3.5" />
            {best ?? "–"}
          </span>
        </div>
        {blending ? (
          mix.length ? (
            <p className="mt-0.5 flex flex-wrap gap-1">
              {mix.map((mode) => (
                <span key={mode} className="inline-flex items-center gap-1 rounded-md bg-white/[0.07] px-1.5 py-0.5 text-xs">
                  <ModeIcon mode={mode} className="size-3" />
                  {SNAKE_MODES[mode].label}
                </span>
              ))}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Pick the modes to mix below.</p>
          )
        ) : (
          <p className="text-xs text-pretty text-muted-foreground">{SNAKE_MODES[setup.mode].tip}.</p>
        )}
      </div>
    </div>
  );
}

/** Mode, fruit, fruit amount, board size and speed. Changes wait for the next round while one is under way. */
export const SnakeSetupPanel = memo(function SnakeSetupPanel({
  setup,
  onChange,
  locked,
  waiting,
  records,
}: {
  setup: SnakeSetup;
  onChange: (next: SnakeSetup) => void;
  /** A round is in progress: settings can't change. */
  locked: boolean;
  /** The board still shows a finished round; the setup starts with the next one. */
  waiting: boolean;
  records: Record<string, number>;
}) {
  const update = (patch: Partial<SnakeSetup>) => onChange({ ...setup, ...patch });
  const best = records[snakeVariant(setup)];
  const count = setup.fruitCount;
  const blending = setup.mode === "blender";
  const [tab, setTab] = useState<SetupTab>("mode");

  function pickMode(mode: SnakeMode) {
    if (!blending) return update({ mode });
    if (mode === "blender") return update({ mode: setup.blend[0] ?? "classic" });
    if (mode === "classic") return;
    const blendMode = mode as BlendMode;
    if (setup.blend.includes(blendMode)) return update({ blend: setup.blend.filter((m) => m !== blendMode) });
    if (blendClash(setup.blend, blendMode)) return;
    update({ blend: BLEND_MODE_IDS.filter((m) => m === blendMode || setup.blend.includes(m)) });
  }

  const tabs: { id: SetupTab; label: string; value: string }[] = [
    { id: "mode", label: blending ? "Blender" : "Mode", value: blending ? `${setup.blend.length} mixed` : SNAKE_MODES[setup.mode].label },
    { id: "fruit", label: "Fruit", value: `${SNAKE_FRUIT_LABELS[setup.fruit]} × ${count}` },
    { id: "board", label: "Board", value: `${SNAKE_SIZES[setup.size].label} · ${SNAKE_SPEEDS[setup.speed].label}` },
  ];

  return (
    <section
      aria-labelledby="snake-setup-title"
      className="flex flex-col gap-3 rounded-2xl border border-white/[0.09] bg-[linear-gradient(180deg,rgb(255_255_255/0.045),rgb(255_255_255/0.015))] p-3 shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_18px_40px_-24px_rgb(0_0_0/0.8)]"
    >
      <h2 id="snake-setup-title" className="sr-only">
        Setup
      </h2>
      <ModeCard setup={setup} best={best} />
      {locked || waiting ? (
        <p className="-mt-1 flex items-center gap-1.5 rounded-lg bg-amethyst/10 px-2.5 py-1.5 text-xs text-foreground">
          {locked ? <Lock aria-hidden className="size-3.5" /> : <Hourglass aria-hidden className="size-3.5" />}
          {locked ? "Locked during a round" : "Applies next round"}
        </p>
      ) : null}
      <div role="tablist" aria-label="Setup sections" className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.07] bg-black/25 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`snake-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="snake-tab-panel"
            className="flex min-w-0 flex-col items-center rounded-lg px-1.5 py-1 text-muted-foreground transition-[background-color,color,box-shadow] duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-selected:bg-white/[0.09] aria-selected:text-foreground aria-selected:shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_6px_-2px_rgb(0_0_0/0.6)] motion-reduce:transition-none"
            onClick={() => setTab(t.id)}
          >
            <span className="text-xs font-semibold">{t.label}</span>
            <span className="max-w-full truncate text-[0.65rem] opacity-75">{t.value}</span>
          </button>
        ))}
      </div>
      <fieldset id="snake-tab-panel" role="tabpanel" aria-labelledby={`snake-tab-${tab}`} disabled={locked} className="flex min-w-0 flex-col gap-4">
        {tab === "mode" ? (
          <div className="flex flex-col gap-2" role={blending ? "group" : "radiogroup"} aria-label={blending ? "Modes to mix" : "Mode"}>
            {MODE_GROUPS.map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <span className="text-[0.7rem] font-medium text-muted-foreground">{group.label}</span>
                <div className="grid grid-cols-7 gap-1.5">
                  {group.modes.map((mode) => {
                    const look = MODE_LOOK[mode];
                    const info = SNAKE_MODES[mode];
                    const inMix = blending && mode !== "classic" && mode !== "blender" && setup.blend.includes(mode as BlendMode);
                    const selected = blending ? mode === "blender" || inMix : setup.mode === mode;
                    const reason = !blending || inMix || mode === "blender" ? null : mode === "classic" ? "Pick the modes to mix" : blendClash(setup.blend, mode as BlendMode);
                    const tip = reason ?? (mode === "blender" && blending ? "Click to stop mixing" : blending && mode !== "blender" ? (inMix ? "In the mix" : `Add: ${info.tip}`) : info.tip);
                    return (
                      <Tip key={mode} label={info.label} tip={tip}>
                        <button
                          type="button"
                          {...(blending ? (mode === "blender" ? { "aria-pressed": true } : { "aria-pressed": inMix }) : { role: "radio", "aria-checked": selected })}
                          aria-label={info.label}
                          aria-disabled={reason ? true : undefined}
                          className={cn(tile, "aspect-square")}
                          style={selected ? picked(look.color) : undefined}
                          onClick={() => pickMode(mode)}
                        >
                          <look.icon aria-hidden className="size-5" style={{ color: look.color }} />
                          {mode === "blender" && blending && setup.blend.length ? (
                            <span className="absolute -top-1.5 -right-1.5 grid size-4.5 place-items-center rounded-full bg-pink-400 text-[0.6rem] font-bold text-black tabular-nums">{setup.blend.length}</span>
                          ) : null}
                        </button>
                      </Tip>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === "fruit" ? (
        <Group title="Fruit" value={SNAKE_FRUIT_LABELS[setup.fruit]}>
          <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Fruit">
            {SNAKE_FRUIT_IDS.map((fruit) => (
              <button
                key={fruit}
                type="button"
                role="radio"
                aria-checked={setup.fruit === fruit}
                title={fruit === "salad" ? "A mix of every fruit" : undefined}
                className={cn(tile, "h-16 content-center gap-0.5")}
                style={setup.fruit === fruit ? picked("#ffd54a") : undefined}
                onClick={() => update({ fruit })}
              >
                <FruitIcon fruit={fruit} size={28} />
                <span className="text-[0.65rem] font-medium">{SNAKE_FRUIT_LABELS[fruit]}</span>
              </button>
            ))}
          </div>
        </Group>
        ) : null}

        {tab === "board" ? (
        <div className="flex flex-col gap-4">
          <Group title="Size" value={`${SNAKE_SIZES[setup.size].grid} × ${SNAKE_SIZES[setup.size].grid}`}>
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Board size">
              {SNAKE_SIZE_IDS.map((size) => {
                const { label, grid } = SNAKE_SIZES[size];
                return (
                  <Tip key={size} label={label} tip={`${grid} × ${grid}`}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={setup.size === size}
                      aria-label={`${label}, ${grid} by ${grid}`}
                      className={cn(tile, "h-16 content-center gap-1")}
                      style={setup.size === size ? picked("#4fcf6a") : undefined}
                      onClick={() => update({ size })}
                    >
                      <SizeIcon size={size} className="size-6" />
                      <span className="text-[0.65rem] font-medium">{label}</span>
                    </button>
                  </Tip>
                );
              })}
            </div>
          </Group>

          <Group title="Speed" value={SNAKE_SPEEDS[setup.speed].label}>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Speed">
              {SNAKE_SPEED_IDS.map((speed) => {
                const { label, tip } = SNAKE_SPEEDS[speed];
                const look = SPEED_LOOK[speed];
                return (
                  <Tip key={speed} label={label} tip={tip}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={setup.speed === speed}
                      aria-label={`${label} speed`}
                      className={cn(tile, "h-16 content-center gap-1")}
                      style={setup.speed === speed ? picked(look.color) : undefined}
                      onClick={() => update({ speed })}
                    >
                      <look.icon aria-hidden className="size-6" style={{ color: look.color }} />
                      <span className="text-[0.65rem] font-medium">{label}</span>
                    </button>
                  </Tip>
                );
              })}
            </div>
          </Group>
        </div>
        ) : null}

        {tab === "fruit" ? (
        <Group title="On the board" value={`${count} at a time`}>
            <div className="flex flex-col gap-1.5">
              <div className="flex h-10 items-center justify-between rounded-xl border-2 border-border bg-surface/50">
                <button
                  type="button"
                  className="grid size-9 place-items-center rounded-lg transition-[background-color,scale] duration-150 hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-90 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100"
                  aria-label="Less fruit"
                  disabled={count <= FRUIT_COUNT.min}
                  onClick={() => update({ fruitCount: count - 1 })}
                >
                  <Minus aria-hidden className="size-4" />
                </button>
                <span className="flex items-center gap-1">
                  <FruitIcon fruit={setup.fruit} size={20} />
                  <output aria-live="polite" aria-label="Fruit on the board" className="w-5 text-center text-sm font-bold tabular-nums">
                    {count}
                  </output>
                </span>
                <button
                  type="button"
                  className="grid size-9 place-items-center rounded-lg transition-[background-color,scale] duration-150 hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-90 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100"
                  aria-label="More fruit"
                  disabled={count >= FRUIT_COUNT.max}
                  onClick={() => update({ fruitCount: count + 1 })}
                >
                  <Plus aria-hidden className="size-4" />
                </button>
              </div>
              <div className="flex gap-1">
                {FRUIT_COUNT.presets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={count === preset}
                    aria-label={`${preset} fruit`}
                    className={cn(tile, "h-6 flex-1 rounded-lg border text-[0.7rem] font-semibold tabular-nums")}
                    style={count === preset ? picked("#f5b700") : undefined}
                    onClick={() => update({ fruitCount: preset })}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </Group>
        ) : null}
      </fieldset>
    </section>
  );
});
