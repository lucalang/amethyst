import { z } from "zod";

/**
 * How a To Do task repeats. Completing it creates the next occurrence (database trigger
 * `tasks_recur`, mirrored by `nextOccurrence` here). `anchor` is the first date of the series:
 * monthly tasks keep its day of the month (the last day in shorter months), yearly ones its date.
 * Weekdays use 0 = Sunday … 6 = Saturday; weeks start on Monday.
 */
export type Recurrence = { unit: "day" | "week" | "month" | "year"; every: number; weekdays?: number[]; anchor: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const recurrenceSchema = z
  .object({
    unit: z.enum(["day", "week", "month", "year"]),
    every: z.number().int().min(1).max(99),
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .transform((days) => [...new Set(days)].sort((a, b) => a - b))
      .optional(),
    anchor: z.string().regex(DATE).refine((value) => value >= "1900-01-01" && value <= "2999-12-31", "Choose a valid date."),
  })
  .strict()
  .transform((value) => (value.unit === "week" && value.weekdays?.length ? value : { unit: value.unit, every: value.every, anchor: value.anchor }));

export function readRecurrence(value: unknown): Recurrence | null {
  const parsed = recurrenceSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const isWorkweek = (days: number[] | undefined) => days?.join(",") === "1,2,3,4,5";

/** "Every day", "Weekdays", "Every 2 weeks on Mon, Thu", "Monthly on the 31st", … */
export function describeRecurrence(rule: Recurrence): string {
  const anchor = parse(rule.anchor);
  const n = rule.every;
  switch (rule.unit) {
    case "day":
      return n === 1 ? "Every day" : `Every ${n} days`;
    case "week": {
      const days = rule.weekdays?.length ? rule.weekdays : [anchor.getUTCDay()];
      if (n === 1 && isWorkweek(days)) return "Weekdays";
      const on = days.length === 1 ? WEEKDAY_LONG[days[0]] : days.map((day) => WEEKDAY_SHORT[day]).join(", ");
      return `${n === 1 ? "Weekly" : `Every ${n} weeks`} on ${on}`;
    }
    case "month":
      return `${n === 1 ? "Monthly" : `Every ${n} months`} on the ${ordinal(anchor.getUTCDate())}`;
    case "year":
      return `${n === 1 ? "Yearly" : `Every ${n} years`} on ${MONTHS[anchor.getUTCMonth()]} ${anchor.getUTCDate()}`;
  }
}

function ordinal(day: number): string {
  const suffix = day % 10 === 1 && day !== 11 ? "st" : day % 10 === 2 && day !== 12 ? "nd" : day % 10 === 3 && day !== 13 ? "rd" : "th";
  return `${day}${suffix}`;
}

const parse = (value: string) => new Date(`${value}T00:00:00Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);
const DAY_MS = 86_400_000;
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
const monday = (date: Date) => addDays(date, -((date.getUTCDay() + 6) % 7));

function monthDate(anchor: Date, monthsAhead: number): Date {
  const year = anchor.getUTCFullYear() + Math.floor((anchor.getUTCMonth() + monthsAhead) / 12);
  const month = (anchor.getUTCMonth() + monthsAhead) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(anchor.getUTCDate(), last)));
}

/**
 * The first occurrence after `after` that is not before `today` (so a task completed late moves
 * to its next date to come, not one already past). Same rules as the database's `_task_next_due`.
 */
export function nextOccurrence(rule: Recurrence, after: string, today: string): string {
  const anchor = parse(rule.anchor);
  let target = addDays(parse(after), 1);
  if (parse(today) > target) target = parse(today);
  if (anchor > target) target = anchor;
  const span = (target.getTime() - anchor.getTime()) / DAY_MS;
  switch (rule.unit) {
    case "day":
      return format(addDays(anchor, Math.ceil(span / rule.every) * rule.every));
    case "week": {
      if (!rule.weekdays?.length) return format(addDays(anchor, Math.ceil(span / (7 * rule.every)) * 7 * rule.every));
      const start = monday(anchor);
      for (let date = target; ; date = addDays(date, 1)) {
        const week = Math.round((monday(date).getTime() - start.getTime()) / (7 * DAY_MS));
        if (week % rule.every === 0 && rule.weekdays.includes(date.getUTCDay())) return format(date);
      }
    }
    case "month":
    case "year": {
      const step = rule.unit === "year" ? 12 * rule.every : rule.every;
      const months = (target.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + target.getUTCMonth() - anchor.getUTCMonth();
      for (let k = Math.max(0, Math.floor(months / step) * step); ; k += step) {
        const date = monthDate(anchor, k);
        if (date >= target) return format(date);
      }
    }
  }
}
