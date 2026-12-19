"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { Check, Play } from "lucide-react";
import { playInterfaceSound } from "@/components/arcade/sound";
import { preloadInterfaceSounds } from "@/components/arcade/sound-samples";
import { useSettings } from "@/components/layout/settings-context";
import { SOUND_PACK_PREVIEW } from "@/components/layout/sound-packs";
import { Button } from "@/components/ui/button";
import { SOUND_PACK_IDS, SOUND_PACKS, type SoundPackId } from "@/lib/sound-packs";
import { cn } from "@/lib/utils";
import { useSetting } from "./setting-controls";

/** A small, static sound "signature" per pack: bar heights (0–1) drawn in the pack's own shape. */
const SIGNATURES: Record<SoundPackId, number[]> = {
  classic: [0.35, 0.6, 0.85, 0.6, 0.35, 0.2, 0.45, 0.7],
  chiptune: [0.25, 0.5, 0.75, 1, 0.25, 0.5, 0.75, 1],
  marimba: [0.7, 0.45, 0.25, 0.65, 0.4, 0.22, 0.6, 0.35],
};

/**
 * The voice of interface sounds. Choosing a pack is silent; each Preview click plays one
 * effect (cycling through a few), so nothing ever plays on its own.
 */
export function SoundPackSetting({ value, labelId }: { value: SoundPackId; labelId: string }) {
  const { arcadeSound, sfxVolume } = useSettings();
  const [local, update] = useSetting("soundPack", value);
  const step = useRef(0);
  const muted = !arcadeSound || sfxVolume === 0;
  // Both recorded packs' clips (a few dozen kilobytes), so the first Preview isn't lost to the download.
  useEffect(() => {
    if (muted) return;
    preloadInterfaceSounds("classic");
    preloadInterfaceSounds("marimba");
  }, [muted]);

  function preview(pack: SoundPackId) {
    if (muted) return;
    const name = SOUND_PACK_PREVIEW[step.current % SOUND_PACK_PREVIEW.length];
    step.current += 1;
    playInterfaceSound(name, 1, pack);
  }

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-labelledby={labelId} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        {SOUND_PACK_IDS.map((pack) => {
          const checked = local === pack;
          const meta = SOUND_PACKS[pack];
          return (
            <div key={pack} data-selected={checked} className="ui-card flex min-w-0 flex-col">
              <label className="flex cursor-pointer flex-col select-none">
                <input type="radio" name="soundPack" value={pack} checked={checked} onChange={() => update(pack)} className="sr-only" />
                <span aria-hidden className="set-stage sound-pack-stage flex h-16 items-end justify-center gap-1 border-b border-border px-4 pb-3" data-pack={pack}>
                  {SIGNATURES[pack].map((height, index) => (
                    <span key={index} className="sound-pack-bar" style={{ "--h": height, "--i": index } as CSSProperties} />
                  ))}
                </span>
                <span className="flex items-start gap-2.5 p-3.5 pb-2">
                  <span aria-hidden data-on={checked} className="set-mark">
                    {checked ? <Check className="size-3" strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">{meta.name}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">{meta.description}</span>
                  </span>
                </span>
              </label>
              <div className="mt-auto px-3.5 pb-3">
                <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-xs" disabled={muted} onClick={() => preview(pack)} aria-label={`Preview the ${meta.name} sound pack`}>
                  <Play aria-hidden className="size-3" /> Preview
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      <p className={cn("text-xs leading-5", muted ? "text-amber-200/80" : "text-muted-foreground")}>
        {muted
          ? "Sound effects are off or muted, so previews are silent. Turn them on above to listen."
          : "Each Preview click plays one sound. Arcade games keep their own sounds."}
      </p>
    </div>
  );
}
