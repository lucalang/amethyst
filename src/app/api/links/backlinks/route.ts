import { z } from "zod";
import { loadBacklinks } from "@/lib/data/note-links";
import { apiError, jsonResponse, requireApiUser } from "@/lib/http";

const querySchema = z.object({ kind: z.enum(["note", "quick_note", "entry"]), id: z.uuid() });

/** Notes linking to a note (`kind=note`), quick note or entry. */
export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({ kind: params.get("kind"), id: params.get("id") });
  if (!parsed.success) return apiError(422, "invalid_input", "Unknown note or entry.");
  try {
    const result = await loadBacklinks(ctx, parsed.data);
    return result ? jsonResponse(result) : apiError(404, "not_found", "That note or entry no longer exists.");
  } catch {
    return apiError(500, "server_error", "Could not load backlinks.");
  }
}
