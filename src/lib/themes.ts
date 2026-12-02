import type { HeadingLevel } from "@/lib/preferences";

/**
 * App themes. The colors, fonts and shapes live in `globals.css` (one block per theme,
 * keyed by `data-app-theme` on the app shell and `data-theme-preview` for previews);
 * this file holds what the app needs in TypeScript: names, descriptions and the
 * heading palette used when the account has not picked its own heading colors.
 */
export const THEME_IDS = ["amethyst", "rose-noir", "paper", "terminal", "arcade", "ocean", "crimson", "sakura", "oled", "mint", "higanbana", "koi-bridge", "petal-diary", "spring-sonata", "sabbath-neon", "chrome-runner", "menacing-gold", "hell-butterfly", "quintet-bloom", "snow-glam", "parchment-atlas", "gilded-observatory", "cathedral-dawn", "thornrose"] as const;
export type ThemeId = (typeof THEME_IDS)[number];
/** Themes won from cases: they match `cosmetic_items` rows of kind 'theme' and need owning. Every other theme is free. */
export const CASE_THEME_IDS = ["parchment-atlas", "gilded-observatory", "cathedral-dawn", "thornrose"] as const satisfies readonly ThemeId[];
export type CaseThemeId = (typeof CASE_THEME_IDS)[number];
export const isCaseThemeId = (value: unknown): value is CaseThemeId => CASE_THEME_IDS.includes(value as CaseThemeId);
/** Themes this account can pick: the free ones plus the case themes it owns, in catalogue order. */
export const availableThemes = (owned: readonly string[]): ThemeId[] => THEME_IDS.filter((id) => !isCaseThemeId(id) || owned.includes(id));

export type ThemeInfo = {
  name: string;
  description: string;
  mode: "dark" | "light";
  headings: Record<HeadingLevel, string>;
};

