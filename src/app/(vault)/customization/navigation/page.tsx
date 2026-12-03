import type { Metadata } from "next";
import { isAdmin } from "@/lib/admin";
import { loadCollections } from "@/lib/data/collections";
import { loadPreferences } from "@/lib/data/preferences";
import { requireUser } from "@/lib/supabase/auth";
import { FavoritesSetting, MobileNavSetting } from "../../settings/navigation-settings";
import { SettingRow, SettingsGroup, SettingsHeader, resetFor } from "../../settings/settings-ui";

export const metadata: Metadata = { title: "Navigation" };

export default async function NavigationPage() {
  const ctx = await requireUser();
  const [preferences, collections, admin] = await Promise.all([loadPreferences(ctx), loadCollections(ctx), isAdmin(ctx)]);

  return (
    <>
      <SettingsHeader
        title="Navigation"
        description="Pin the places you visit most and arrange them in your order. Favorites appear behind the star in the top bar (the first four as quick buttons on wide screens) and in the phone dock."
      />

      <SettingsGroup id="favorites" title="Favorites">
        <SettingRow
          labelId="favorites-label"
          label="Pinned destinations"
          description="Pages and collections, up to eight. Pins for collections you delete or areas you hide disappear on their own."
          reset={resetFor(preferences, ["navPins"], "None")}
        >
          <FavoritesSetting
            value={preferences.navPins}
            labelId="favorites-label"
            admin={admin}
            collections={collections.map(({ id, name, slug, icon, accent_color }) => ({ id, name, slug, icon: icon ?? null, accent_color: accent_color ?? null }))}
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup id="phone" title="On phones">
        <SettingRow
          labelId="mobile-nav-label"
          label="Bottom bar"
          description="Keep the collection tabs, or switch to a dock with Home, your favorites and a More sheet that always reaches the main areas, every collection and Settings."
          reset={resetFor(preferences, ["mobileNav"], "Collection tabs")}
        >
          <MobileNavSetting value={preferences.mobileNav} labelId="mobile-nav-label" />
        </SettingRow>
      </SettingsGroup>
    </>
  );
}
