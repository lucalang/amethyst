"use client";

import { useEffect, type CSSProperties } from "react";
import { Play, Plus, Settings2 } from "lucide-react";
import { PREVIEW_INTRO_EVENT } from "@/components/layout/opening-intro";
import { useSettings } from "@/components/layout/settings-context";
import { Button, buttonVariants } from "@/components/ui/button";
import { CARD_STYLE_IDS, CARD_STYLES, type CardStyle } from "@/lib/card-styles";
import { HOVER_SCALE_RANGE, type ButtonShape, type CollectionNavStyle, type IntroFrequency, type LibraryDensity, type MotionLevel } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { ChoiceCards, ChoiceSetting, RangeInput, useSetting, type Choice } from "./setting-controls";

const TONES = [
  "bg-[linear-gradient(160deg,#6d4bb8,#2a1747_60%,#120a1f)]",
  "bg-[linear-gradient(160deg,#a14f7f,#3b1830_60%,#140812)]",
  "bg-[linear-gradient(160deg,#4f6bb8,#1a2547_60%,#0a0f1f)]",
];

const MOTION_OPTIONS: Choice<MotionLevel>[] = [
  { value: "full", title: "Full", description: "Every entrance, hover lift and the opening intro." },
  { value: "subtle", title: "Subtle", description: "Short, gentle transitions. No scroll effects or long intro." },
  { value: "off", title: "Off", description: "Everything appears instantly. Nothing moves on its own." },
];

export function MotionSetting({ value, labelId }: { value: MotionLevel; labelId: string }) {
  return <ChoiceSetting settingKey="motion" value={value} labelId={labelId} options={MOTION_OPTIONS} />;
}

const INTRO_OPTIONS: Choice<IntroFrequency>[] = [
  { value: "every", title: "Every visit", description: "Each time you open or reload the app." },
  { value: "daily", title: "Once per day", description: "Your first visit of each calendar day." },
  { value: "weekly", title: "Once per week", description: "Your first visit of each week (weeks start on Monday)." },
  { value: "never", title: "Never", description: "The app opens straight to your page." },
];

/** How often the opening animation plays, plus a preview that doesn’t count as a visit. */
export function IntroFrequencySetting({ value, labelId }: { value: IntroFrequency; labelId: string }) {
  const { motion } = useSettings();
  return (
    <div className="space-y-4">
      <ChoiceSetting settingKey="introFrequency" value={value} labelId={labelId} options={INTRO_OPTIONS} className="sm:grid-cols-2 xl:grid-cols-4" />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={motion === "off"} onClick={() => window.dispatchEvent(new Event(PREVIEW_INTRO_EVENT))}>
          <Play className="size-3.5" />
          Preview animation
        </Button>
        <p className="text-xs leading-5 text-muted-foreground">
          {motion === "off"
            ? "Animation intensity is Off, so the intro never plays. Turn animations on above to see it."
            : motion === "subtle"
              ? "With Subtle animations (or your system’s reduced motion) it plays as a short fade."
              : "Previewing doesn’t change how often it plays. Click or press any key to skip it."}
        </p>
      </div>
    </div>
  );
}

function DensityPreview({ columns, gap }: { columns: number; gap: string }) {
  return (
    <span className={cn("grid w-full", gap)} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {Array.from({ length: columns * 2 }, (_, index) => (
        <span key={index} className={cn("aspect-[2/3] rounded-[3px] ring-1 ring-white/10", TONES[index % TONES.length])} />
      ))}
    </span>
  );
}

const DENSITY_OPTIONS: Choice<LibraryDensity>[] = [
  { value: "comfortable", title: "Comfortable", description: "Balanced covers with room to breathe.", preview: <DensityPreview columns={5} gap="gap-1.5" /> },
  { value: "compact", title: "Compact", description: "Smaller covers, more of your library at once.", preview: <DensityPreview columns={8} gap="gap-1" /> },
  { value: "large", title: "Large covers", description: "Fewer, bigger covers that show off the artwork.", preview: <DensityPreview columns={3} gap="gap-2" /> },
];

const COLLECTION_NAV_OPTIONS: Choice<CollectionNavStyle>[] = [
  { value: "strip", title: "Tabs", description: "Every collection in a row across the top bar." },
  { value: "dropdown", title: "Dropdown", description: "One button showing the current collection; open it to switch." },
];

export function CollectionNavSetting({ value, labelId }: { value: CollectionNavStyle; labelId: string }) {
  return <ChoiceSetting settingKey="collectionNav" value={value} labelId={labelId} options={COLLECTION_NAV_OPTIONS} className="sm:grid-cols-2" />;
}

export function DensitySetting({ value, labelId }: { value: LibraryDensity; labelId: string }) {
  return <ChoiceSetting settingKey="libraryDensity" value={value} labelId={labelId} options={DENSITY_OPTIONS} />;
}

