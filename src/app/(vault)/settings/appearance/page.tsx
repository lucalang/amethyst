import type { Metadata } from "next";
import { loadPreferences } from "@/lib/data/preferences";
import { DEFAULT_SETTINGS } from "@/lib/preferences";
import { requireUser } from "@/lib/supabase/auth";
import { ButtonShapeSetting, CardStyleSetting, CollectionNavSetting, DensitySetting, HoverScaleSetting, IntroFrequencySetting, MotionSetting } from "../appearance-controls";
import { CardInfoSetting } from "../card-info-setting";
import { PinStyleSetting } from "../pin-style-setting";
import { SwitchSetting } from "../setting-controls";
import { SettingRow, SettingsGroup, SettingsHeader, resetFor } from "../settings-ui";

export const metadata: Metadata = { title: "Appearance" };

export default async function AppearancePage() {
  const preferences = await loadPreferences(await requireUser());

  return (
    <>
      <SettingsHeader
        title="Appearance"
        description="Motion, effects, button shape and how your library is laid out. Changes follow your account to every device. Colors and fonts are in Themes."
      />

      <SettingsGroup id="motion" title="Motion and effects">
        <div className="space-y-8">
          <SettingRow
            labelId="motion-label"
            label="Animation intensity"
            description="How much the interface moves. Your system’s reduced-motion setting is always respected."
            reset={resetFor(preferences, ["motion"], "Full")}
          >
            <MotionSetting value={preferences.motion} labelId="motion-label" />
          </SettingRow>
          <SettingRow
            labelId="intro-frequency-label"
            label="Opening animation"
            description="How often the logo animation plays when you open the app. Moving between pages never replays it."
            reset={resetFor(preferences, ["introFrequency"], "Once per day")}
          >
            <IntroFrequencySetting value={preferences.introFrequency} labelId="intro-frequency-label" />
          </SettingRow>
          <SettingRow
            labelId="shine-label"
            label="Card shine"
            description="The light sweep across a cover when you hover it."
            reset={resetFor(preferences, ["cardShine"], "On")}
          >
            <SwitchSetting settingKey="cardShine" value={preferences.cardShine} labelId="shine-label" onLabel="Shine on" offLabel="Shine off" />
          </SettingRow>
          <SettingRow
            labelId="special-pages-label"
            label="Special page designs"
            description="The bespoke looks of Version History (the chronometer), Achievements (the Trophy Room), the Vault and the Admin panel. Turn off to show them in the standard page style."
            reset={resetFor(preferences, ["specialPages"], "On")}
          >
            <SwitchSetting
              settingKey="specialPages"
              value={preferences.specialPages}
              labelId="special-pages-label"
              onLabel="Special designs on"
              offLabel="Standard pages"
            />
          </SettingRow>
          <SettingRow
            labelId="hover-scale-label"
            label="Hover scaling"
            description="How much a cover grows when you point at it."
            reset={resetFor(preferences, ["hoverScale"], `${DEFAULT_SETTINGS.hoverScale}%`)}
          >
            <HoverScaleSetting value={preferences.hoverScale} labelId="hover-scale-label" />
          </SettingRow>
        </div>
      </SettingsGroup>

      <SettingsGroup id="interface" title="Interface">
        <SettingRow
          labelId="button-shape-label"
          label="Button shape"
          description="The corners of every button across the app: icon buttons, pills, tabs, menus and the special page designs too. Cards, artwork and game pieces keep their own shape."
          reset={resetFor(preferences, ["buttonShape"], "Soft")}
        >
          <ButtonShapeSetting value={preferences.buttonShape} labelId="button-shape-label" />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup id="library" title="Library">
        <div className="space-y-8">
          <SettingRow
            labelId="collection-nav-label"
            label="Collections in the top bar"
            description="Show every collection as a tab, or switch between them from one dropdown. Phones keep the bottom tab bar either way."
            reset={resetFor(preferences, ["collectionNav"], "Tabs")}
          >
            <CollectionNavSetting value={preferences.collectionNav} labelId="collection-nav-label" />
          </SettingRow>
          <SettingRow
            labelId="density-label"
            label="Library density"
            description="Cover size and spacing in your collections."
            reset={resetFor(preferences, ["libraryDensity"], "Comfortable")}
          >
            <DensitySetting value={preferences.libraryDensity} labelId="density-label" />
          </SettingRow>
          <SettingRow
            labelId="card-style-label"
            label="Library card style"
            description="How cards in a collection’s cover gallery arrange the cover, title, progress and labels. Density, cover details and card information below still apply; list and table layouts are unchanged."
            reset={resetFor(preferences, ["cardStyle"], "Classic")}
          >
            <CardStyleSetting value={preferences.cardStyle} labelId="card-style-label" />
          </SettingRow>
          <SettingRow
            labelId="pin-style-label"
            label="Cover details"
            description="Show pins and progress on the artwork, or keep covers clean with details below."
            reset={resetFor(preferences, ["pinStyle"], "On the artwork")}
          >
            <PinStyleSetting value={preferences.pinStyle} labelId="pin-style-label" />
          </SettingRow>
          <SettingRow
            labelId="card-info-label"
            label="Card information"
            description="Which details appear on collection cards. This doesn’t change your cover details style above."
            reset={resetFor(preferences, ["cardTitle", "cardLabels", "cardProgress"], "Standard")}
          >
            <CardInfoSetting
              labelId="card-info-label"
              value={{ cardTitle: preferences.cardTitle, cardLabels: preferences.cardLabels, cardProgress: preferences.cardProgress }}
            />
          </SettingRow>
        </div>
      </SettingsGroup>
    </>
  );
}
