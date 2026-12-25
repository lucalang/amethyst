import type { StackerArt } from "./stacker-medium";
import { pencilArt } from "./stacker-pencil";
import { posterArt } from "./stacker-poster";
import { toonArt } from "./stacker-toon";
import { voxelArt } from "./stacker-voxel";
import { woodArt } from "./stacker-wood";

export type { StackerArt, StyledSlab } from "./stacker-medium";

/** Tower Stacker's art styles, keyed by the shop's item slugs. */
export const STACKER_STYLES: Record<"voxel" | "toon" | "papercraft" | "low-poly" | "hologram", StackerArt> = {
  papercraft: pencilArt,
  "low-poly": woodArt,
  hologram: posterArt,
  toon: toonArt,
  voxel: voxelArt,
};