export const THEMES: Record<ThemeId, ThemeInfo> = {
  amethyst: {
    name: "Amethyst",
    description: "The original: pitch black, amethyst accents and a touch of rose.",
    mode: "dark",
    headings: { h1: "#dccfff", h2: "#b36dff", h3: "#e24fd9", h4: "#ff7fae", h5: "#c6b9e8", h6: "#a39bbd" },
  },
  "rose-noir": {
    name: "Rose Noir",
    description: "Velvet darkness with rose and champagne gold, and elegant serif headings.",
    mode: "dark",
    headings: { h1: "#ffe1e8", h2: "#f0789a", h3: "#e6b673", h4: "#ff9fb5", h5: "#d9c2c8", h6: "#a8939a" },
  },
  paper: {
    name: "Paper & Ink",
    description: "A light, warm paper page with deep ink-blue accents and bookish headings.",
    mode: "light",
    headings: { h1: "#1c1712", h2: "#2f4f8f", h3: "#9a3b26", h4: "#4f6b3a", h5: "#5f5649", h6: "#6f6455" },
  },
  terminal: {
    name: "Retro Terminal",
    description: "Phosphor green on a dark CRT, monospaced text, square corners and faint scanlines.",
    mode: "dark",
    headings: { h1: "#eafff0", h2: "#4dff8f", h3: "#ffb000", h4: "#7fffd4", h5: "#a8d8b5", h6: "#7fa98b" },
  },
  arcade: {
    name: "Neon Arcade",
    description: "Midnight grid, hot magenta and cyan neon, and pixel-font headings.",
    mode: "dark",
    headings: { h1: "#fff6c2", h2: "#ff3fd2", h3: "#22e5ff", h4: "#ffe14d", h5: "#c7bfff", h6: "#9a92c8" },
  },
  ocean: {
    name: "Ocean Glass",
    description: "Deep-sea navy, frosted glass surfaces, aqua light and a warm coral highlight.",
    mode: "dark",
    headings: { h1: "#e2f8fc", h2: "#4fd6ec", h3: "#ff9a85", h4: "#8be8c9", h5: "#a9c6d2", h6: "#7d9aa6" },
  },
  crimson: {
    name: "Crimson Night",
    description: "Near-black with a red glow, vivid crimson accents and cool steel highlights.",
    mode: "dark",
    headings: { h1: "#ffe9ea", h2: "#ff5a67", h3: "#b9c4d9", h4: "#ff9f7a", h5: "#d2c2c4", h6: "#9e8f91" },
  },
  sakura: {
    name: "Soft Sakura",
    description: "A pale blossom-pink page, cherry accents, a leafy green and graceful serif headings.",
    mode: "light",
    headings: { h1: "#3a1a26", h2: "#b8336a", h3: "#4d7a45", h4: "#8e4fb0", h5: "#6b5560", h6: "#7d6a72" },
  },
  oled: {
    name: "Monochrome OLED",
    description: "True black, crisp white and quiet greys. No color, maximum contrast.",
    mode: "dark",
    headings: { h1: "#ffffff", h2: "#e6e6e6", h3: "#c4c4c4", h4: "#a8a8a8", h5: "#959595", h6: "#808080" },
  },
  mint: {
    name: "Mint Paper",
    description: "Cool mint paper, deep green ink and a plum accent, fresh and calm.",
    mode: "light",
    headings: { h1: "#10261e", h2: "#1d6b52", h3: "#8a3f6b", h4: "#2d5f8a", h5: "#4e5f58", h6: "#64736c" },
  },
  higanbana: {
    name: "Higanbana",
    description: "Charcoal night, spider-lily red, bone-white stitching and literary serif headings. Inspired by: Tokyo Ghoul.",
    mode: "dark",
    headings: { h1: "#f6ebe6", h2: "#f0414e", h3: "#ddd3c9", h4: "#ff8f86", h5: "#c9b8b3", h6: "#988a86" },
  },
  "koi-bridge": {
    name: "Koi Bridge",
    description: "Pale river water, koi orange and slate ink, with ripples and a koi drifting by. Inspired by: A Silent Voice.",
    mode: "light",
    headings: { h1: "#1b2a33", h2: "#c4501f", h3: "#1f6f78", h4: "#8a5a2e", h5: "#4a5d63", h6: "#66777c" },
  },
  "petal-diary": {
    name: "Petal Diary",
    description: "Warm diary paper with faint ruled lines, cherry-red ink, sky blue and handwritten headings. Inspired by: I Want to Eat Your Pancreas.",
    mode: "light",
    headings: { h1: "#341e1c", h2: "#b3263e", h3: "#2f6fa8", h4: "#c25b74", h5: "#6b5650", h6: "#85706a" },
  },
  "spring-sonata": {
    name: "Spring Sonata",
    description: "Ivory and piano black, sky-blue accents, blossom pink and a faint music staff. Inspired by: Your Lie in April.",
    mode: "light",
    headings: { h1: "#161820", h2: "#2b6cb0", h3: "#c2477a", h4: "#3f7d5a", h5: "#575a66", h6: "#707380" },
  },
  "sabbath-neon": {
    name: "Sabbath Neon",
    description: "Black-violet night, hot pink and acid teal, blood red and rough brush headings. Inspired by: Devilman Crybaby.",
    mode: "dark",
    headings: { h1: "#fbeefe", h2: "#ff2e88", h3: "#19e3c8", h4: "#ff4d4d", h5: "#c9b6d4", h6: "#9a88a6" },
  },
  "chrome-runner": {
    name: "Chrome Runner",
    description: "Blue-black city night, signal yellow, cyan and magenta, with bold block headings. Inspired by: Cyberpunk: Edgerunners.",
    mode: "dark",
    headings: { h1: "#f4fbff", h2: "#f5e112", h3: "#22d3ee", h4: "#ff4fd8", h5: "#a9bccf", h6: "#7d8ea3" },
  },
  "menacing-gold": {
    name: "Menacing Gold",
    description: "Royal purple, Art Deco gold rays and teal, with dramatic serif headings. Inspired by: JoJo's Bizarre Adventure.",
    mode: "dark",
    headings: { h1: "#fff6dc", h2: "#e5b53a", h3: "#2ec4b6", h4: "#e07be0", h5: "#c9b8dc", h6: "#9a88b0" },
  },
  "hell-butterfly": {
    name: "Hell Butterfly",
    description: "Ink black and paper white with flame orange and a dark butterfly in the corner. Inspired by: Bleach.",
    mode: "dark",
    headings: { h1: "#ffffff", h2: "#ff7a1a", h3: "#e9e4da", h4: "#ffb067", h5: "#bdb7ae", h6: "#8f8a83" },
  },
  "quintet-bloom": {
    name: "Quintet Bloom",
    description: "Blush white with five sweet accent colors and soft rounded headings. Inspired by: The Quintessential Quintuplets.",
    mode: "light",
    headings: { h1: "#3a2030", h2: "#c2386f", h3: "#2f7f8f", h4: "#3d72b8", h5: "#3d8a4f", h6: "#9a6410" },
  },
  "snow-glam": {
    name: "Snow Glam",
    description: "Ice white and glacier blue with hot pink, lavender and drifting snowflakes. Inspired by: Hokkaido Gals Are Super Adorable!",
    mode: "light",
    headings: { h1: "#1a243a", h2: "#d81b72", h3: "#2f78b7", h4: "#6a4fc4", h5: "#4f5d75", h6: "#6a778c" },
  },
  "parchment-atlas": {
    name: "Parchment Atlas",
    description: "Aged star-chart parchment, brass and deep navy ink, with faint constellation lines and engraved headings. From the Star Case.",
    mode: "light",
    headings: { h1: "#1b2440", h2: "#9a6a12", h3: "#2c4a8a", h4: "#7a3e1c", h5: "#5a5448", h6: "#7a7262" },
  },
  "gilded-observatory": {
    name: "Gilded Observatory",
    description: "Midnight blue sky, polished brass and starlight, with orbit rings turning behind the page. From the Star Case.",
    mode: "dark",
    headings: { h1: "#fff4d6", h2: "#e8b84a", h3: "#8fb8ff", h4: "#f5d38a", h5: "#b9c2dc", h6: "#8a93ad" },
  },
  "cathedral-dawn": {
    name: "Cathedral Dawn",
    description: "Pale limestone lit through rose glass, with deep wine, gold leaf and a faint tracery pattern. From the Rose Case.",
    mode: "light",
    headings: { h1: "#2a1420", h2: "#9f1239", h3: "#8a6414", h4: "#3f5a8a", h5: "#5e5054", h6: "#7d6f72" },
  },
  thornrose: {
    name: "Thornrose",
    description: "Black velvet and wine, gilded thorns and rose petals, with candlelit gold and gothic headings. From the Rose Case.",
    mode: "dark",
    headings: { h1: "#ffe4ea", h2: "#f43f6e", h3: "#e8b84a", h4: "#fda4af", h5: "#d1bcc2", h6: "#9c878d" },
  },
};
