import * as z from "zod";
import { PALETTE_HIDDEN_IDS, type PaletteHiddenId } from "@/lib/palette";
import { ARTWORK_FRAME_IDS, DEFAULT_ARTWORK_FRAME, type ArtworkFrameId } from "@/lib/frames";
import { CUTSCENE_RARITIES, type CutsceneRarity } from "@/lib/rarities";
import { DEFAULT_SNAKE_SETUP, snakeSetupSchema, type SnakeSetup } from "@/lib/snake";
import { THEME_IDS, type ThemeId } from "@/lib/themes";
import { artworkUrl } from "@/lib/validation/entries";
import { ADMIN_GEM_IDS, DEFAULT_ADMIN_GEM, type AdminGemId } from "@/lib/admin-gems";
import { ADMIN_LOOK_IDS, DEFAULT_ADMIN_LOOK, type AdminLookId } from "@/lib/admin-looks";
import { DEFAULT_VAULT_LOOK, VAULT_LOOK_IDS, type VaultLookId } from "@/lib/vault-looks";
import { BUILTIN_VIEWER_PRESET_IDS, DEFAULT_VIEWER_PRESET, viewerLookSchema, type ViewerLook } from "@/lib/viewer-looks";
import { AMBIENT_SCENE_IDS, DEFAULT_AMBIENT_SCENE, type AmbientScene } from "@/lib/ambient-scenes";
import { CARD_STYLE_IDS, DEFAULT_CARD_STYLE, type CardStyle } from "@/lib/card-styles";
import { DEFAULT_HOME_WIDGETS, HOME_WIDGET_IDS, MAX_QUOTE_AUTHOR_LENGTH, MAX_QUOTE_LENGTH, normalizeHomeWidgets, type HomeQuote, type HomeWidget } from "@/lib/home-widgets";
import { DEFAULT_SOUND_PACK, SOUND_PACK_IDS, type SoundPackId } from "@/lib/sound-packs";

/** How pinned/progress details are shown on cover artwork. */
export const PIN_STYLES = ["current", "clean"] as const;
export type PinStyle = (typeof PIN_STYLES)[number];
export const DEFAULT_PIN_STYLE: PinStyle = "current";

export const isPinStyle = (value: unknown): value is PinStyle => PIN_STYLES.includes(value as PinStyle);

