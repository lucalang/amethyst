import { SHORTCUT_ACTIONS } from "@/lib/preferences";
import { SHORTCUT_LABELS } from "@/lib/shortcuts";

export type SettingsArea = "Settings" | "Customization" | "Stats";
type SearchSetting = { label: string; target: string; keywords?: string; path?: string };
type SearchSection = {
  area: SettingsArea;
  section: string;
  path: string;
  keywords?: string;
  settings: readonly SearchSetting[];
};

export const SETTINGS_SEARCH_SECTIONS: readonly SearchSection[] = [
  {
    area: "Settings", section: "General", path: "/settings", keywords: "account security notifications", settings: [
      { label: "Slim Amethyst", target: "slim-mode-label-setting", keywords: "slim mode simple lighter hide arcade shop vault lab admin timeline version history focus" },
      { label: "Startup destination", target: "startup-label-setting", keywords: "opening home first page collection" },
      { label: "Time zone", target: "time-zone-label-setting", keywords: "timezone date day my day tasks midnight clock region" },
      { label: "Achievement celebrations", target: "achievement-notifications-label-setting", keywords: "notification popup confetti" },
      { label: "Sound effects", target: "sound-effects-label-setting", keywords: "audio sound mute volume sfx arcade shop tasks" },
  { label: "SFX Volume", target: "sfx-volume-label-setting", keywords: "audio sound volume loud quiet sfx level" },
      { label: "Sound pack", target: "sound-pack-label-setting", keywords: "audio sounds voice crystal typewriter 8-bit chiptune marimba interface" },
      { label: "Rare pull cutscenes", target: "pull-cutscenes-label-setting", keywords: "case lootbox animation effect secret prismatic exalted amethyst rarity skip" },
      { label: "New password", target: "password", path: "/settings/password", keywords: "change password security login sign in" },
      { label: "Confirm password", target: "confirm", path: "/settings/password", keywords: "change password repeat confirmation security" },
      { label: "Sign out", target: "security", keywords: "logout account device" },
    ],
  },
  {
    area: "Customization", section: "Profile", path: "/customization/profile", keywords: "account identity avatar badge title achievement vault", settings: [
      { label: "Display name", target: "displayName", keywords: "nickname greeting" },
      { label: "Picture", target: "settings-avatar-picture", keywords: "avatar photo image upload" },
      { label: "Avatar decoration", target: "settings-avatar-decoration", keywords: "border cosmetic achievement shop vault" },
      { label: "Profile badge", target: "settings-profile-badge", keywords: "emblem flair achievement vault" },
      { label: "Profile title", target: "settings-profile-title", keywords: "flair rank achievement vault" },
      { label: "Motto", target: "motto", keywords: "bio welcome tagline" },
    ],
  },
  {
    area: "Customization", section: "Themes", path: "/customization/themes", keywords: "color colour font style background corners", settings: [
      { label: "App theme", target: "theme", keywords: "light dark oled palette accent" },
    ],
  },
  {
    area: "Customization", section: "Artwork frames", path: "/customization/frames", keywords: "art cover border decoration", settings: [
      { label: "Artwork frame", target: "frame", keywords: "default portrait square animated" },
    ],
  },
  {
    area: "Customization", section: "Appearance", path: "/customization/appearance", keywords: "effects library layout", settings: [
      { label: "Animation intensity", target: "motion-label-setting", keywords: "motion animate reduced movement" },
      { label: "Opening animation", target: "intro-frequency-label-setting", keywords: "intro logo frequency replay startup" },
      { label: "Card shine", target: "shine-label-setting", keywords: "hover reflection light effect" },
      { label: "Special page designs", target: "special-pages-label-setting", keywords: "version history achievements trophy room chronometer vault admin sanctum 3d standard plain style" },
      { label: "Hover scaling", target: "hover-scale-label-setting", keywords: "zoom grow cover size" },
      { label: "Button shape", target: "button-shape-label-setting", keywords: "corners rounded square sharp radius buttons controls style" },
      { label: "Collections in the top bar", target: "collection-nav-label-setting", keywords: "dropdown switcher tabs navigation categories menu" },
      { label: "Library density", target: "density-label-setting", keywords: "compact comfortable cover spacing size" },
      { label: "Cover details", target: "pin-style-label-setting", keywords: "pins progress clean artwork" },
      { label: "Card information", target: "card-info-label-setting", keywords: "title labels tags progress metadata" },
      { label: "Card title", target: "cardTitle-switch", keywords: "information name cover text" },
      { label: "Card labels", target: "cardLabels-switch", keywords: "information tags cover" },
      { label: "Card progress", target: "cardProgress-switch", keywords: "information status cover" },
      { label: "Library card style", target: "card-style-label-setting", keywords: "cinema shelf snapshot polaroid classic arrangement cover layout gallery cards" },
    ],
  },
  {
    area: "Customization", section: "Navigation", path: "/customization/navigation", keywords: "favorites pins menu shortcuts dock", settings: [
      { label: "Pinned destinations", target: "favorites-label-setting", keywords: "favorites pin star quick links reorder top bar" },
      { label: "Bottom bar on phones", target: "mobile-nav-label-setting", keywords: "mobile phone dock tabs tab bar navigation" },
    ],
  },
  {
    area: "Customization", section: "Appearance profiles", path: "/customization/looks", keywords: "profiles presets looks save switch", settings: [
      { label: "Save your current look", target: "profile-name", keywords: "profile preset save name apply theme" },
    ],
  },
  {
    area: "Settings", section: "Editor", path: "/settings/editor", keywords: "notes writing text checklist", settings: [
      { label: "Writing font", target: "editor-font-label-setting", keywords: "typeface serif mono sans typography" },
      { label: "Text size", target: "editor-size-label-setting", keywords: "font larger smaller" },
      { label: "Line spacing", target: "editor-spacing-label-setting", keywords: "line height" },
      { label: "Document width", target: "editor-width-label-setting", keywords: "note wide narrow" },
      { label: "Heading colors", target: "heading-colors-label-setting", keywords: "colour h1 h2 h3 h4 h5 h6" },
      { label: "Completed tasks", target: "checklist-mode-label-setting", keywords: "checked checklist bottom in place" },
    ],
  },
  {
    area: "Settings", section: "Shortcuts", path: "/settings/shortcuts", keywords: "keyboard hotkeys keybindings", settings:
      SHORTCUT_ACTIONS.map((action) => ({ label: SHORTCUT_LABELS[action].title, target: `shortcut-${action}`, keywords: "keyboard shortcut rebind" })),
  },
  {
    area: "Settings", section: "Import and export", path: "/settings/data", keywords: "backup download upload json csv spreadsheet excel move data transfer", settings: [
      { label: "Export everything", target: "export", keywords: "backup download json" },
      { label: "Import a file", target: "import", keywords: "upload restore csv spreadsheet json" },
    ],
  },
  {
    area: "Settings", section: "Command palette", path: "/settings/command-palette", keywords: "search quick switcher ctrl k jump go to", settings: [
      { label: "What the palette shows", target: "palette-sources-heading", keywords: "results entries collections notes lists tasks commands recent" },
      { label: "Completed tasks in the palette", target: "palette-completed-tasks", keywords: "done finished to do hide" },
      { label: "Places in the palette", target: "palette-areas-heading", keywords: "pages arcade games shop wagers settings areas" },
    ],
  },
  {
    area: "Settings", section: "Collections", path: "/settings/collections", keywords: "library name description icon color banner layout order arrange default template create delete", settings: [],
  },
  {
    area: "Settings", section: "Templates", path: "/settings/templates", keywords: "starter workspace folders notes checklists create default", settings: [],
  },
  {
    area: "Settings", section: "Labels", path: "/settings/labels", keywords: "tags categories rename merge delete create", settings: [],
  },
  {
    area: "Stats", section: "User", path: "/stats/user", keywords: "my statistics totals progress entries completed tasks steps storage command palette time played slots coins games achievements", settings: [],
  },
  {
    area: "Stats", section: "Minigames", path: "/stats/minigames", keywords: "statistics lifetime 2048 merges score earned games played flutter pillars passed power-ups collected snake fruit runs arcade rounds most played game slots return tournament entries wagers", settings: [],
  },
  {
    area: "Stats", section: "Gambling", path: "/stats/gambling", keywords: "statistics casino coin slots spins towers floors cleared mines amethysts crash flights multipliers plinko balls risk rows coins dumped made net leaderboard most coins won", settings: [],
  },
  {
    area: "Stats", section: "Other", path: "/stats/other", keywords: "amethyst statistics totals platform storage coins economy circulation redemptions cosmetics cases quests lines of code languages largest file migrations components tests commits codebase", settings: [],
  },
  {
    area: "Settings", section: "Other", path: "/settings/other", keywords: "old versions archive legacy classic replay cutscenes pulls rarities preview", settings: [],
  },
  {
    area: "Settings", section: "Version history", path: "/version-history", keywords: "commits catalog historical demos milestones releases sha reset", settings: [],
  },
];

export const SETTINGS_SEARCH_ITEMS = SETTINGS_SEARCH_SECTIONS.flatMap(({ area, section, path, keywords, settings }) =>
  ([{ label: section, target: "settings-section-title", keywords }, ...settings] satisfies SearchSetting[]).map((setting: SearchSetting) => ({
    area,
    section,
    label: setting.label,
    href: `${setting.path ?? path}#${setting.target}`,
    target: setting.target,
    text: `${area} ${section} ${setting.label} ${setting.keywords ?? ""}`.toLowerCase(),
  })),
);

export type SettingsSearchItem = (typeof SETTINGS_SEARCH_ITEMS)[number];

export function searchSettings(query: string) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return SETTINGS_SEARCH_ITEMS
    .filter((item) => words.every((word) => item.text.includes(word)))
    .sort((first, second) => {
      const score = (item: SettingsSearchItem) => item.label.toLowerCase().includes(query.trim().toLowerCase()) ? 0 : 1;
      return score(first) - score(second);
    });
}