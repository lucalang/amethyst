import { z } from "zod";
import { apiError, dbError, jsonResponse, parseJson, rejectCrossOrigin, requireApiUser } from "@/lib/http";
import { mapStep, STEP_COLUMNS } from "@/lib/tasks/model";
import { addStepSchema, addStepsSchema, reorderStepsSchema } from "@/lib/validation/tasks";

type Params = { params: Promise<{ id: string }> };

const notFound = () => apiError(404, "not_found", "That task no longer exists.");

export async function POST(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const parsed = await parseJson(request, z.union([addStepSchema, addStepsSchema]));
  if ("response" in parsed) return parsed.response;
  if ("title" in parsed.data) {
    const { data, error } = await ctx.supabase.rpc("add_task_step", { p_task_id: id, p_title: parsed.data.title });
    if (error) return dbError(error, "Could not add the step.");
    return jsonResponse({ step: mapStep(data) }, { status: 201 });
  }
  // Several steps: appended after the last one. RLS and the (user_id, task_id) foreign key keep them on your own task.
  const { data: task, error: taskError } = await ctx.supabase.from("tasks").select("id").eq("id", id).maybeSingle();
  if (taskError) return dbError(taskError, "Could not add the steps.");
  if (!task) return notFound();
  const { data: last, error: lastError } = await ctx.supabase.from("task_steps").select("position").eq("task_id", id).order("position", { ascending: false }).limit(1).maybeSingle();
  if (lastError) return dbError(lastError, "Could not add the steps.");
  const start = (last?.position ?? -1) + 1;
  const rows = parsed.data.steps.map((step, index) => ({ task_id: id, title: step.title, completed: step.completed, position: start + index }));
  const { data, error } = await ctx.supabase.from("task_steps").insert(rows).select(STEP_COLUMNS);
  if (error) return dbError(error, "Could not add the steps.");
  return jsonResponse({ steps: data.map(mapStep).sort((a, b) => a.position - b.position) }, { status: 201 });
}

export async function PUT(request: Request, { params }: Params) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  const ctx = await requireApiUser();
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return notFound();
  const parsed = await parseJson(request, reorderStepsSchema);
  if ("response" in parsed) return parsed.response;
  const { error } = await ctx.supabase.rpc("reorder_task_steps", { p_task_id: id, p_step_ids: parsed.data.stepIds });
  if (error) return dbError(error, "Could not reorder steps.");
  return jsonResponse({ ok: true });
}
