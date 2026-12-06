"use client";

import Link from "next/link";
import { useSlimMode } from "@/components/layout/slim";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PALETTE_SOURCES, PLACE_AREA_LABELS, PLACE_AREAS, type PaletteHiddenId, type PaletteSource, type PlaceArea } from "@/lib/palette";
import { OPEN_PALETTE_EVENT, shortcutParts } from "@/lib/shortcuts";
import { slimHides } from "@/lib/slim";
import { cn } from "@/lib/utils";
import { useSetting } from "../setting-controls";

const SOURCE_LABELS: Record<PaletteSource, { title: string; description: string }> = {
  recent: { title: "Recently opened", description: "Entries you opened last, before you type. They open where you left off." },
  commands: { title: "Commands", description: "Actions such as New entry." },
  entries: { title: "Entries", description: "Entries in every collection whose title matches." },
  collections: { title: "Collections", description: "Your collections." },
  places: { title: "Places", description: "Every page of Amethyst: games and their shops, Wagers, settings sections and more. Choose the areas below." },
  notes: { title: "Quick notes", description: "Matching quick notes, and your latest ones before you type." },
  lists: { title: "To Do lists", description: "Your lists in To Do." },
  tasks: { title: "To Do tasks", description: "Tasks whose title matches; they open in their list." },
  settings: { title: "Settings", description: "Individual settings, like the search in Settings." },
};

/** Where each area lives, to leave out areas Slim Amethyst hides. */
const AREA_HREF: Record<PlaceArea, string> = { archive: "/collections", todo: "/tasks", arcade: "/arcade", shop: "/shop", explore: "/whats-new", account: "/settings", admin: "/admin" };

/** One labelled switch in a list of options. */
function OptionSwitch({
  id,
  title,
  description,
  checked,
  disabled,
  onChange,
  nested,
}: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  nested?: boolean;
}) {
  return (
    <li className={cn("flex items-start justify-between gap-4 py-3", nested && "ml-4 border-l border-border pl-4", disabled && "opacity-55")}>
      <label htmlFor={id} className={cn("min-w-0", !disabled && "cursor-pointer")}>
        <span className="block text-sm font-medium">{title}</span>
        <span id={`${id}-description`} className="mt-0.5 block text-xs leading-5 text-muted-foreground">
          {description}
        </span>
      </label>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} aria-describedby={`${id}-description`} className="mt-0.5 shrink-0" />
    </li>
  );
}

/** What the command palette lists, and which parts of the app its places come from. */
export function PaletteSettings({ hidden: savedHidden, completedTasks, shortcut, admin }: { hidden: PaletteHiddenId[]; completedTasks: boolean; shortcut: string; admin: boolean }) {
  const slim = useSlimMode();
  const [hidden, setHidden] = useSetting("paletteHidden", savedHidden);
  const [withCompleted, setWithCompleted] = useSetting("paletteCompletedTasks", completedTasks);
  const off = new Set<string>(hidden);
  const toggle = (id: PaletteHiddenId, show: boolean) => setHidden(show ? hidden.filter((item) => item !== id) : [...hidden, id]);
  const placesOff = off.has("source:places");
  const areas = PLACE_AREAS.filter((area: PlaceArea) => (area !== "admin" || admin) && !(slim && slimHides(AREA_HREF[area])));
  const keys = shortcutParts(shortcut).join(" + ");

  return (
    <div className="space-y-4">
      <section aria-labelledby="palette-open-heading" className="ui-panel enter enter-soft p-5 md:p-6">
        <h2 id="palette-open-heading" className="text-base font-semibold">Opening it</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
          {keys ? (
            <>
              Press <kbd className="rounded border border-white/15 px-1.5 py-0.5 text-xs text-foreground">{keys}</kbd> anywhere (in a note, that key inserts a link instead), use the search button in the top bar, or choose Search and commands in the account menu on phones.
            </>
          ) : (
            "The shortcut is turned off. Use the search button in the top bar, or Search and commands in the account menu on phones."
          )}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" className="h-9 px-3" onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}>
            Try it now
          </Button>
          <Button asChild variant="outline" className="h-9 px-3">
            <Link href="/settings/shortcuts#shortcut-commandPalette">Change the shortcut</Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="palette-sources-heading" className="ui-panel enter enter-soft p-5 md:p-6">
        <h2 id="palette-sources-heading" className="text-base font-semibold">What it shows</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">Turn off anything you don’t want in the results. Changes apply the next time you open the palette.</p>
        <ul className="mt-3 divide-y divide-border">
          {PALETTE_SOURCES.map((source) => (
            <OptionSwitch
              key={source}
              id={`palette-source-${source}`}
              title={SOURCE_LABELS[source].title}
              description={SOURCE_LABELS[source].description}
              checked={!off.has(`source:${source}`)}
              onChange={(show) => toggle(`source:${source}`, show)}
            />
          )).flatMap((row, index) =>
            PALETTE_SOURCES[index] === "tasks"
              ? [
                  row,
                  <OptionSwitch
                    key="completed"
                    id="palette-completed-tasks"
                    nested
                    title="Include completed tasks"
                    description="Off by default, so finished tasks don’t crowd the results."
                    checked={withCompleted}
                    disabled={off.has("source:tasks")}
                    onChange={setWithCompleted}
                  />,
                ]
              : [row],
          )}
        </ul>
      </section>

      <section aria-labelledby="palette-areas-heading" className={cn("ui-panel enter enter-soft p-5 md:p-6", placesOff && "opacity-70")}>
        <h2 id="palette-areas-heading" className="text-base font-semibold">Places from</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
          {placesOff ? "Places are turned off above." : "The parts of Amethyst whose pages you can jump to, e.g. type “wagers” to go straight to Wagers."}
        </p>
        <ul className="mt-3 divide-y divide-border">
          {areas.map((area) => (
            <OptionSwitch
              key={area}
              id={`palette-area-${area}`}
              title={PLACE_AREA_LABELS[area].title}
              description={PLACE_AREA_LABELS[area].description}
              checked={!off.has(`area:${area}`)}
              disabled={placesOff}
              onChange={(show) => toggle(`area:${area}`, show)}
            />
          ))}
        </ul>
      </section>
    </div>
  );
}
