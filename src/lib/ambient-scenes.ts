/**
 * Optional Home backgrounds. Ids are stored; never rename them. Each scene is pure CSS (a few
 * layered gradients animated with transforms/opacity only), pauses when motion is off and sits
 * behind a scrim so text keeps its contrast. A new scene needs an entry here and its CSS in
 * components/home/ambient-scene.css.
 */
export const AMBIENT_SCENE_IDS = ["none", "rain", "starfield", "aurora"] as const;
export type AmbientScene = (typeof AMBIENT_SCENE_IDS)[number];
export const DEFAULT_AMBIENT_SCENE: AmbientScene = "none";

export const AMBIENT_SCENES: Record<AmbientScene, { name: string; description: string }> = {
  none: { name: "None", description: "Home's usual backdrop." },
  rain: { name: "Rainy window", description: "Streaks of rain on dark glass with soft city light behind it." },
  starfield: { name: "Starfield", description: "Slowly drifting stars with a faint twinkle." },
  aurora: { name: "Aurora", description: "Ribbons of light that sway in your theme's colors." },
};
