import { z } from "zod";
import { buildCollectionCsv, buildExport } from "@/lib/data/export";
import { serverEnv } from "@/lib/env";
import { apiError, requireApiUser } from "@/lib/http";
import { toCsv } from "@/lib/transfer/csv";

const querySchema = z.object({
  collection: z.uuid().optional(),
  format: z.enum(["json", "csv"]).default("json"),
});

/** A file name that works everywhere, plus the exact name for browsers that support it. */
function attachment(name: string, extension: string) {
  const base = name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().replace(/\s+/g, "-").slice(0, 60) || "amethyst";
  const stamp = new Date().toISOString().slice(0, 10);
  const file = `${base}-${stamp}.${extension}`;
  const ascii = file.replace(/[^\x20-\x7e]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file)}`;
}

/**
 * Download an export: the whole account or one collection as Amethyst JSON (`format=json`), or
 * one collection's entries as a spreadsheet (`format=csv`).
 */
export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({ collection: params.get("collection") ?? undefined, format: params.get("format") ?? undefined });
  if (!parsed.success) return apiError(422, "invalid_input", "Choose what to export.");
  const { collection, format } = parsed.data;
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

  try {
    if (format === "csv") {
      if (!collection) return apiError(422, "invalid_input", "Spreadsheets are exported one collection at a time.");
      const csv = await buildCollectionCsv(ctx, collection, new URL(serverEnv().APP_URL).origin);
      if (!csv) return apiError(404, "not_found", "Collection not found.");
      return new Response(toCsv(csv.header, csv.rows), {
        headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": attachment(csv.name, "csv") },
      });
    }
    const file = await buildExport(ctx, collection);
    if (!file) return apiError(404, "not_found", "Collection not found.");
    const name = collection ? file.collections[0]?.name ?? "collection" : "amethyst-export";
    return new Response(JSON.stringify(file, null, 1), {
      headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Disposition": attachment(name, "json") },
    });
  } catch (error) {
    console.error("export failed", error instanceof Error ? error.message : error);
    return apiError(500, "server_error", "The export could not be created. Try again in a moment.");
  }
}
