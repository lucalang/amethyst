/**
 * Interface sound sets. Ids are stored; never rename them. A pack re-voices the interface
 * effects (to-dos, shop, cases, previews); Arcade games keep their own sounds. Everything is
 * still synthesized on demand after an interaction, follows Sound effects and SFX Volume, and
 * nothing plays on its own. The voices live in components/layout/sound-packs.ts.
 */
export const SOUND_PACK_IDS = ["classic", "crystal", "typewriter", "chiptune", "marimba"] as const;
export type SoundPackId = (typeof SOUND_PACK_IDS)[number];
export const DEFAULT_SOUND_PACK: SoundPackId = "classic";

export const SOUND_PACKS: Record<SoundPackId, { name: string; description: string }> = {
  classic: { name: "Classic", description: "Amethyst's original soft chimes." },
  crystal: { name: "Crystal", description: "Glassy bells with a long, shimmering tail." },
  typewriter: { name: "Typewriter", description: "Key clacks, a carriage return and a little bell." },
  chiptune: { name: "8-bit", description: "Square-wave blips and arpeggios from an old console." },
  marimba: { name: "Marimba", description: "Warm wooden plucks, round and mellow." },
};
