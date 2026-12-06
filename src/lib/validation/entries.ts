import * as z from "zod";
import { isUploadedImagePath } from "@/lib/attachments";
import { COVER_SHAPES } from "@/lib/cover-shape";
import { ARTWORK_FRAME_IDS } from "@/lib/frames";
import { progressLabelSchema } from "@/lib/progress/label";
import { THEME_IDS } from "@/lib/themes";
import { IMAGE_URL_MESSAGES, checkImageUrl } from "./image-url";

export const ENTRY_KINDS = ["anime", "game", "custom"] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const ENTRY_KIND_LABELS: Record<EntryKind, string> = {
  anime: "Anime",
  game: "Game",
  custom: "Custom",
};

export const artworkUrl = z
  .string()
  .trim()
  .max(2048, "Image addresses can be at most 2048 characters.")
  .superRefine((value, ctx) => {
    if (value === "" || isUploadedImagePath(value)) return;
    const checked = checkImageUrl(value);
    if (!checked.ok) ctx.addIssue({ code: "custom", message: IMAGE_URL_MESSAGES[checked.problem] });
  })
  .transform((value) => (value === "" ? null : value));

export const entryPatchSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required.").max(300).optional(),
    coverUrl: artworkUrl.nullable().optional(),
    coverShape: z.enum(COVER_SHAPES).optional(),
    bannerUrl: artworkUrl.nullable().optional(),
    progressLabel: progressLabelSchema.nullable().optional(),
    platform: z.string().trim().max(80).nullable().optional(),
    /** null follows the account default frame; "none" keeps this entry unframed. */
    frame: z.enum(ARTWORK_FRAME_IDS).nullable().optional(),
    workspace_theme: z.enum(THEME_IDS).nullable().optional(),
    /** Optional release day (YYYY-MM-DD) for Home's Upcoming releases; "" or null clears it. */
    releaseDate: z
      .union([z.literal(""), z.iso.date("Use a date like 2027-03-14.")])
      .nullable()
      .optional()
      .transform((value) => (value === "" ? null : value))
      .refine((value) => !value || (value >= "1800-01-01" && value <= "2200-12-31"), "Choose a date between 1800 and 2200."),
    collectionId: z.uuid().optional(),
    /** Only apply while the entry is still in this collection (undoing a move must not undo a later one). */
    expectedCollectionId: z.uuid().optional(),
    expectedVersion: z.number().int().positive().optional(),
  })
  .strict();

export const newEntrySchema = z.object({
  collectionId: z.uuid(),
  title: z.string().trim().min(1, "Title is required.").max(300),
  platform: z.string().trim().max(80).optional().transform((value) => value || null),
  coverUrl: artworkUrl.optional().transform((value) => value ?? null),
  coverShape: z.enum(COVER_SHAPES).default("portrait"),
  bannerUrl: artworkUrl.optional().transform((value) => value ?? null),
  progressLabel: progressLabelSchema.optional().transform((value) => value ?? null),
  /** The picker's "default" (or nothing) means inherit the account frame. */
  frame: z
    .enum(["default", ...ARTWORK_FRAME_IDS])
    .optional()
    .transform((value) => (!value || value === "default" ? null : value)),
});

export const MAX_BULK_ENTRIES = 500;

const bulkIds = z.array(z.uuid()).min(1, "Select at least one entry.").max(MAX_BULK_ENTRIES, `Select at most ${MAX_BULK_ENTRIES} entries at a time.`);

/** One change to many entries of the library (bulk actions). */
export const bulkEntriesSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("move"),
    entryIds: bulkIds,
    collectionId: z.uuid(),
    /** Only entries still in this collection move (undo must not revert a later move). */
    expectedCollectionId: z.uuid().optional(),
  }).strict(),
  z.object({ action: z.enum(["addLabel", "removeLabel"]), entryIds: bulkIds, labelId: z.uuid() }).strict(),
  z.object({ action: z.enum(["pin", "unpin", "delete"]), entryIds: bulkIds }).strict(),
]);
export type BulkEntriesInput = z.infer<typeof bulkEntriesSchema>;
