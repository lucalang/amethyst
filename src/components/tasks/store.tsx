"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useSettings } from "@/components/layout/settings-context";
import { useUiSound } from "@/components/layout/ui-sound";
import { createClient } from "@/lib/supabase/client";
import {
  dateInZone,
  type Task,
  type TaskChanges,
  type TaskEntryRef,
  type TaskGroup,
  type TaskList,
  type TaskStep,
} from "@/lib/tasks/model";
import type { TaskLayoutItem } from "@/lib/validation/tasks";
import type { Recurrence } from "@/lib/tasks/recurrence";
import { errorMessage } from "@/components/workspace/client-utils";
import { offerUndo } from "@/components/layout/undo";
import { offerRestore } from "@/components/trash/restore";

type Data = {
  groups: Record<string, TaskGroup>;
  lists: Record<string, TaskList>;
  tasks: Record<string, Task>;
  steps: Record<string, TaskStep>;
  entries: Record<string, TaskEntryRef>;
};
type Table = keyof Data;
type Patch = { [K in Table]?: Record<string, Data[K][string] | null> };

export type TaskPatch = {
  title?: string;
  important?: boolean;
  dueDate?: string | null;
  myDay?: string | null;
  completed?: boolean;
  listId?: string;
  entryId?: string | null;
  recurrence?: Recurrence | null;
};
export type Ghost = { key: string; listId: string; title: string };
export type SidebarItem = { kind: "group"; group: TaskGroup; lists: TaskList[] } | { kind: "list"; list: TaskList };

const byPosition = <T extends { position: number; id: string }>(a: T, b: T) => a.position - b.position || a.id.localeCompare(b.id);
const index = <T extends { id: string }>(rows: T[]) => Object.fromEntries(rows.map((row) => [row.id, row]));

function applyPatch(data: Data, patch: Patch): Data {
  const next = { ...data };
  for (const table of Object.keys(patch) as Table[]) {
    const rows = { ...data[table] } as Record<string, unknown>;
    for (const [id, row] of Object.entries(patch[table]!)) {
      if (row === null) delete rows[id];
      else rows[id] = row;
    }
    (next as Record<Table, unknown>)[table] = rows;
  }
  return next;
}

function inverseOf(data: Data, patch: Patch): Patch {
  const inverse: Patch = {};
  for (const table of Object.keys(patch) as Table[]) {
    const rows: Record<string, unknown> = {};
    for (const id of Object.keys(patch[table]!)) rows[id] = (data[table] as Record<string, unknown>)[id] ?? null;
    (inverse as Record<Table, unknown>)[table] = rows;
  }
  return inverse;
}

const KIND_TABLE = { group: "groups", list: "lists", task: "tasks", step: "steps" } as const;

/** Merge a sync response; rows with an edit still in flight keep their local version. */
function mergeChanges(data: Data, changes: TaskChanges, pending: Map<string, number>): Data {
  const keep = (table: Table, id: string) => (pending.get(`${table}:${id}`) ?? 0) > 0;
  const base: Data = changes.full
    ? {
        groups: {},
        lists: {},
        tasks: {},
        steps: {},
        entries: {},
      }
    : { ...data };
  if (changes.full) {
    for (const key of pending.keys()) {
      const [table, id] = key.split(":") as [Table, string];
      const row = (data[table] as Record<string, unknown>)[id];
      if (row && (pending.get(key) ?? 0) > 0) (base[table] as Record<string, unknown>)[id] = row;
    }
  }
  const put = <K extends Table>(table: K, rows: Data[K][string][]) => {
    if (rows.length === 0 && !changes.full) return;
    const target = { ...base[table] } as Record<string, unknown>;
    for (const row of rows) if (!keep(table, row.id)) target[row.id] = row;
    (base as Record<Table, unknown>)[table] = target;
  };
  put("groups", changes.groups);
  put("lists", changes.lists);
  put("tasks", changes.tasks);
  put("steps", changes.steps);
  base.entries = { ...(changes.full ? {} : data.entries), ...index(changes.entries) };
  if (changes.deleted.length) {
    for (const table of ["groups", "lists", "tasks", "steps"] as const) base[table] = { ...base[table] } as never;
    for (const { kind, id } of changes.deleted) delete (base[KIND_TABLE[kind]] as Record<string, unknown>)[id];
  }
  return base;
}

