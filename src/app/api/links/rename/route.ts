import { z } from "zod";
import { updateLinksAfterRename } from "@/lib/data/note-links";
import { apiError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { MAX_LINK_NAME } from "@/lib/note-links";

const bodySchema = z.object({ kind: z.enum(["note", "quick_note", "entry"]), id: z.uuid(), from: z.string().trim().min(1).max(MAX_LINK_NAME), dryRun: z.boolean().default(false) }).strict();

/** After renaming a note, quick note or entry, update the links that used its old name (`dryRun`: only count the notes). */
export async function POST(request: Request) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const parsed = await parseJson(request, bodySchema);
  if ("response" in parsed) return parsed.response;
  try {
    const result = await updateLinksAfterRename(ctx, parsed.data, parsed.data.from, parsed.data.dryRun);
    return result ? jsonResponse(result) : apiError(404, "not_found", "That note or entry no longer exists.");
  } catch {
    return apiError(500, "server_error", "Could not update the links.");
  }
}
