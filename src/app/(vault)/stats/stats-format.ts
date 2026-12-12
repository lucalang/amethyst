export type StatUnit = "bytes" | "duration";

const decimal = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];

export function formatBytes(bytes: number) {
  let value = bytes;
  let unit = 0;
  while (Math.abs(value) >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit ? decimal.format(value) : Math.round(value).toLocaleString("en")} ${BYTE_UNITS[unit]}`;
}

/** Whole minutes, hours and days ("3h 05m"); under a minute shows seconds. */
export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  if (hours === 0) return `${minutes}m`;
  if (hours < 24) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${Math.floor(hours / 24).toLocaleString("en")}d ${hours % 24}h`;
}

export const formatUnit = (value: number, unit: StatUnit) => (unit === "bytes" ? formatBytes(value) : formatDuration(value));

/** A part of a whole as a whole-number percentage, or a dash when there is no whole. */
export const share = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)}%` : "—");
