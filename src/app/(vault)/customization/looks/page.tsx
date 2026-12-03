import type { Metadata } from "next";
import { loadAppearanceProfiles } from "@/lib/data/appearance-profiles";
import { requireUser } from "@/lib/supabase/auth";
import { ProfilesManager } from "../../settings/profiles-manager";
import { SettingsGroup, SettingsHeader } from "../../settings/settings-ui";

export const metadata: Metadata = { title: "Appearance profiles" };

export default async function AppearanceProfilesPage() {
  const profiles = await loadAppearanceProfiles(await requireUser());
  return (
    <>
      <SettingsHeader
        title="Appearance profiles"
        description="Save combinations of your theme, effects, card style, Home presentation and sounds, then switch between them in one click. Applying a profile only changes appearance; your content and other preferences stay exactly as they are."
      />
      <SettingsGroup id="profiles" title="Your profiles">
        <ProfilesManager profiles={profiles} />
      </SettingsGroup>
    </>
  );
}
