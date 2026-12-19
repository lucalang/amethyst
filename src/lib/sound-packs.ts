/**
 * Interface sound sets. Ids are stored; never rename them. A pack re-voices the interface
 * effects (to-dos, shop, cases, previews); Arcade games keep their own sounds. Classic and
 * Marimba play real recordings (public/sfx), 8-bit stays synthesized. Everything follows Sound
 * effects and SFX Volume, and nothing plays on its own.
 *
 * Crystal and Typewriter were removed: stored values that are no longer listed here fail to
 * parse and fall back to the default (see readSettings), so their users hear Classic.
 */
export const SOUND_PACK_IDS = ["classic", "marimba", "chiptune"] as const;
export type SoundPackId = (typeof SOUND_PACK_IDS)[number];
export const DEFAULT_SOUND_PACK: SoundPackId = "classic";

export const SOUND_PACKS: Record<SoundPackId, { name: string; description: string }> = {
  classic: { name: "Classic", description: "Soft real clicks, wood and card, with a quiet harp for rewards." },
  marimba: { name: "Marimba", description: "A real marimba: warm wooden notes, round and mellow." },
  chiptune: { name: "8-bit", description: "Square-wave blips and arpeggios from an old console." },
};
