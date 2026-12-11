"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { dayNumber, formatDay } from "./chrono-timing";
import type { VersionDay } from "./version-view";

export const dayId = (date: string) => `versions-${date}`;

/** The day whose versions are at the top of the list right now; the last day once the page cannot scroll further. */
function currentDay(days: readonly VersionDay[]): string | undefined {
  const page = document.documentElement;
  const last = days.at(-1)?.date;
  if (window.scrollY > 0 && window.scrollY + window.innerHeight >= page.scrollHeight - 2) return last;
  let current = days[0]?.date;
  for (const { date } of days) {
    const element = document.getElementById(dayId(date));
    // `scroll-margin-top` is where a jump puts a day, so the same line decides which day is current.
    if (!element || element.getBoundingClientRect().top > parseFloat(getComputedStyle(element).scrollMarginTop) + 24) break;
    current = date;
  }
  return current;
}

/**
 * Every day with versions, grouped by month: click one to jump there. It marks the day being read and reports it
 * through `activeRef`. Its own component so scrolling never re-renders the list.
 */
export function DateRail({ days, activeRef, onJump }: { days: readonly VersionDay[]; activeRef: RefObject<string | undefined>; onJump: (id: string) => void }) {
  const [active, setActive] = useState<string | undefined>();
  const rail = useRef<HTMLElement>(null);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const next = currentDay(days);
      activeRef.current = next;
      setActive(next);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [days, activeRef]);

  // Keep the marked day in view inside the rail itself (sideways on phones) without moving the page.
  useEffect(() => {
    const host = rail.current;
    const button = active && host?.querySelector<HTMLElement>(`[data-day="${active}"]`);
    if (!host || !button) return;
    const outer = host.getBoundingClientRect();
    const inner = button.getBoundingClientRect();
    if (inner.left < outer.left + 72 || inner.right > outer.right - 24) host.scrollLeft += inner.left - outer.left - outer.width / 2;
    if (inner.top < outer.top || inner.bottom > outer.bottom) host.scrollTop += inner.top - outer.top - outer.height / 2;
  }, [active]);

  const months: { label: string; days: VersionDay[] }[] = [];
  for (const day of days) {
    const label = formatDay(dayNumber(day.date)).slice(3);
    const month = months.at(-1);
    if (month?.label === label) month.days.push(day);
    else months.push({ label, days: [day] });
  }

  return (
    <nav ref={rail} aria-label="Jump to a date" className="vl-rail">
      {months.map((month) => (
        <div key={month.label} className="vl-month">
          <button type="button" className="vl-month-name" data-current={month.days.some((day) => day.date === active)} onClick={() => onJump(dayId(month.days[0].date))}>
            {month.label}
          </button>
          <div className="vl-month-days">
            {month.days.map((day) => {
              const label = `${formatDay(dayNumber(day.date))}: ${day.commits.length} ${day.commits.length === 1 ? "version" : "versions"}`;
              return (
                <button key={day.date} type="button" className="vl-date" data-day={day.date} aria-current={day.date === active ? "date" : undefined} aria-label={label} title={label} onClick={() => onJump(dayId(day.date))}>
                  {Number(day.date.slice(8))}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
