/**
 * What a historical version changed, and therefore what its demo focuses on.
 *
 * - `app`: the change reaches across the app, so the broader app is the demo.
 * - `feature`: one feature changed (The Lab, The Tour…); the demo opens only that feature.
 * - `arcade`: several Arcade games changed; the demo offers just those games.
 * - `game`: one minigame changed; the demo opens straight into it.
 *
 * Versions that change several areas list them all in `areas`; anything that cannot be
 * reproduced safely in a demo is spelled out in `limitations` instead of being faked.
 */
export type VersionScopeKind = "app" | "feature" | "arcade" | "game";

export type VersionScope = {
  kind: VersionScopeKind;
  /** Short name of what the demo opens, e.g. "Snake" or "The Lab". */
  label: string;
  /** The areas this version changed, in the words a visitor would recognise. */
  areas: readonly string[];
  /** Parts of the version that the demo leaves out, and why. */
  limitations?: readonly string[];
};

export const SCOPE_KIND_LABELS: Readonly<Record<VersionScopeKind, string>> = {
  app: "Whole app",
  feature: "Feature",
  arcade: "Arcade games",
  game: "Single game",
};

/** Applies to every focused Arcade demo: the account-backed economy never runs in a demo. */
export const ARCADE_DEMO_LIMITATION =
  "Coins, streaks, leaderboards and achievements need a real account, so they stay off. Personal bests are kept only in this browser.";