export const MOTION_LEVELS = ["off", "subtle", "full"] as const;
/** Corners of buttons and button-like controls: the original rounded look or a squarer one. Ids are stored. */
export const BUTTON_SHAPES = ["soft", "square"] as const;
export type ButtonShape = (typeof BUTTON_SHAPES)[number];
export const EDITOR_FONTS = ["sans", "serif", "mono", "system"] as const;
export const EDITOR_WIDTHS = ["narrow", "medium", "wide", "full"] as const;
export const LIBRARY_DENSITIES = ["comfortable", "compact", "large"] as const;
export const CHECKLIST_MODES = ["bottom", "collapse", "keep"] as const;
export const STARTUP_DESTINATIONS = ["home", "collection", "last"] as const;
/** How the top bar lists collections: a row of tabs or a single switcher dropdown. */
export const COLLECTION_NAV_STYLES = ["strip", "dropdown"] as const;
export type CollectionNavStyle = (typeof COLLECTION_NAV_STYLES)[number];
/** The phone bottom bar: the original collection tabs (Archive only) or a dock of favorites shown everywhere. */
export const MOBILE_NAV_STYLES = ["tabs", "dock"] as const;
export type MobileNavStyle = (typeof MOBILE_NAV_STYLES)[number];
/** Favorite destinations: "page:<id>" from lib/nav-pins or "collection:<uuid>". Unknown ids are skipped when shown. */
export const NAV_PIN_PATTERN = /^(?:page:[a-z0-9-]{1,40}|collection:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export const MAX_NAV_PINS = 8;
export const HEADING_LEVELS = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
export const SHORTCUT_ACTIONS = ["commandPalette", "quickCapture", "search", "newEntry", "newFile", "newChecklist", "newFolder", "toggleExplorer"] as const;
/** How often the opening animation plays on a fresh load of the app. */
export const INTRO_FREQUENCIES = ["every", "daily", "weekly", "never"] as const;
/** The Admin Dashboard's presentation: the standard page or the cinematic one. Ids are stored; never rename them. */
export const ADMIN_DASHBOARD_STYLES = ["standard", "flashy"] as const;
export type AdminDashboardStyle = (typeof ADMIN_DASHBOARD_STYLES)[number];

export type MotionLevel = (typeof MOTION_LEVELS)[number];
export type EditorFont = (typeof EDITOR_FONTS)[number];
export type EditorWidth = (typeof EDITOR_WIDTHS)[number];
export type LibraryDensity = (typeof LIBRARY_DENSITIES)[number];
export type ChecklistMode = (typeof CHECKLIST_MODES)[number];
export type StartupDestination = (typeof STARTUP_DESTINATIONS)[number];
export type HeadingLevel = (typeof HEADING_LEVELS)[number];
export type ShortcutAction = (typeof SHORTCUT_ACTIONS)[number];
export type IntroFrequency = (typeof INTRO_FREQUENCIES)[number];

export const HOVER_SCALE_RANGE = { min: 0, max: 12 } as const;
export const FONT_SIZE_RANGE = { min: 14, max: 22 } as const;
export const SFX_VOLUME_RANGE = { min: 0, max: 100, step: 5 } as const;
/** Line spacing in hundredths (175 = 1.75). */
export const LINE_SPACING_RANGE = { min: 130, max: 230, step: 5 } as const;

/** Modifiers in a fixed order, then one key; "" turns the shortcut off. */
export const SHORTCUT_PATTERN = /^(?:Mod\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Arrow(?:Up|Down|Left|Right)|Space|Enter|Backspace|Delete|Tab|Escape|Home|End|PageUp|PageDown|Insert|Plus|[^\s+A-Za-z0-9])$/u;

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a hex color like #b36dff.").transform((value) => value.toLowerCase());
const shortcut = z.string().max(40).refine((value) => value === "" || SHORTCUT_PATTERN.test(value), "Unsupported shortcut.");
const hasControls = (value: string) => [...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);

/** Home sections below the welcome header, in their default order. */
export const HOME_SECTION_IDS = ["featured", "widgets", "pinned", "tasks", "quickNotes", "collections", "recent", "myDay"] as const;
/** Sections that start hidden (opt-in) for accounts that never arranged Home. */
export const HIDDEN_BY_DEFAULT: readonly string[] = ["myDay"];
export type HomeSectionId = (typeof HOME_SECTION_IDS)[number];
export type HomeSection = { id: HomeSectionId; hidden: boolean };
/** Home presentations: the classic layout or the bold, animated "Flashy" one. Same content in both. */
export const HOME_STYLES = ["normal", "flashy"] as const;
export type HomeStyle = (typeof HOME_STYLES)[number];
/** Where the Flashy artwork wall takes its covers from. */
export const HOME_WALL_SOURCES = ["auto", "collections", "entries"] as const;
export type HomeWallSource = (typeof HOME_WALL_SOURCES)[number];
export const MAX_WALL_ENTRIES = 36;
/** Both lists are kept while switching source, so changing your mind loses nothing. */
export type HomeWall = { source: HomeWallSource; collections: string[]; entries: string[] };
export const MAX_GREETING_LENGTH = 80;
export const MAX_FEATURED_CAPTION_LENGTH = 120;

export type HomeFeatured = { kind: "entry"; entryId: string } | { kind: "image"; url: string; caption: string } | null;

/** Sections added later land after this neighbour in saved layouts instead of at the end. */
const INSERT_AFTER: Partial<Record<HomeSectionId, HomeSectionId>> = { quickNotes: "tasks", widgets: "featured" };

/** Known sections once each, in the saved order; sections added later are inserted or appended. */
function normalizeHomeSections(list: { id: string; hidden: boolean }[]): HomeSection[] {
  const seen = new Set<string>();
  const sections: HomeSection[] = [];
  for (const item of list) {
    if (seen.has(item.id) || !HOME_SECTION_IDS.includes(item.id as HomeSectionId)) continue;
    seen.add(item.id);
    sections.push({ id: item.id as HomeSectionId, hidden: item.hidden });
  }
  for (const id of HOME_SECTION_IDS) {
    if (seen.has(id)) continue;
    const section = { id, hidden: HIDDEN_BY_DEFAULT.includes(id) };
    const anchor = sections.findIndex((item) => item.id === INSERT_AFTER[id]);
    if (anchor >= 0) sections.splice(anchor + 1, 0, section);
    else sections.push(section);
  }
  return sections;
}

export const DEFAULT_SETTINGS = {
  theme: "amethyst" as ThemeId,
  motion: "full" as MotionLevel,
  /** Slim Amethyst: hides the feature-heavy areas listed in lib/slim.ts. Off keeps the whole app. */
  slimMode: false,
  introFrequency: "daily" as IntroFrequency,
  cardShine: true,
  buttonShape: "soft" as ButtonShape,
  /** Bespoke designs for Version History, Achievements, the Vault and Admin; off uses the standard page layout. */
  specialPages: true,
  hoverScale: 5,
  editorFont: "sans" as EditorFont,
  editorFontSize: 16,
  editorLineSpacing: 175,
  editorWidth: "medium" as EditorWidth,
  headingColors: { h1: "#dccfff", h2: "#b36dff", h3: "#e24fd9", h4: "#ff7fae", h5: "#c6b9e8", h6: "#a39bbd" } as Record<HeadingLevel, string>,
  libraryDensity: "comfortable" as LibraryDensity,
  collectionNav: "strip" as CollectionNavStyle,
  checklistMode: "bottom" as ChecklistMode,
  startup: "home" as StartupDestination,
  startupCollectionId: null as string | null,
  /** IANA zone that decides when a new day (My Day, due dates) starts; "" follows the device. */
  timeZone: "",
  shortcuts: {
    commandPalette: "Mod+K",
    quickCapture: "Alt+Q",
    search: "/",
    newEntry: "Alt+Shift+N",
    newFile: "Alt+N",
    newChecklist: "Alt+C",
    newFolder: "Alt+Shift+F",
    toggleExplorer: "Alt+E",
  } as Record<ShortcutAction, string>,
  /** Library card details (separate from the pinned-entry presentation, which is `pinStyle`). */
  cardTitle: true,
  cardLabels: false,
  cardProgress: true,
  homeSections: HOME_SECTION_IDS.map((id) => ({ id, hidden: HIDDEN_BY_DEFAULT.includes(id) })) as HomeSection[],
  /** "" keeps the built-in welcome. */
  homeGreeting: "",
  homeFeatured: null as HomeFeatured,
  homeStyle: "normal" as HomeStyle,
  homeWall: { source: "auto", collections: [], entries: [] } as HomeWall,
  /** Order and visibility of the cards in Home's Widgets section. */
  homeWidgets: DEFAULT_HOME_WIDGETS as HomeWidget[],
  /** The Personal quote widget; an empty text hides it. */
  homeQuote: { text: "", author: "" } as HomeQuote,
  /** An optional animated background behind Home. */
  homeAmbient: DEFAULT_AMBIENT_SCENE as AmbientScene,
  /** How gallery cards arrange cover, title, progress and details (independent of density and card details). */
  cardStyle: DEFAULT_CARD_STYLE as CardStyle,
  /** The voice of interface sounds (to-dos, shop, cases); Arcade games keep their own. */
  soundPack: DEFAULT_SOUND_PACK as SoundPackId,
  /** Favorite destinations in the user's order, shown in the top bar's Favorites and the phone dock. */
  navPins: [] as string[],
  /** Parts of the command palette the person turned off (sources and app areas). */
  paletteHidden: [] as PaletteHiddenId[],
  /** Completed To Do tasks appear in palette results. */
  paletteCompletedTasks: false,
  mobileNav: "tabs" as MobileNavStyle,
  /** Decoration around artwork in Showcase and the artwork viewer (independent of the theme). */
  artworkFrame: DEFAULT_ARTWORK_FRAME as ArtworkFrameId,
  /** Sound effects in Arcade games (audio only starts after the player interacts). */
  arcadeSound: true,
  /** Loudness of every sound effect, in percent. */
  sfxVolume: 100,
  /** Snake's last chosen mode, fruit, fruit amount and board size. */
  arcadeSnake: DEFAULT_SNAKE_SETUP as SnakeSetup,
  achievementNotifications: true,
  /** Case pulls of these rarities play their cutscene. */
  pullCutscenes: [...CUTSCENE_RARITIES] as CutsceneRarity[],
  /** The 3D Showcase preset: a built-in id or the id of one of the account's saved presets. */
  viewerPreset: DEFAULT_VIEWER_PRESET as string,
  /** Unsaved adjustments on top of the preset; null = the preset exactly. */
  viewerTweaks: null as ViewerLook | null,
  /** The Vault's colour scheme, switched from the chamber itself. */
  vaultLook: DEFAULT_VAULT_LOOK as VaultLookId,
  /** The Admin panel's colours, switched from its header (separate from the Vault's). */
  adminLook: DEFAULT_ADMIN_LOOK as AdminLookId,
  /** The Admin Dashboard's design, switched from the dashboard itself. Presentation only. */
  adminDashboardStyle: "standard" as AdminDashboardStyle,
  /** The gem that lights the dashboard's Flashy design, chosen in its rail. */
  adminDashboardGem: DEFAULT_ADMIN_GEM as AdminGemId,
};
export type Settings = typeof DEFAULT_SETTINGS;

/**
 * Saved shortcuts, with actions added after they were saved filled in from the defaults.
 * A new default that is already taken by another action starts unassigned instead.
 */
function completeShortcuts(saved: Partial<Record<ShortcutAction, string>>): Record<ShortcutAction, string> {
  const used = new Set(Object.values(saved).filter(Boolean));
  const complete = {} as Record<ShortcutAction, string>;
  for (const action of SHORTCUT_ACTIONS) {
    const value = saved[action];
    if (value !== undefined) complete[action] = value;
    else {
      const fallback = DEFAULT_SETTINGS.shortcuts[action];
      complete[action] = used.has(fallback) ? "" : fallback;
      if (complete[action]) used.add(fallback);
    }
  }
  return complete;
}

const settingFields = {
  theme: z.enum(THEME_IDS),
  motion: z.enum(MOTION_LEVELS),
  slimMode: z.boolean(),
  introFrequency: z.enum(INTRO_FREQUENCIES),
  cardShine: z.boolean(),
  buttonShape: z.enum(BUTTON_SHAPES),
  specialPages: z.boolean(),
  hoverScale: z.number().int().min(HOVER_SCALE_RANGE.min).max(HOVER_SCALE_RANGE.max),
  editorFont: z.enum(EDITOR_FONTS),
  editorFontSize: z.number().int().min(FONT_SIZE_RANGE.min).max(FONT_SIZE_RANGE.max),
  editorLineSpacing: z.number().int().min(LINE_SPACING_RANGE.min).max(LINE_SPACING_RANGE.max),
  editorWidth: z.enum(EDITOR_WIDTHS),
  headingColors: z.object(Object.fromEntries(HEADING_LEVELS.map((level) => [level, hexColor])) as Record<HeadingLevel, typeof hexColor>).strict(),
  libraryDensity: z.enum(LIBRARY_DENSITIES),
  collectionNav: z.enum(COLLECTION_NAV_STYLES),
  checklistMode: z.enum(CHECKLIST_MODES),
  startup: z.enum(STARTUP_DESTINATIONS),
  startupCollectionId: z.uuid().nullable(),
  timeZone: z
    .string()
    .max(64)
    .refine((value) => {
      if (value === "") return true;
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, "Choose a known time zone."),
  shortcuts: z
    .object(Object.fromEntries(SHORTCUT_ACTIONS.map((action) => [action, shortcut.optional()])) as Record<ShortcutAction, z.ZodOptional<typeof shortcut>>)
    .strict()
    .transform(completeShortcuts)
    .refine((value) => {
      const used = Object.values(value).filter(Boolean);
      return new Set(used).size === used.length;
    }, "Two actions cannot share a shortcut."),
  cardTitle: z.boolean(),
  cardLabels: z.boolean(),
  cardProgress: z.boolean(),
  homeSections: z
    .array(z.object({ id: z.string().max(40), hidden: z.boolean() }).strict())
    .max(40)
    .transform(normalizeHomeSections),
  homeGreeting: z
    .string()
    .trim()
    .max(MAX_GREETING_LENGTH, `Greetings can be at most ${MAX_GREETING_LENGTH} characters.`)
    .refine((value) => !hasControls(value), "Greetings cannot contain line breaks or control characters."),
  homeFeatured: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("entry"), entryId: z.uuid() }).strict(),
      z
        .object({
          kind: z.literal("image"),
          url: artworkUrl.pipe(z.string({ error: "Add an image link or upload an image." })),
          caption: z
            .string()
            .trim()
            .max(MAX_FEATURED_CAPTION_LENGTH, `Captions can be at most ${MAX_FEATURED_CAPTION_LENGTH} characters.`)
            .refine((value) => !hasControls(value), "Captions cannot contain line breaks or control characters."),
        })
        .strict(),
    ])
    .nullable(),
  homeStyle: z.enum(HOME_STYLES),
  homeWall: z
    .object({
      source: z.enum(HOME_WALL_SOURCES),
      collections: z.array(z.uuid()).max(200).transform((ids) => [...new Set(ids)]),
      entries: z
        .array(z.uuid())
        .max(MAX_WALL_ENTRIES, `The wall holds at most ${MAX_WALL_ENTRIES} entries.`)
        .transform((ids) => [...new Set(ids)]),
    })
    .strict(),
  homeWidgets: z
    .array(z.object({ id: z.string().max(40), hidden: z.boolean() }).strict())
    .max(HOME_WIDGET_IDS.length * 4)
    .transform(normalizeHomeWidgets),
  homeQuote: z
    .object({
      text: z
        .string()
        .trim()
        .max(MAX_QUOTE_LENGTH, `Quotes can be at most ${MAX_QUOTE_LENGTH} characters.`)
        .refine((value) => ![...value].some((char) => char.charCodeAt(0) === 127 || (char.charCodeAt(0) < 32 && char !== "\n")), "Quotes cannot contain control characters."),
      author: z
        .string()
        .trim()
        .max(MAX_QUOTE_AUTHOR_LENGTH, `Names can be at most ${MAX_QUOTE_AUTHOR_LENGTH} characters.`)
        .refine((value) => !hasControls(value), "Names cannot contain line breaks or control characters."),
    })
    .strict(),
  homeAmbient: z.enum(AMBIENT_SCENE_IDS),
  cardStyle: z.enum(CARD_STYLE_IDS),
  soundPack: z.enum(SOUND_PACK_IDS),
  navPins: z
    .array(z.string().regex(NAV_PIN_PATTERN))
    .max(MAX_NAV_PINS, `You can pin up to ${MAX_NAV_PINS} favorites.`)
    .transform((ids) => [...new Set(ids)]),
  paletteHidden: z
    .array(z.enum(PALETTE_HIDDEN_IDS as [PaletteHiddenId, ...PaletteHiddenId[]]))
    .max(PALETTE_HIDDEN_IDS.length)
    .transform((ids) => [...new Set(ids)]),
  paletteCompletedTasks: z.boolean(),
  mobileNav: z.enum(MOBILE_NAV_STYLES),
  artworkFrame: z.enum(ARTWORK_FRAME_IDS),
  arcadeSound: z.boolean(),
  sfxVolume: z.number().int().min(SFX_VOLUME_RANGE.min).max(SFX_VOLUME_RANGE.max),
  arcadeSnake: snakeSetupSchema,
  achievementNotifications: z.boolean(),
  pullCutscenes: z.array(z.enum(CUTSCENE_RARITIES)).max(CUTSCENE_RARITIES.length).transform((ids) => [...new Set(ids)]),
  viewerPreset: z.union([z.enum(BUILTIN_VIEWER_PRESET_IDS), z.uuid()]),
  viewerTweaks: viewerLookSchema.nullable(),
  vaultLook: z.enum(VAULT_LOOK_IDS),
  adminLook: z.enum(ADMIN_LOOK_IDS),
  adminDashboardStyle: z.enum(ADMIN_DASHBOARD_STYLES),
  adminDashboardGem: z.enum(ADMIN_GEM_IDS),
} satisfies { [K in keyof Settings]: z.ZodType };

