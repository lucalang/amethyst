"use client";

import { useState } from "react";
import { Check, ChevronDown, Repeat, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describeDue } from "@/components/workspace/due-date";
import type { Task } from "@/lib/tasks/model";
import { describeRecurrence, isWorkweek, nextOccurrence, type Recurrence } from "@/lib/tasks/recurrence";
import { cn } from "@/lib/utils";
import { useTasks } from "./store";

const CARD =
  "rounded-lg bg-surface/65 shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.07)] transition-[background-color,box-shadow,scale] duration-200 focus-within:shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.45)]";
const WEEKDAYS = [
  { day: 1, short: "M", label: "Monday" },
  { day: 2, short: "T", label: "Tuesday" },
  { day: 3, short: "W", label: "Wednesday" },
  { day: 4, short: "T", label: "Thursday" },
  { day: 5, short: "F", label: "Friday" },
  { day: 6, short: "S", label: "Saturday" },
  { day: 0, short: "S", label: "Sunday" },
];
const UNITS: { value: Recurrence["unit"]; one: string; many: string }[] = [
  { value: "day", one: "day", many: "days" },
  { value: "week", one: "week", many: "weeks" },
  { value: "month", one: "month", many: "months" },
  { value: "year", one: "year", many: "years" },
];

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Repeat a task daily, on weekdays, weekly, monthly, yearly or on a custom schedule. */
export function TaskRepeat({ task }: { task: Task }) {
  const { today, actions } = useTasks();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState<{ every: string; unit: Recurrence["unit"]; weekdays: number[] } | null>(null);
  const rule = task.recurrence;
  // A repeating task needs a date to repeat from: its due date, or today (which becomes its due date).
  const anchor = task.dueDate ?? today;
  const next = rule && today && !task.completedAt ? nextOccurrence(rule, task.dueDate ?? today, today) : null;

  function save(recurrence: Recurrence | null) {
    setOpen(false);
    setCustom(null);
    if (JSON.stringify(recurrence) === JSON.stringify(rule)) return;
    void actions.updateTask(
      task.id,
      { recurrence, ...(recurrence && !task.dueDate && { dueDate: recurrence.anchor }) },
      { failure: "Repeat not saved" },
    );
  }

  const presets: { label: string; rule: Recurrence }[] = anchor
    ? [
        { label: "Daily", rule: { unit: "day", every: 1, anchor } },
        { label: "Weekdays", rule: { unit: "week", every: 1, weekdays: [1, 2, 3, 4, 5], anchor } },
        { label: "Weekly", rule: { unit: "week", every: 1, anchor } },
        { label: "Monthly", rule: { unit: "month", every: 1, anchor } },
        { label: "Yearly", rule: { unit: "year", every: 1, anchor } },
      ]
    : [];
  const every = custom ? Number.parseInt(custom.every, 10) : NaN;
  const customValid = custom !== null && Number.isInteger(every) && every >= 1 && every <= 99;

  return (
    <div className={cn(CARD, "px-3.5 py-2.5")}>
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
        <Repeat aria-hidden className={cn("size-[1.05rem] shrink-0", rule ? "text-amethyst" : "text-muted-foreground")} />
        <Popover
          open={open}
          onOpenChange={(value) => {
            setOpen(value);
            if (!value) setCustom(null);
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={!anchor}
              className="-mx-1 inline-flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-1 text-left text-sm outline-none hover:text-amethyst focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60"
              aria-label={rule ? `Repeats: ${describeRecurrence(rule)}. Change` : "Repeat"}
            >
              <span className={cn("min-w-0 truncate", rule ? "font-medium" : "text-foreground/85")}>{rule ? describeRecurrence(rule) : "Repeat"}</span>
              <ChevronDown aria-hidden className="size-3.5 shrink-0 opacity-60" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-1.5">
            {custom ? (
              <form
                className="grid gap-3 p-1.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!customValid || !anchor) return;
                  const days = custom.unit === "week" && custom.weekdays.length ? custom.weekdays : undefined;
                  save({ unit: custom.unit, every, ...(days && { weekdays: [...days].sort((a, b) => a - b) }), anchor });
                }}
              >
                <p className="text-sm font-medium">Custom repeat</p>
                <div className="flex items-center gap-2">
                  <label htmlFor={`repeat-every-${task.id}`} className="text-sm text-muted-foreground">
                    Every
                  </label>
                  <Input
                    id={`repeat-every-${task.id}`}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    value={custom.every}
                    onChange={(event) => setCustom({ ...custom, every: event.target.value })}
                    aria-invalid={!customValid}
                    className="h-9 w-16"
                    autoFocus
                  />
                  <Select value={custom.unit} onValueChange={(unit) => setCustom({ ...custom, unit: unit as Recurrence["unit"] })}>
                    <SelectTrigger className="h-9 flex-1" aria-label="Repeat unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNITS.map((unit) => (
                        <SelectItem key={unit.value} value={unit.value}>
                          {every === 1 ? unit.one : unit.many}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {custom.unit === "week" ? (
                  <div role="group" aria-label="On these days" className="flex justify-between gap-1">
                    {WEEKDAYS.map(({ day, short, label }) => {
                      const on = custom.weekdays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          aria-pressed={on}
                          aria-label={label}
                          title={label}
                          onClick={() => setCustom({ ...custom, weekdays: on ? custom.weekdays.filter((other) => other !== day) : [...custom.weekdays, day] })}
                          className={cn(
                            "grid size-8 place-items-center rounded-full border text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                            on ? "border-amethyst bg-amethyst text-white" : "border-border text-muted-foreground hover:border-amethyst/50 hover:text-foreground",
                          )}
                        >
                          {short}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                {!customValid ? <p className="text-xs text-rose">Choose a number from 1 to 99.</p> : null}
                <div className="flex justify-end gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={() => setCustom(null)}>
                    Back
                  </Button>
                  <Button type="submit" size="sm" disabled={!customValid}>
                    Save
                  </Button>
                </div>
              </form>
            ) : (
              <div role="group" aria-label="Repeat" className="grid">
                {presets.map((preset) => {
                  const selected =
                    rule !== null &&
                    rule.unit === preset.rule.unit &&
                    rule.every === 1 &&
                    (preset.label === "Weekdays" ? isWorkweek(rule.weekdays) : preset.rule.unit === "week" ? !rule.weekdays?.length : true);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => save(preset.rule)}
                      className="flex h-9 items-center gap-2 rounded-md px-2 text-left text-sm outline-none hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.08]"
                    >
                      <span className="flex-1">
                        {preset.label}
                        <span className="ml-1.5 text-xs text-muted-foreground">{describeRecurrence(preset.rule).replace(/^(Every day|Weekdays)$/, "").replace(/^(Weekly|Monthly|Yearly) /, "")}</span>
                      </span>
                      {selected ? <Check aria-hidden className="size-4 text-amethyst" /> : null}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    setCustom({
                      every: String(rule?.every ?? 1),
                      unit: rule?.unit ?? "week",
                      weekdays: rule?.weekdays ?? (anchor ? [weekday(anchor)] : []),
                    })
                  }
                  className="flex h-9 items-center rounded-md px-2 text-left text-sm outline-none hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.08]"
                >
                  Custom…
                </button>
              </div>
            )}
          </PopoverContent>
        </Popover>
        {rule ? (
          <Button variant="ghost" size="icon-sm" onClick={() => save(null)} aria-label="Stop repeating" title="Stop repeating" className="text-muted-foreground">
            <X aria-hidden />
          </Button>
        ) : null}
      </div>
      {next ? (
        <p className="mt-1 pl-[1.8rem] text-xs text-muted-foreground">
          Completing it adds the next one, due {/^(Today|Tomorrow|Yesterday)$/.test(describeDue(next, today).text) ? describeDue(next, today).text.toLowerCase() : describeDue(next, today).text}.
        </p>
      ) : task.completedAt && task.recurrenceNext ? (
        <p className="mt-1 pl-[1.8rem] text-xs text-muted-foreground">The next occurrence was added to this list.</p>
      ) : null}
    </div>
  );
}
