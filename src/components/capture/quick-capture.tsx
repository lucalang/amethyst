"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CalendarDays, ListTodo, Loader2, NotebookPen, Plus, Star, Sun } from "lucide-react";
import { toast } from "sonner";
import { ImagePickButton } from "@/components/editor/image-pick-button";
import { useTextareaImages } from "@/components/editor/textarea-images";
import { useSettings } from "@/components/layout/settings-context";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { readLocal, writeLocal } from "@/components/workspace/client-utils";
import { ApiError, apiFetch } from "@/lib/api-client";
import { dateInZone, shiftDate, type TaskList } from "@/lib/tasks/model";
import { cn } from "@/lib/utils";
import { MAX_QUICK_CAPTURE_LENGTH } from "@/lib/validation/quick-notes";

export type CaptureMode = "note" | "task";
type Due = "none" | "today" | "tomorrow";

const MODE_KEY = "archive:capture-mode";
const LIST_KEY = "archive:capture-list";
const draftKey = (place: string, mode: CaptureMode) => `archive:capture-draft:${place}:${mode}`;
const MAX_TASKS = 50;
const MAX_TASK_TITLE = 500;

/** Each non-empty line is one task (list markers like “- ” or “1. ” are dropped). */
function taskTitles(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** The mode used last on this device (browser only). */
export function readCaptureMode(): CaptureMode {
  return readLocal(MODE_KEY) === "task" ? "task" : "note";
}

/**
 * Quick capture: a thought into a new quick note (pasted images included), or one To Do task per
 * line into a list. Typed text is kept on this device until it is saved, so closing loses nothing.
 * Render it in the browser only (it reads that saved text when it starts).
 */
export function QuickCaptureForm({
  place,
  initialMode,
  autoFocus,
  onSaved,
  className,
}: {
  /** Where the form lives; each place keeps its own unsaved text. */
  place: "home" | "dialog";
  initialMode: CaptureMode;
  autoFocus?: boolean;
  onSaved?: (mode: CaptureMode) => void;
  className?: string;
}) {
  const router = useRouter();
  const id = useId();
  const { timeZone } = useSettings();
  const [mode, setModeState] = useState<CaptureMode>(initialMode);
  const [drafts, setDrafts] = useState<Record<CaptureMode, string>>(() => ({
    note: readLocal(draftKey(place, "note")) ?? "",
    task: readLocal(draftKey(place, "task")) ?? "",
  }));
  const draftsRef = useRef(drafts);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [saving, setSaving] = useState(false);
  const [lists, setLists] = useState<TaskList[] | null>(null);
  const [listsError, setListsError] = useState<string | null>(null);
  const [listId, setListId] = useState<string>(() => readLocal(LIST_KEY) ?? "");
  const [myDay, setMyDay] = useState(false);
  const [due, setDue] = useState<Due>("none");
  const [important, setImportant] = useState(false);
  const text = drafts[mode];

  function setText(value: string, which: CaptureMode = mode) {
    const next = { ...draftsRef.current, [which]: value };
    draftsRef.current = next;
    setDrafts(next);
    writeLocal(draftKey(place, which), value || null);
  }

  const images = useTextareaImages({
    textareaRef,
    getValue: () => draftsRef.current.note,
    setValue: (value) => setText(value, "note"),
    onError: (message) => toast.error("Image not added", { description: message }),
  });

  function setMode(next: CaptureMode) {
    setModeState(next);
    writeLocal(MODE_KEY, next);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  const listsRequested = useRef(false);
  const loadLists = () => {
    listsRequested.current = true;
    setListsError(null);
    apiFetch<{ lists: TaskList[] }>("/api/task-lists")
      .then((result) => setLists(result.lists))
      .catch((error) => setListsError(error instanceof ApiError ? error.message : "Couldn’t load your lists."));
  };
  useEffect(() => {
    if (mode === "task" && !listsRequested.current) loadLists();
  }, [mode]);

  const list = lists?.find((candidate) => candidate.id === listId) ?? lists?.[0] ?? null;
  const titles = mode === "task" ? taskTitles(text) : [];
  const tooLong = mode === "note" ? text.length > MAX_QUICK_CAPTURE_LENGTH : titles.some((title) => title.length > MAX_TASK_TITLE);
  const tooMany = titles.length > MAX_TASKS;
  const empty = text.trim() === "";
  const blocked = empty || saving || tooLong || tooMany || (mode === "note" ? images.uploading > 0 : !list);

  async function createList() {
    setSaving(true);
    try {
      const { list: created } = await apiFetch<{ list: TaskList }>("/api/task-lists", { method: "POST", json: { name: "Tasks" } });
      setLists([created]);
      setListId(created.id);
      writeLocal(LIST_KEY, created.id);
    } catch (error) {
      toast.error("List not created", { description: error instanceof ApiError ? error.message : "Try again." });
    } finally {
      setSaving(false);
    }
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (blocked) return;
    setSaving(true);
    try {
      if (mode === "note") {
        const { node } = await apiFetch<{ node: { id: string; name: string } }>("/api/quick-notes", { method: "POST", json: { content: text } });
        setText("", "note");
        toast.success(`Saved “${node.name}” to Quick Notes`, { action: { label: "Open", onClick: () => router.push(`/notes/${node.id}`) } });
      } else if (list) {
        const today = dateInZone(new Date(), timeZone);
        await apiFetch("/api/tasks", {
          method: "POST",
          json: {
            listId: list.id,
            tasks: titles.map((title) => ({ title, completed: false })),
            important,
            dueDate: due === "today" ? today : due === "tomorrow" ? shiftDate(today, 1) : null,
            myDay: myDay ? today : null,
          },
        });
        setText("", "task");
        toast.success(titles.length === 1 ? `Added “${titles[0]}” to ${list.name}` : `Added ${titles.length} tasks to ${list.name}`, {
          action: { label: "Open", onClick: () => router.push(`/tasks/lists/${list.id}`) },
        });
      }
      onSaved?.(mode);
    } catch (error) {
      toast.error(mode === "note" ? "Note not saved" : "Tasks not added", {
        description: `${error instanceof ApiError ? error.message : "Something went wrong."} Your text is still here.`,
      });
    } finally {
      setSaving(false);
    }
  }

  const status = tooLong
    ? mode === "note"
      ? "Too long for a quick note; shorten it to save."
      : `A task can be at most ${MAX_TASK_TITLE} characters.`
    : tooMany
      ? `Add at most ${MAX_TASKS} tasks at once.`
      : mode === "note" && images.uploading
        ? `Uploading ${images.uploading === 1 ? "image" : `${images.uploading} images`}…`
        : mode === "task" && titles.length > 1
          ? `${titles.length} tasks, one per line`
          : null;

  return (
    <form onSubmit={save} className={cn("flex min-w-0 flex-col", className)} aria-busy={saving}>
      <div role="radiogroup" aria-label="Capture" className="mb-2 flex gap-1 self-start rounded-lg bg-foreground/[0.04] p-0.5">
        {(
          [
            { value: "note", label: "Note", icon: NotebookPen },
            { value: "task", label: "Task", icon: ListTodo },
          ] as const
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={mode === option.value}
            onClick={() => setMode(option.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                const next = mode === "note" ? "task" : "note";
                setMode(next);
                (event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`))?.focus();
              }
            }}
            data-mode={option.value}
            tabIndex={mode === option.value ? 0 : -1}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              mode === option.value ? "bg-surface-raised text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <option.icon aria-hidden className="size-3.5" /> {option.label}
          </button>
        ))}
      </div>
      <label htmlFor={`${id}-text`} className="sr-only">
        {mode === "note" ? "Quick note" : "Tasks, one per line"}
      </label>
      <textarea
        ref={textareaRef}
        id={`${id}-text`}
        value={text}
        maxLength={mode === "note" ? MAX_QUICK_CAPTURE_LENGTH : undefined}
        onChange={(event) => setText(event.target.value)}
        onPaste={mode === "note" ? images.onPaste : undefined}
        onDragOver={mode === "note" ? images.onDragOver : undefined}
        onDrop={mode === "note" ? images.onDrop : undefined}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void save();
          }
        }}
        autoFocus={autoFocus}
        rows={4}
        aria-describedby={`${id}-status`}
        placeholder={mode === "note" ? "Capture a thought or paste an image… The first line becomes the note’s name." : "What needs doing? One task per line."}
        className="min-h-28 w-full flex-1 resize-none bg-transparent px-1.5 py-1 text-sm leading-6 outline-none placeholder:text-muted-foreground/80"
      />

      {mode === "task" ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {listsError ? (
            <p role="alert" className="flex items-center gap-2 text-xs text-rose">
              {listsError}
              <button type="button" onClick={loadLists} className="font-medium text-foreground underline-offset-4 hover:underline">
                Try again
              </button>
            </p>
          ) : lists === null ? (
            <span role="status" className="flex h-8 items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 aria-hidden className="size-3.5 animate-spin" /> Loading lists…
            </span>
          ) : lists.length === 0 ? (
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              You don’t have a To Do list yet.
              <Button type="button" size="sm" variant="outline" className="h-7 px-2.5 text-xs" disabled={saving} onClick={() => void createList()}>
                <Plus aria-hidden /> Create “Tasks”
              </Button>
            </p>
          ) : (
            <Select
              value={list?.id}
              onValueChange={(value) => {
                setListId(value);
                writeLocal(LIST_KEY, value);
              }}
            >
              <SelectTrigger className="h-8 max-w-[12rem] min-w-0 text-xs" aria-label="List">
                <ListTodo aria-hidden className="size-3.5 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper" align="start">
                {lists.map((candidate) => (
                  <SelectItem key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Toggle pressed={myDay} onChange={setMyDay} label="My Day" icon={Sun} />
          <Select value={due} onValueChange={(value) => setDue(value as Due)}>
            <SelectTrigger
              className="h-8 w-auto min-w-0 text-xs data-[active=true]:border-amethyst/50 data-[active=true]:text-amethyst"
              aria-label="Due date"
              data-active={due !== "none"}
            >
              <CalendarDays aria-hidden className="size-3.5" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start">
              <SelectItem value="none">No due date</SelectItem>
              <SelectItem value="today">Due today</SelectItem>
              <SelectItem value="tomorrow">Due tomorrow</SelectItem>
            </SelectContent>
          </Select>
          <Toggle pressed={important} onChange={setImportant} label="Important" icon={Star} />
        </div>
      ) : null}

      <div className="mt-2 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-2.5">
        {mode === "note" ? <ImagePickButton onFiles={images.addFiles} className="size-8 shrink-0" /> : null}
        <p id={`${id}-status`} role="status" className={cn("min-w-0 flex-1 truncate text-xs", tooLong || tooMany ? "text-rose" : "text-muted-foreground")}>
          {status ?? (
            <span className="max-sm:hidden">
              <kbd className="rounded border border-white/[0.12] px-1 font-sans text-[11px]">Ctrl</kbd> +{" "}
              <kbd className="rounded border border-white/[0.12] px-1 font-sans text-[11px]">Enter</kbd> to save
            </span>
          )}
        </p>
        <Button type="submit" size="sm" disabled={blocked} className="ml-auto h-8 gap-1.5 px-3">
          {saving ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : mode === "note" ? <NotebookPen aria-hidden className="size-3.5" /> : <Plus aria-hidden className="size-3.5" />}
          {mode === "note" ? "Save note" : titles.length > 1 ? `Add ${titles.length} tasks` : "Add task"}
        </Button>
      </div>
    </form>
  );
}

function Toggle({ pressed, onChange, label, icon: Icon }: { pressed: boolean; onChange: (value: boolean) => void; label: string; icon: typeof Sun }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
        pressed ? "border-amethyst/50 bg-amethyst/10 text-amethyst" : "border-input text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon aria-hidden className={cn("size-3.5", pressed && label === "Important" && "fill-current")} /> {label}
    </button>
  );
}
