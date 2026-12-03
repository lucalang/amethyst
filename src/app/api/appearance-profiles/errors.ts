import { apiError, dbError } from "@/lib/http";
import { MAX_APPEARANCE_PROFILES } from "@/lib/appearance-profiles";

/** Friendly messages for a duplicate name and the per-account profile limit. */
export function profileError(error: { code?: string; message: string }) {
  if (error.code === "23505") return apiError(409, "conflict", "You already have a profile with that name.");
  if (error.code === "P0001") return apiError(422, "rejected", `You can save up to ${MAX_APPEARANCE_PROFILES} profiles. Delete one to make room.`);
  return dbError(error);
}
