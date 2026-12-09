import { readLocal } from "@/components/workspace/client-utils";

export type CaptureMode = "note" | "task";

export const CAPTURE_MODE_KEY = "archive:capture-mode";

/** The mode used last on this device (browser only). */
export function readCaptureMode(): CaptureMode {
  return readLocal(CAPTURE_MODE_KEY) === "task" ? "task" : "note";
}