/** Any subset of settings; nested groups (heading colors, shortcuts) are replaced whole. */
export const settingsPatchSchema = z.object(settingFields).partial().strict();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

/** Stored settings with each invalid or missing field falling back to its default. */
export function readSettings(raw: unknown): Settings {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const settings = structuredClone(DEFAULT_SETTINGS);
  for (const key of Object.keys(settingFields) as (keyof Settings)[]) {
    const parsed = settingFields[key].safeParse(source[key]);
    if (parsed.success) (settings as Record<string, unknown>)[key] = parsed.data;
  }
  return settings;
}

/** Account-level preferences: pin style and intro date are columns, everything else lives in `settings`. */
export const preferencesSchema = z
  .object({
    pinStyle: z.enum(PIN_STYLES).optional(),
    introSeenOn: z.iso.date().optional(),
    settings: settingsPatchSchema.refine((value) => Object.keys(value).length > 0, "Nothing to update.").optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update.");

export type Preferences = Settings & { pinStyle: PinStyle };

export const DEFAULT_PREFERENCES: Preferences = { ...DEFAULT_SETTINGS, pinStyle: DEFAULT_PIN_STYLE };
export type PreferenceKey = keyof Preferences;

/** Whether a preference still has its default value (deep comparison for nested settings). */
export function isDefaultPreference(preferences: Preferences, key: PreferenceKey): boolean {
  return JSON.stringify(preferences[key]) === JSON.stringify(DEFAULT_PREFERENCES[key]);
}

/** The request body that puts the given preferences back to their defaults. */
export function resetBody(keys: readonly PreferenceKey[]) {
  const settings: Record<string, unknown> = {};
  for (const key of keys) if (key !== "pinStyle") settings[key] = structuredClone(DEFAULT_SETTINGS[key]);
  return {
    ...(keys.includes("pinStyle") ? { pinStyle: DEFAULT_PIN_STYLE } : {}),
    ...(Object.keys(settings).length > 0 ? { settings } : {}),
  };
}
