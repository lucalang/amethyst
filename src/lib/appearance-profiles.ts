import * as z from "zod";
import { AMBIENT_SCENES } from "@/lib/ambient-scenes";
import { CARD_STYLES } from "@/lib/card-styles";
import { ARTWORK_FRAMES, isUnlockableFrameId } from "@/lib/frames";
import { PIN_STYLES, settingsPatchSchema, type Preferences } from "@/lib/preferences";
import { SOUND_PACKS } from "@/lib/sound-packs";
import { isCaseThemeId, THEMES } from "@/lib/themes";

/**
 * Saved appearance profiles (Customization → Profiles): named snapshots of presentation settings
 * only. Content and personal choices (Home sections, greeting, widgets, favorites, shortcuts,
 * startup, editor text settings…) are never part of a profile, so applying one cannot touch them.
 * To add a setting to profiles, list it in one group here.
 */
export const PROFILE_GROUPS = [
  { id: "colors", label: "Colours", keys: ["theme", "headingColors"] },
  { id: "motion", label: "Motion and effects", keys: ["motion", "cardShine", "hoverScale", "specialPages"] },
  { id: "interface", label: "Interface", keys: ["buttonShape", "collectionNav"] },
  { id: "library", label: "Library", keys: ["libraryDensity", "cardStyle", "pinStyle", "cardTitle", "cardLabels", "cardProgress", "artworkFrame"] },
  { id: "home", label: "Home", keys: ["homeStyle", "homeAmbient"] },
  { id: "sound", label: "Sound", keys: ["soundPack"] },
] as const satisfies readonly { id: string; label: string; keys: readonly (keyof Preferences)[] }[];

export type ProfileKey = (typeof PROFILE_GROUPS)[number]["keys"][number];
export const PROFILE_KEYS = PROFILE_GROUPS.flatMap((group) => group.keys) as ProfileKey[];

export const MAX_APPEARANCE_PROFILES = 24;
export const MAX_PROFILE_NAME = 40;

export const profileNameSchema = z
  .string()
  .trim()
  .min(1, "Name the profile.")
  .max(MAX_PROFILE_NAME, `Profile names can be at most ${MAX_PROFILE_NAME} characters.`)
  .refine((value) => ![...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127), "Names cannot contain control characters.");

const settingKeys = PROFILE_KEYS.filter((key): key is Exclude<ProfileKey, "pinStyle"> => key !== "pinStyle");
const lookFields = {
  ...settingsPatchSchema.pick(Object.fromEntries(settingKeys.map((key) => [key, true])) as { [K in (typeof settingKeys)[number]]: true }).shape,
  pinStyle: z.enum(PIN_STYLES).optional(),
};

export type ProfileLook = Partial<Pick<Preferences, ProfileKey>>;

/** A stored look with unknown keys and invalid values dropped (settings added later are simply absent). */
export function readProfileLook(raw: unknown): ProfileLook {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const look: Record<string, unknown> = {};
  for (const key of PROFILE_KEYS) {
    if (source[key] === undefined) continue;
    const parsed = (lookFields[key] as z.ZodType).safeParse(source[key]);
    if (parsed.success && parsed.data !== undefined) look[key] = parsed.data;
  }
  return look as ProfileLook;
}

/** The current appearance as a look. */
export function captureLook(preferences: Preferences): ProfileLook {
  return Object.fromEntries(PROFILE_KEYS.map((key) => [key, structuredClone(preferences[key])])) as ProfileLook;
}

/** Whether the account's settings currently match every value in the look. */
export function lookMatches(look: ProfileLook, preferences: Preferences): boolean {
  const keys = Object.keys(look) as ProfileKey[];
  return keys.length > 0 && keys.every((key) => JSON.stringify(look[key]) === JSON.stringify(preferences[key]));
}

export type SkippedSetting = { key: ProfileKey; reason: string };

/**
 * The part of a look this account can use now. Case themes and unlockable frames it no longer
 * owns are skipped (the current choice stays), so a profile never equips something unowned.
 */
export function usableLook(look: ProfileLook, owned: readonly string[]): { look: ProfileLook; skipped: SkippedSetting[] } {
  const usable: ProfileLook = { ...look };
  const skipped: SkippedSetting[] = [];
  if (look.theme && isCaseThemeId(look.theme) && !owned.includes(look.theme)) {
    delete usable.theme;
    skipped.push({ key: "theme", reason: `the ${THEMES[look.theme].name} theme isn’t in your inventory` });
  }
  if (look.artworkFrame && isUnlockableFrameId(look.artworkFrame) && !owned.includes(look.artworkFrame)) {
    delete usable.artworkFrame;
    skipped.push({ key: "artworkFrame", reason: `the ${ARTWORK_FRAMES[look.artworkFrame].name} frame isn’t in your inventory` });
  }
  return { look: usable, skipped };
}

/** Short, human summary chips for a profile card. */
export function lookSummary(look: ProfileLook): string[] {
  return [
    look.theme ? THEMES[look.theme].name : null,
    look.cardStyle ? `${CARD_STYLES[look.cardStyle].name} cards` : null,
    look.homeStyle ? (look.homeStyle === "flashy" ? "Flashy Home" : "Normal Home") : null,
    look.homeAmbient && look.homeAmbient !== "none" ? AMBIENT_SCENES[look.homeAmbient].name : null,
    look.motion ? `Motion: ${look.motion === "full" ? "full" : look.motion === "subtle" ? "subtle" : "off"}` : null,
    look.artworkFrame && look.artworkFrame !== "none" ? `${ARTWORK_FRAMES[look.artworkFrame].name} frame` : null,
    look.soundPack ? `${SOUND_PACKS[look.soundPack].name} sounds` : null,
  ].filter((item): item is string => Boolean(item));
}

export type AppearanceProfile = { id: string; name: string; look: ProfileLook; updatedAt: string };
