import { loadLinkTargets } from "@/lib/data/note-links";
import { apiError, jsonResponse, requireApiUser } from "@/lib/http";

/** What [[links]] can point to besides an entry's own notes: quick notes and entries. */
export async function GET() {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  try {
    return jsonResponse({ targets: await loadLinkTargets(ctx) });
  } catch {
    return apiError(500, "server_error", "Could not load link targets.");
  }
}