/** Hover zoom for cover cards, with cards to try it on. */
export function HoverScaleSetting({ value, labelId }: { value: number; labelId: string }) {
  const [local, update] = useSetting("hoverScale", value, 400);
  return (
    <div className="space-y-5">
      <RangeInput
        id="hover-scale"
        labelId={labelId}
        value={local}
        min={HOVER_SCALE_RANGE.min}
        max={HOVER_SCALE_RANGE.max}
        format={(scale) => (scale === 0 ? "None" : `${scale}%`)}
        onChange={update}
        marks={["No zoom", "Big zoom"]}
      />
      <div
        className="flex items-end gap-4 rounded-2xl border border-border bg-background/60 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(var(--accent-rgb)/0.12),transparent_72%)] px-5 pt-6 pb-4"
        style={{ "--card-hover-scale": 1 + local / 100 } as CSSProperties}
      >
        {TONES.map((tone, index) => (
          <div key={tone} className="poster-card w-16 sm:w-20">
            <div className="poster-frame relative aspect-[2/3] overflow-hidden rounded-md border border-white/10">
              <div className={cn("poster-artwork absolute inset-0", tone)} />
            </div>
            <p className="poster-title mt-2 truncate text-xs font-medium">Hover me {index + 1}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Sample controls drawn with the given shape (decorative spans, since they sit inside a radio card). */
function ButtonShapePreview({ round }: { round: number }) {
  return (
    <span className="flex flex-wrap items-center justify-center gap-2" style={{ "--control-round": round } as CSSProperties}>
      <span className={cn(buttonVariants({ size: "sm" }), "pointer-events-none")}>
        <Plus aria-hidden />
        Primary
      </span>
      <span className={cn(buttonVariants({ variant: "outline", size: "sm" }), "pointer-events-none")}>Secondary</span>
      <span className={cn(buttonVariants({ variant: "outline", size: "icon-sm" }), "pointer-events-none")}>
        <Settings2 aria-hidden />
      </span>
    </span>
  );
}

const BUTTON_SHAPE_OPTIONS: Choice<ButtonShape>[] = [
  { value: "soft", title: "Soft", description: "Gently rounded corners. The classic Amethyst look.", preview: <ButtonShapePreview round={1} /> },
  { value: "square", title: "Square", description: "Crisp, squarer corners for a sharper, more structured feel.", preview: <ButtonShapePreview round={0.5} /> },
];

/** Button corners across the app. Applied to the page at once, then saved like every other setting. */
export function ButtonShapeSetting({ value, labelId }: { value: ButtonShape; labelId: string }) {
  const [local, update] = useSetting("buttonShape", value);
  useEffect(() => {
    document.documentElement.dataset.buttonShape = local;
  }, [local]);
  return <ChoiceCards name="buttonShape" labelId={labelId} value={local} options={BUTTON_SHAPE_OPTIONS} onChange={update} className="sm:grid-cols-2" />;
}

/** A miniature of each card style, drawn with the same tones as the density previews. */
export function CardStylePreview({ style }: { style: CardStyle }) {
  if (style === "shelf") {
    return (
      <span className="grid w-full grid-cols-1 gap-1.5">
        {TONES.slice(0, 2).map((tone) => (
          <span key={tone} className="flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] p-1">
            <span className={cn("aspect-[2/3] w-5 shrink-0 rounded-[2px]", tone)} />
            <span className="min-w-0 flex-1 space-y-1">
              <span className="block h-1.5 w-3/4 rounded-full bg-white/60" />
              <span className="block h-1 w-full rounded-full bg-white/15">
                <span className="block h-full w-1/2 rounded-full bg-amethyst" />
              </span>
            </span>
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="grid w-full grid-cols-3 gap-2">
      {TONES.map((tone, index) =>
        style === "cinema" ? (
          <span key={tone} className={cn("relative aspect-[2/3] overflow-hidden rounded-[3px] ring-1 ring-white/10", tone)}>
            <span className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/95 to-transparent" />
            <span className="absolute inset-x-1 bottom-1.5 space-y-0.5">
              <span className="block h-1 w-4/5 rounded-full bg-white/85" />
              <span className="block h-[2px] w-full rounded-full bg-white/25">
                <span className="block h-full rounded-full bg-amethyst" style={{ width: `${30 + index * 25}%` }} />
              </span>
            </span>
          </span>
        ) : style === "polaroid" ? (
          <span key={tone} className={cn("block rounded-[2px] bg-[#f4f1ea] p-[3px] pb-2 shadow-[0_6px_12px_-6px_black]", index === 0 ? "-rotate-3" : index === 1 ? "rotate-2" : "-rotate-1")}>
            <span className={cn("block aspect-square rounded-[1px]", tone)} />
            <span className="mx-0.5 mt-1 block h-1 w-3/4 rounded-full bg-[#2b2631]/60" />
          </span>
        ) : (
          <span key={tone} className="block">
            <span className={cn("block aspect-[2/3] rounded-[3px] ring-1 ring-white/10", tone)} />
            <span className="mt-1 block h-1 w-4/5 rounded-full bg-white/55" />
            <span className="mt-0.5 block h-1 w-1/2 rounded-full bg-white/20" />
          </span>
        ),
      )}
    </span>
  );
}

const CARD_STYLE_OPTIONS: Choice<CardStyle>[] = CARD_STYLE_IDS.map((value) => ({
  value,
  title: CARD_STYLES[value].name,
  description: CARD_STYLES[value].description,
  preview: <CardStylePreview style={value} />,
}));

export function CardStyleSetting({ value, labelId }: { value: CardStyle; labelId: string }) {
  return <ChoiceSetting settingKey="cardStyle" value={value} labelId={labelId} options={CARD_STYLE_OPTIONS} className="sm:grid-cols-2 xl:grid-cols-4" />;
}
