import type { Metadata } from "next";
import { isAdmin } from "@/lib/admin";
import { loadPreferences } from "@/lib/data/preferences";
import { requireUser } from "@/lib/supabase/auth";
import { ResetSettingButton } from "../reset-button";
import { SettingsHeader, resetFor } from "../settings-ui";
import { PaletteSettings } from "./palette-settings";

export const metadata: Metadata = { title: "Command palette" };

export default async function CommandPaletteSettingsPage() {
  const ctx = await requireUser();
  const [preferences, admin] = await Promise.all([loadPreferences(ctx), isAdmin(ctx)]);
  const reset = resetFor(preferences, ["paletteHidden", "paletteCompletedTasks"], "everything except completed tasks");

  return (
    <>
      <SettingsHeader
        title="Command palette"
        description="Choose what the palette finds when you search or jump around Amethyst."
        actions={<ResetSettingButton label="Command palette" {...reset} />}
      />
      <PaletteSettings
        hidden={preferences.paletteHidden}
        completedTasks={preferences.paletteCompletedTasks}
        shortcut={preferences.shortcuts.commandPalette}
        admin={admin}
      />
    </>
  );
}
