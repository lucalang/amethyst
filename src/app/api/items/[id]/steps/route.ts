import { z } from "zod";
import { STEP_COLUMNS } from "@/lib/data/workspace";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { addStepSchema, addStepsSchema, reorderStepsSchema } from "@/lib/validation/workspace";

type Params = { params: Promise<{ id: string }> };

async function prepare(request: Request, params: Params["params"]) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return apiError(404, "not_found", "Task not found.");
  return { ctx, id };
}

/** Append a step to a task. */
export async function POST(request: Request, { params }: Params) {
  const prepared = await prepare(request, params);
  if (prepared instanceof Response) return prepared;
  const parsed = await parseJson(request, z.union([addStepSchema, addStepsSchema]));
  if ("response" in parsed) return parsed.response;

  if ("steps" in parsed.data) {
    // Several steps: appended after the last one. RLS and the (user_id, item_id) foreign key keep them on your own task.
    const { supabase } = prepared.ctx;
    const { data: item, error: itemError } = await supabase.from("workspace_checklist_items").select("id").eq("id", prepared.id).maybeSingle();
    if (itemError) return dbError(itemError);
    if (!item) return apiError(404, "not_found", "Task not found.");
    const { data: last, error: lastError } = await supabase.from("workspace_checklist_steps").select("position").eq("item_id", prepared.id).order("position", { ascending: false }).limit(1).maybeSingle();
    if (lastError) return dbError(lastError);
    const start = (last?.position ?? -1) + 1;
    const rows = parsed.data.steps.map((step, index) => ({ item_id: prepared.id, label: step.label, checked: step.checked, position: start + index }));
    const { data, error } = await supabase.from("workspace_checklist_steps").insert(rows).select(STEP_COLUMNS);
    if (error) return dbError(error);
    return jsonResponse({ steps: data.sort((a, b) => a.position - b.position) }, { status: 201 });
  }

  const { data, error } = await prepared.ctx.supabase
    .rpc("add_checklist_step", { p_item_id: prepared.id, p_label: parsed.data.label })
    .select(STEP_COLUMNS)
    .single();
  if (error) return dbError(error);
  return jsonResponse({ step: data }, { status: 201 });
}

/** Persist a complete step order. */
export async function PUT(request: Request, { params }: Params) {
  const prepared = await prepare(request, params);
  if (prepared instanceof Response) return prepared;
  const parsed = await parseJson(request, reorderStepsSchema);
  if ("response" in parsed) return parsed.response;

  const { error } = await prepared.ctx.supabase.rpc("reorder_checklist_steps", { p_item_id: prepared.id, p_step_ids: parsed.data.stepIds });
  if (error) return dbError(error);
  return jsonResponse({ ok: true });
}