const subscribeToMinutes = (onChange: () => void) => {
  const timer = window.setInterval(onChange, 30_000);
  window.addEventListener("focus", onChange);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", onChange);
  };
};

const LAST_LIST_EVENT = "archive:tasks-last-list";
const lastListKey = (userId: string) => `archive:tasks-last-list:${userId}`;

function readLastList(userId: string): string | null {
  try {
    return window.localStorage.getItem(lastListKey(userId));
  } catch {
    return null;
  }
}

/** Remember the list a task was last added to; quick add outside a list defaults to it. */
function rememberLastList(userId: string, listId: string) {
  try {
    window.localStorage.setItem(lastListKey(userId), listId);
  } catch {}
  window.dispatchEvent(new Event(LAST_LIST_EVENT));
}

const subscribeToLastList = (onChange: () => void) => {
  window.addEventListener(LAST_LIST_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(LAST_LIST_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
};

/** Today's date in the account's time zone (or the device's); a new day re-renders. */
export function useTasksToday(): string | null {
  const { timeZone } = useSettings();
  return useSyncExternalStore(
    subscribeToMinutes,
    () => dateInZone(new Date(), timeZone),
    () => null,
  );
}

type Store = ReturnType<typeof useStoreValue>;
const TasksContext = createContext<Store | null>(null);
// Actions never change identity; components that only write subscribe to them alone.
const TaskActionsContext = createContext<Store["actions"] | null>(null);

export function useTasks(): Store {
  const store = use(TasksContext);
  if (!store) throw new Error("useTasks must be used inside TasksProvider");
  return store;
}

export function useTaskActions(): Store["actions"] {
  const actions = use(TaskActionsContext);
  if (!actions) throw new Error("useTaskActions must be used inside TasksProvider");
  return actions;
}

export type BulkResult = { saved: number; failed: number; missing: number };
type BulkResponse = { tasks: Task[]; deleted: string[]; failed: string[]; missing: string[]; failure: string | null; trashId?: string | null };

function patchedTask(current: Task, patch: TaskPatch, now: string): Task {
  return {
    ...current,
    ...(patch.title !== undefined && { title: patch.title }),
    ...(patch.important !== undefined && { important: patch.important }),
    ...(patch.dueDate !== undefined && { dueDate: patch.dueDate }),
    ...(patch.myDay !== undefined && { myDayOn: patch.myDay }),
    ...(patch.completed !== undefined && { completedAt: patch.completed ? now : null }),
    ...(patch.entryId !== undefined && { entryId: patch.entryId }),
    ...(patch.recurrence !== undefined && { recurrence: patch.recurrence }),
  };
}

/** The patch that puts `row` back for the fields `patch` changes; null when nothing would change. */
function inversePatch(row: Task, patch: TaskPatch): TaskPatch | null {
  const inverse: TaskPatch = {};
  if (patch.completed !== undefined && patch.completed !== Boolean(row.completedAt)) inverse.completed = Boolean(row.completedAt);
  if (patch.important !== undefined && patch.important !== row.important) inverse.important = row.important;
  if (patch.myDay !== undefined && patch.myDay !== row.myDayOn) inverse.myDay = row.myDayOn;
  if (patch.dueDate !== undefined && patch.dueDate !== row.dueDate) inverse.dueDate = row.dueDate;
  if (patch.listId !== undefined && patch.listId !== row.listId) inverse.listId = row.listId;
  if (patch.recurrence !== undefined && JSON.stringify(patch.recurrence) !== JSON.stringify(row.recurrence)) inverse.recurrence = row.recurrence;
  return Object.keys(inverse).length ? inverse : null;
}

/** "Completed “Buy milk”", "Moved 3 tasks to Groceries", … for the undo offer. */
function describeChange(patch: TaskPatch, subject: string, listName: (id: string) => string): string {
  if (patch.listId !== undefined) return `Moved ${subject} to ${listName(patch.listId)}`;
  if (patch.completed !== undefined) return patch.completed ? `Completed ${subject}` : `Marked ${subject} as not completed`;
  if (patch.important !== undefined) return patch.important ? `Marked ${subject} as important` : `Removed ${subject} from Important`;
  if (patch.myDay !== undefined) return patch.myDay ? `Added ${subject} to My Day` : `Removed ${subject} from My Day`;
  if (patch.recurrence !== undefined) return patch.recurrence ? `Changed how ${subject} repeats` : `${subject} no longer repeats`;
  if (patch.dueDate !== undefined) return patch.dueDate ? `Changed the due date of ${subject}` : `Removed the due date of ${subject}`;
  return `Changed ${subject}`;
}

function useStoreValue(userId: string, initial: TaskChanges) {
  const [data, setData] = useState<Data>(() => mergeChanges({ groups: {}, lists: {}, tasks: {}, steps: {}, entries: {} }, initial, new Map()));
  const dataRef = useRef(data);
  const cursorRef = useRef(initial.now);
  const pendingRef = useRef(new Map<string, number>());
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  const [live, setLive] = useState(false);
  const today = useTasksToday();

  const commit = useCallback((update: (current: Data) => Data) => {
    const next = update(dataRef.current);
    dataRef.current = next;
    setData(next);
  }, []);

  // ---- Pulling changes -------------------------------------------------------------------
  const pullState = useRef<{ running: boolean; again: boolean; timer?: number }>({ running: false, again: false });
  const pull = useCallback(async () => {
    const state = pullState.current;
    if (state.running) {
      state.again = true;
      return;
    }
    state.running = true;
    try {
      do {
        state.again = false;
        const changes = await apiFetch<TaskChanges>(`/api/tasks/sync?since=${encodeURIComponent(cursorRef.current)}`);
        cursorRef.current = changes.now;
        commit((current) => mergeChanges(current, changes, pendingRef.current));
      } while (state.again);
    } catch {
      // Offline or signed out: the next focus, reconnect or broadcast tries again.
    } finally {
      state.running = false;
    }
  }, [commit]);

  const schedulePull = useCallback(
    (delay = 250) => {
      window.clearTimeout(pullState.current.timer);
      pullState.current.timer = window.setTimeout(() => void pull(), delay);
    },
    [pull],
  );

  // Realtime: a private per-account topic only says "something changed"; rows come from /sync.
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    void (async () => {
      try {
        await supabase.realtime.setAuth();
      } catch {
        return;
      }
      if (cancelled) return;
      channel = supabase
        .channel(`tasks:${userId}`, { config: { private: true } })
        .on("broadcast", { event: "changed" }, () => schedulePull())
        .subscribe((status) => {
          const subscribed = status === "SUBSCRIBED";
          setLive(subscribed);
          // Catch up on anything missed while the connection was down.
          if (subscribed) schedulePull(0);
        });
    })();
    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, schedulePull]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") schedulePull(0);
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    // Without a live connection, check occasionally while the page is visible.
    const timer = live ? undefined : window.setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [live, schedulePull]);

  // ---- Mutations ---------------------------------------------------------------------------
  /** Serialize requests so edits to the same rows reach the server in the order they were made. */
  const enqueue = useCallback(<R,>(job: () => Promise<R>): Promise<R> => {
    const run = queueRef.current.then(job, job);
    queueRef.current = run.catch(() => undefined);
    return run;
  }, []);

  /**
   * Apply `patch` immediately, send `request`, then apply the server's rows. On failure the
   * touched rows are restored and the message is returned (and toasted unless `quiet`).
   */
  const mutate = useCallback(
    async <R,>(
      patch: Patch,
      request: () => Promise<R>,
      options: { done?: (result: R) => Patch | void; failure?: string; quiet?: boolean; pullAfter?: boolean } = {},
    ): Promise<string | null> => {
      const keys = (Object.keys(patch) as Table[]).flatMap((table) => Object.keys(patch[table]!).map((id) => `${table}:${id}`));
      const pending = pendingRef.current;
      const inverse = inverseOf(dataRef.current, patch);
      commit((current) => applyPatch(current, patch));
      for (const key of keys) pending.set(key, (pending.get(key) ?? 0) + 1);
      const release = () => {
        for (const key of keys) {
          const count = (pending.get(key) ?? 1) - 1;
          if (count > 0) pending.set(key, count);
          else pending.delete(key);
        }
      };
      try {
        const result = await enqueue(request);
        const serverPatch = options.done?.(result);
        if (serverPatch) {
          // Rows with newer local edits still in flight keep those edits.
          const filtered: Patch = {};
          for (const table of Object.keys(serverPatch) as Table[]) {
            const rows = Object.entries(serverPatch[table]!).filter(([id]) => (pending.get(`${table}:${id}`) ?? 0) <= 1);
            (filtered as Record<Table, unknown>)[table] = Object.fromEntries(rows);
          }
          commit((current) => applyPatch(current, filtered));
        }
        release();
        if (options.pullAfter) schedulePull(0);
        return null;
      } catch (error) {
        release();
        commit((current) => applyPatch(current, inverse));
        const message = errorMessage(error);
        if (!options.quiet) toast.error(options.failure ?? "Change not saved", { description: message });
        if (error instanceof ApiError && (error.status === 404 || error.status === 409 || error.status === 422)) schedulePull(0);
        return message;
      }
    },
    [commit, enqueue, schedulePull],
  );

  const sound = useUiSound();
  const actions = useMemo(() => {
    const task = (id: string) => dataRef.current.tasks[id];
    const listName = (id: string) => dataRef.current.lists[id]?.name ?? "another list";
    const nowIso = () => new Date().toISOString();

    const api = {
      pull: () => schedulePull(0),

      async addTasks(listId: string, items: { title: string; completed: boolean }[], extras: { important?: boolean; dueDate?: string | null; myDay?: string | null } = {}, batchId?: string) {
        rememberLastList(userId, listId);
        const batch = items.slice(0, 6).map((item, offset) => ({ key: `${Date.now()}-${offset}-${Math.random()}`, listId, title: item.title }));
        setGhosts((current) => [...batch, ...current]);
        try {
          const result = await enqueue(() => apiFetch<{ tasks: Task[] }>("/api/tasks", { method: "POST", json: { listId, tasks: items, batchId, ...extras } }));
          commit((current) => applyPatch(current, { tasks: index(result.tasks) }));
          sound("add");
          return null;
        } catch (error) {
          const message = errorMessage(error);
          if (!batchId) toast.error(items.length > 1 ? "Tasks not added" : "Task not added", { description: message });
          return message;
        } finally {
          const keys = new Set(batch.map((ghost) => ghost.key));
          setGhosts((current) => current.filter((ghost) => !keys.has(ghost.key)));
        }
      },

      updateTask(
        id: string,
        patch: TaskPatch,
        options: { failure?: string; quiet?: boolean; undoable?: boolean; /** What the undo offer says was done. */ message?: string } = {},
      ): Promise<string | null> {
        const current = task(id);
        if (!current) return Promise.resolve("That task no longer exists.");
        const inverse = options.quiet || options.undoable === false ? null : inversePatch(current, patch);
        const next = patchedTask(current, patch, nowIso());
        if (patch.completed !== undefined && patch.completed !== Boolean(current.completedAt)) sound(patch.completed ? "check" : "uncheck");
        if (patch.listId !== undefined && patch.listId !== current.listId) {
          const top = Object.values(dataRef.current.tasks).filter((other) => other.listId === patch.listId);
          next.listId = patch.listId;
          next.position = Math.min(0, ...top.map((other) => other.position)) - 1;
        }
        return mutate(
          { tasks: { [id]: next } },
          () => apiFetch<{ task: Task; entry: TaskEntryRef | null; next: Task | null }>(`/api/tasks/${id}`, { method: "PATCH", json: patch }),
          {
            failure: options.failure,
            quiet: options.quiet,
            // Completing or reopening a repeating task adds or removes its next occurrence on the server.
            pullAfter: patch.completed !== undefined && Boolean(current.recurrence || current.recurrenceNext),
            done: (result) => ({
              tasks: { [id]: result.task, ...(result.next && { [result.next.id]: result.next }) },
              ...(result.entry && { entries: { [result.entry.id]: result.entry } }),
            }),
          },
        ).then((failure) => {
          if (!failure && inverse) {
            offerUndo({
              message: options.message ?? describeChange(patch, `“${current.title}”`, listName),
              undo: async () => {
                const message = await api.updateTask(id, inverse, { quiet: true, undoable: false });
                if (message) throw new Error(message);
              },
            });
          }
          return failure;
        });
      },

      deleteTask(id: string) {
        const steps = Object.values(dataRef.current.steps).filter((step) => step.taskId === id);
        const title = task(id)?.title ?? "task";
        let trashId: string | null = null;
        return mutate(
          { tasks: { [id]: null }, steps: Object.fromEntries(steps.map((step) => [step.id, null])) },
          () => apiFetch<{ trashId: string | null }>(`/api/tasks/${id}`, { method: "DELETE" }),
          { failure: "Task not deleted", done: (result) => void (trashId = result.trashId) },
        ).then((failure) => {
          if (!failure) offerRestore({ trashId, message: `Deleted “${title}”`, onRestored: () => schedulePull(0) });
          return failure;
        });
      },

      /**
       * Update (or delete) many tasks with one request. Rows that fail are restored individually;
       * the toast says how many were affected.
       */
      async bulkTasks(ids: string[], change: { patch: TaskPatch } | { delete: true }, label: string, options: { undoable?: boolean } = {}): Promise<BulkResult> {
        const rows = ids.map(task).filter(Boolean);
        if (rows.length === 0) return { saved: 0, failed: 0, missing: 0 };
        if ("patch" in change && change.patch.completed !== undefined) sound(change.patch.completed ? "check" : "uncheck");
        const now = nowIso();
        const patch: Patch = { tasks: {} };
        if ("delete" in change) {
          const doomed = new Set(rows.map((row) => row.id));
          for (const row of rows) patch.tasks![row.id] = null;
          patch.steps = Object.fromEntries(Object.values(dataRef.current.steps).filter((step) => doomed.has(step.taskId)).map((step) => [step.id, null]));
        } else {
          const target = change.patch.listId;
          const top = target ? Math.min(0, ...Object.values(dataRef.current.tasks).filter((other) => other.listId === target).map((other) => other.position)) : 0;
          rows.forEach((row, i) => {
            const next = patchedTask(row, change.patch, now);
            if (target && target !== row.listId) Object.assign(next, { listId: target, position: top - rows.length + i });
            patch.tasks![row.id] = next;
          });
        }
        const keys = (Object.keys(patch) as Table[]).flatMap((table) => Object.keys(patch[table]!).map((id) => `${table}:${id}`));
        const pending = pendingRef.current;
        const inverse = inverseOf(dataRef.current, patch);
        commit((current) => applyPatch(current, patch));
        for (const key of keys) pending.set(key, (pending.get(key) ?? 0) + 1);
        const release = () => {
          for (const key of keys) {
            const count = (pending.get(key) ?? 1) - 1;
            if (count > 0) pending.set(key, count);
            else pending.delete(key);
          }
        };
        const taskIds = rows.map((row) => row.id);
        try {
          const result = await enqueue(() =>
            apiFetch<BulkResponse>("/api/tasks/bulk", {
              method: "POST",
              json: "delete" in change ? { taskIds, action: "delete" } : { taskIds, action: "update", patch: change.patch },
            }),
          );
          const fix: Patch = { tasks: {}, steps: {} };
          for (const row of result.tasks) if ((pending.get(`tasks:${row.id}`) ?? 0) <= 1) fix.tasks![row.id] = row;
          const failed = new Set(result.failed);
          for (const id of failed) fix.tasks![id] = inverse.tasks![id] ?? null;
          if (failed.size && inverse.steps) {
            for (const [stepId, step] of Object.entries(inverse.steps)) if (step && failed.has(step.taskId)) fix.steps![stepId] = step;
          }
          if (!("delete" in change)) for (const id of result.missing) fix.tasks![id] = null;
          release();
          commit((current) => applyPatch(current, fix));
          // Repeating tasks gained (or lost) their next occurrences on the server.
          if ("patch" in change && change.patch.completed !== undefined && rows.some((row) => row.recurrence || row.recurrenceNext)) schedulePull(0);
          const missing = "delete" in change ? 0 : result.missing.length;
          const saved = rows.filter((row) => !failed.has(row.id) && !result.missing.includes(row.id));
          if ("delete" in change) {
            if (result.trashId) {
              offerRestore({
                trashId: result.trashId,
                message: saved.length === 1 ? `Deleted “${saved[0].title}”` : `Deleted ${saved.length} tasks`,
                onRestored: () => schedulePull(0),
              });
            }
          } else if (options.undoable !== false && saved.length) {
            // Rows that differed before get different inverse patches; each group is one request.
            const groups = new Map<string, { patch: TaskPatch; ids: string[] }>();
            for (const row of saved) {
              const inverse = inversePatch(row, change.patch);
              if (!inverse) continue;
              const key = JSON.stringify(inverse);
              const group = groups.get(key) ?? { patch: inverse, ids: [] };
              group.ids.push(row.id);
              groups.set(key, group);
            }
            if (groups.size) {
              offerUndo({
                message: describeChange(change.patch, saved.length === 1 ? `“${saved[0].title}”` : `${saved.length} tasks`, listName),
                undo: async () => {
                  let notUndone = 0;
                  for (const group of groups.values()) {
                    const outcome = await api.bulkTasks(group.ids, { patch: group.patch }, "changed back", { undoable: false });
                    notUndone += outcome.failed;
                  }
                  if (notUndone) throw new Error(`${notUndone} ${notUndone === 1 ? "task" : "tasks"} could not be changed back.`);
                },
              });
            }
          }
          if (failed.size) {
            toast.error(`${failed.size} of ${rows.length} tasks not ${label}`, { description: result.failure ?? "Try again in a moment." });
          }
          if (missing) toast.message(`${missing} ${missing === 1 ? "task was" : "tasks were"} already deleted elsewhere`);
          if (failed.size || missing || ("patch" in change && change.patch.listId)) schedulePull(0);
          return { saved: rows.length - failed.size - missing, failed: failed.size, missing };
        } catch (error) {
          release();
          commit((current) => applyPatch(current, inverse));
          toast.error(`Tasks not ${label}`, { description: errorMessage(error) });
          if (error instanceof ApiError && error.status !== 500) schedulePull(0);
          return { saved: 0, failed: rows.length, missing: 0 };
        }
      },

      /** Permute `orderedIds` (tasks of one list) among the positions they already hold. */
      reorderTasks(orderedIds: string[]) {
        const rows = orderedIds.map(task).filter(Boolean);
        const slots = rows.map((row) => row.position).sort((a, b) => a - b);
        // Keep slots distinct so the local order matches what the server will store.
        for (let i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1;
        const patch = Object.fromEntries(rows.map((row, i) => [row.id, { ...row, position: slots[i] }]));
        return mutate({ tasks: patch }, () => apiFetch("/api/tasks/order", { method: "PUT", json: { taskIds: rows.map((row) => row.id) } }), {
          failure: "Order not saved",
          pullAfter: true,
        });
      },

      async addStep(taskId: string, title: string) {
        try {
          const result = await enqueue(() => apiFetch<{ step: TaskStep }>(`/api/tasks/${taskId}/steps`, { method: "POST", json: { title } }));
          commit((current) => applyPatch(current, { steps: { [result.step.id]: result.step } }));
          return null;
        } catch (error) {
          const message = errorMessage(error);
          toast.error("Step not added", { description: message });
          return message;
        }
      },

      /** Append several steps in order (pasted lines); returns an error message, or null when saved. */
      async addSteps(taskId: string, steps: { title: string; completed: boolean }[]) {
        try {
          const result = await enqueue(() => apiFetch<{ steps: TaskStep[] }>(`/api/tasks/${taskId}/steps`, { method: "POST", json: { steps } }));
          commit((current) => applyPatch(current, { steps: Object.fromEntries(result.steps.map((step) => [step.id, step])) }));
          sound("add");
          return null;
        } catch (error) {
          return errorMessage(error);
        }
      },

      updateStep(id: string, patch: { title?: string; completed?: boolean }) {
        const current = dataRef.current.steps[id];
        if (!current) return Promise.resolve("That step no longer exists.");
        if (patch.completed !== undefined && patch.completed !== current.completed) sound(patch.completed ? "check" : "uncheck", 1.2);
        return mutate(
          { steps: { [id]: { ...current, ...patch } } },
          () => apiFetch<{ step: TaskStep }>(`/api/task-steps/${id}`, { method: "PATCH", json: patch }),
          { failure: "Step not saved", done: (result) => ({ steps: { [id]: result.step } }) },
        );
      },

      deleteStep(id: string) {
        return mutate({ steps: { [id]: null } }, () => apiFetch(`/api/task-steps/${id}`, { method: "DELETE" }), { failure: "Step not deleted" });
      },

      /** Move a step to the end of another task's steps; the task must be in the same list (the server enforces it). */
      moveStep(id: string, taskId: string) {
        const { steps, tasks } = dataRef.current;
        const current = steps[id];
        if (!current) return Promise.resolve("That step no longer exists.");
        const target = tasks[taskId];
        const from = tasks[current.taskId];
        if (!target) return Promise.resolve("That task no longer exists.");
        if (from && from.listId !== target.listId) return Promise.resolve("A step can only move to a task in the same list.");
        if (current.taskId === taskId) return Promise.resolve(null);
        const position = Object.values(steps).reduce((last, step) => (step.taskId === taskId ? Math.max(last, step.position) : last), -1) + 1;
        return mutate(
          { steps: { [id]: { ...current, taskId, position } } },
          () => apiFetch<{ step: TaskStep }>(`/api/task-steps/${id}/move`, { method: "POST", json: { taskId } }),
          { failure: "Step not moved", done: (result) => ({ steps: { [id]: result.step } }), pullAfter: true },
        );
      },

      reorderSteps(taskId: string, orderedIds: string[]) {
        const steps = dataRef.current.steps;
        const patch = Object.fromEntries(orderedIds.filter((id) => steps[id]).map((id, i) => [id, { ...steps[id], position: i }]));
        return mutate({ steps: patch }, () => apiFetch(`/api/tasks/${taskId}/steps`, { method: "PUT", json: { stepIds: orderedIds } }), {
          failure: "Order not saved",
          pullAfter: true,
        });
      },

      async createList(input: { name: string; groupId?: string | null; icon?: string | null; accentColor?: string | null }) {
        const result = await enqueue(() => apiFetch<{ list: TaskList }>("/api/task-lists", { method: "POST", json: input }));
        commit((current) => applyPatch(current, { lists: { [result.list.id]: result.list } }));
        return result.list;
      },

      updateList(id: string, patch: { name?: string; icon?: string | null; accentColor?: string | null; showCompleted?: boolean }, options: { quiet?: boolean } = {}) {
        const current = dataRef.current.lists[id];
        if (!current) return Promise.resolve("That list no longer exists.");
        const next: TaskList = {
          ...current,
          ...(patch.name !== undefined && { name: patch.name }),
          ...(patch.icon !== undefined && { icon: patch.icon }),
          ...(patch.accentColor !== undefined && { accent: patch.accentColor }),
          ...(patch.showCompleted !== undefined && { showCompleted: patch.showCompleted }),
        };
        return mutate({ lists: { [id]: next } }, () => apiFetch<{ list: TaskList }>(`/api/task-lists/${id}`, { method: "PATCH", json: patch }), {
          failure: "List not saved",
          quiet: options.quiet,
          done: (result) => ({ lists: { [id]: result.list } }),
        });
      },

      async deleteList(id: string, expectedTasks: number) {
        const name = dataRef.current.lists[id]?.name ?? "list";
        let trashId: string | null = null;
        try {
          ({ trashId } = await enqueue(() => apiFetch<{ trashId: string | null }>(`/api/task-lists/${id}`, { method: "DELETE", json: { expectedTasks } })));
        } catch (error) {
          if (error instanceof ApiError && error.status !== 500) schedulePull(0);
          return errorMessage(error);
        }
        offerRestore({ trashId, message: `Deleted “${name}”`, onRestored: () => schedulePull(0) });
        const { tasks, steps } = dataRef.current;
        const taskIds = new Set(Object.values(tasks).filter((row) => row.listId === id).map((row) => row.id));
        commit((current) =>
          applyPatch(current, {
            lists: { [id]: null },
            tasks: Object.fromEntries([...taskIds].map((taskId) => [taskId, null])),
            steps: Object.fromEntries(Object.values(steps).filter((step) => taskIds.has(step.taskId)).map((step) => [step.id, null])),
          }),
        );
        return null;
      },

      async createGroup(name: string) {
        const result = await enqueue(() => apiFetch<{ group: TaskGroup }>("/api/task-groups", { method: "POST", json: { name } }));
        commit((current) => applyPatch(current, { groups: { [result.group.id]: result.group } }));
        return result.group;
      },

      updateGroup(id: string, patch: { name?: string; collapsed?: boolean }) {
        const current = dataRef.current.groups[id];
        if (!current) return Promise.resolve("That group no longer exists.");
        return mutate({ groups: { [id]: { ...current, ...patch } } }, () => apiFetch<{ group: TaskGroup }>(`/api/task-groups/${id}`, { method: "PATCH", json: patch }), {
          failure: "Group not saved",
          done: (result) => ({ groups: { [id]: result.group } }),
        });
      },

      deleteGroup(id: string) {
        const lists = Object.values(dataRef.current.lists).filter((list) => list.groupId === id);
        return mutate(
          { groups: { [id]: null }, lists: Object.fromEntries(lists.map((list) => [list.id, { ...list, groupId: null }])) },
          () => apiFetch(`/api/task-groups/${id}`, { method: "DELETE" }),
          { failure: "Group not deleted", pullAfter: true },
        );
      },

      /** Persist the whole sidebar order (and list group membership). */
      saveLayout(layout: TaskLayoutItem[]) {
        const { groups, lists } = dataRef.current;
        const patch: Patch = { groups: {}, lists: {} };
        layout.forEach((item, position) => {
          if ("list" in item) {
            if (lists[item.list]) patch.lists![item.list] = { ...lists[item.list], groupId: null, position };
          } else {
            if (groups[item.group]) patch.groups![item.group] = { ...groups[item.group], position };
            item.lists.forEach((listId, inner) => {
              if (lists[listId]) patch.lists![listId] = { ...lists[listId], groupId: item.group, position: inner };
            });
          }
        });
        return mutate(patch, () => apiFetch("/api/task-lists/layout", { method: "PUT", json: { layout } }), { failure: "Order not saved", pullAfter: true });
      },

      /** Notes save outside the queue; the revision check protects text edited elsewhere. */
      async saveNotes(id: string, notes: string, notesRev: number): Promise<{ ok: true; rev: number } | { ok: false; conflict: boolean; message: string }> {
        try {
          const result = await apiFetch<{ task: Task }>(`/api/tasks/${id}`, { method: "PATCH", json: { notes, notesRev } });
          commit((current) => {
            const row = current.tasks[id];
            if (!row) return current;
            return applyPatch(current, {
              tasks: { [id]: { ...row, notesRev: result.task.notesRev, hasNotes: result.task.hasNotes, updatedAt: result.task.updatedAt } },
            });
          });
          return { ok: true, rev: result.task.notesRev };
        } catch (error) {
          return { ok: false, conflict: error instanceof ApiError && error.code === "notes_conflict", message: errorMessage(error) };
        }
      },
    };
    return api;
  }, [commit, enqueue, mutate, schedulePull, sound, userId]);

  const rememberedListId = useSyncExternalStore(
    subscribeToLastList,
    () => readLastList(userId),
    () => null,
  );

  // ---- Derived -----------------------------------------------------------------------------
  // Split by source slice so a task edit doesn't rebuild list or step structures (keeps memoized rows stable).
  const structure = useMemo(() => {
    const lists = Object.values(data.lists);
    const groups = Object.values(data.groups).sort(byPosition);
    const sidebar: SidebarItem[] = [
      ...groups.map((group) => ({ kind: "group" as const, group, lists: lists.filter((list) => list.groupId === group.id).sort(byPosition) })),
      ...lists.filter((list) => !list.groupId || !data.groups[list.groupId]).map((list) => ({ kind: "list" as const, list })),
    ].sort((a, b) => {
      const pa = a.kind === "group" ? a.group.position : a.list.position;
      const pb = b.kind === "group" ? b.group.position : b.list.position;
      return pa - pb || (a.kind === b.kind ? 0 : a.kind === "group" ? -1 : 1);
    });
    // Every list in sidebar order; also used to sort tasks from many lists.
    const orderedLists = sidebar.flatMap((item) => (item.kind === "group" ? item.lists : [item.list]));
    const listOrder = new Map(orderedLists.map((list, position) => [list.id, position]));
    // Where new tasks land outside a list: the last list used, else the first list.
    const defaultList = (rememberedListId && data.lists[rememberedListId]) || orderedLists[0] || null;
    return { sidebar, lists: orderedLists, listOrder, defaultList };
  }, [data.lists, data.groups, rememberedListId]);
  const stepsByTask = useMemo(() => {
    const byTask = new Map<string, TaskStep[]>();
    for (const step of Object.values(data.steps)) {
      const bucket = byTask.get(step.taskId);
      if (bucket) bucket.push(step);
      else byTask.set(step.taskId, [step]);
    }
    for (const bucket of byTask.values()) bucket.sort(byPosition);
    return byTask;
  }, [data.steps]);
  const allTasks = useMemo(() => Object.values(data.tasks), [data.tasks]);

  return { userId, today, live, data, ghosts, ...structure, stepsByTask, allTasks, actions };
}

export function TasksProvider({ userId, initial, children }: { userId: string; initial: TaskChanges; children: React.ReactNode }) {
  const store = useStoreValue(userId, initial);
  return (
    <TaskActionsContext value={store.actions}>
      <TasksContext value={store}>{children}</TasksContext>
    </TaskActionsContext>
  );
}
