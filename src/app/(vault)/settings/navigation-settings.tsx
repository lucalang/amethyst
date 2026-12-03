"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, Ellipsis, GripVertical, House, LibraryBig, Pin, PinOff, Settings, Star, X } from "lucide-react";
import { ClientCollectionIcon } from "@/components/categories/collection-identity-fields";
import { useSlimMode } from "@/components/layout/slim";
import { Button } from "@/components/ui/button";
import { DropSlot, sortRowClass, useListDrag } from "@/components/ui/list-drag";
import { accentStyle } from "@/lib/collection-identity";
import { availablePages, collectionPinId, NAV_GROUPS, pagePinId, resolvePins, type ResolvedPin } from "@/lib/nav-pins";
import { MAX_NAV_PINS, type MobileNavStyle } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { ChoiceSetting, useSetting, type Choice } from "./setting-controls";

export type NavCollection = { id: string; name: string; slug: string; icon: string | null; accent_color: string | null };

function PinGlyph({ pin, className }: { pin: ResolvedPin; className?: string }) {
  if (pin.kind === "collection") return <ClientCollectionIcon icon={pin.icon} className={className} />;
  const Icon = pin.icon;
  return <Icon aria-hidden className={className} />;
}

/**
 * Favorites: pick destinations (pages and collections), then arrange them. The order is the
 * order of the top-bar favorites and the phone dock (whose first three sit in the bar itself).
 */
export function FavoritesSetting({ value, collections, admin, labelId }: { value: string[]; collections: NavCollection[]; admin: boolean; labelId: string }) {
  const slim = useSlimMode();
  const [saved, update] = useSetting("navPins", value);
  const pins = resolvePins(saved, collections, { slim, admin });
  const ids = pins.map((pin) => pin.id);
  const [announcement, setAnnouncement] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const full = ids.length >= MAX_NAV_PINS;

  // Pins that no longer resolve (deleted collections, hidden areas) are dropped on the next change.
  const commit = (next: string[]) => update(next);

  function relocate(id: string, target: number) {
    const from = ids.indexOf(id);
    const to = Math.max(0, Math.min(ids.length - 1, target));
    if (from < 0 || from === to) return null;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, id);
    return next;
  }

  function move(id: string, delta: number, focus: "button" | "handle") {
    const next = relocate(id, ids.indexOf(id) + delta);
    if (!next) return;
    commit(next);
    const pin = pins.find((item) => item.id === id);
    setAnnouncement(`${pin?.label ?? "Favorite"}, position ${next.indexOf(id) + 1} of ${next.length}.`);
    requestAnimationFrame(() => {
      const button = document.getElementById(`fav-${id}-${delta < 0 ? "up" : "down"}`) as HTMLButtonElement | null;
      if (focus === "button" && button && !button.disabled) button.focus();
      else document.getElementById(`fav-${id}-handle`)?.focus();
    });
  }

  function toggle(id: string, label: string) {
    if (ids.includes(id)) {
      commit(ids.filter((item) => item !== id));
      setAnnouncement(`${label} removed from favorites.`);
    } else if (!full) {
      commit([...ids, id]);
      setAnnouncement(`${label} added to favorites, position ${ids.length + 1}.`);
    }
  }

  const { dragId, slot, startDrag, rowStyle } = useListDrag({
    ids,
    containerRef: listRef,
    label: (id) => pins.find((pin) => pin.id === id)?.label ?? "Favorite",
    onAnnounce: setAnnouncement,
    onDrop: (id, to) => {
      const next = relocate(id, to);
      if (next) commit(next);
    },
  });

  function onHandleKey(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      move(id, -1, "handle");
    } else if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      move(id, 1, "handle");
    }
  }

  const pages = availablePages({ slim, admin });

  return (
    <div className="space-y-6">
      <div>
        <p id={`${labelId}-instructions`} className="text-xs text-muted-foreground">
          {pins.length
            ? `${pins.length} of ${MAX_NAV_PINS}. Drag by the handle, use the arrows, or focus a handle and press the arrow keys.`
            : "Nothing pinned yet. Choose up to eight places below."}
        </p>
        {pins.length ? (
          <ol ref={listRef} aria-labelledby={labelId} className={cn("relative mt-3 space-y-1.5", dragId && "cursor-grabbing select-none")}>
            <DropSlot slot={slot} />
            {pins.map((pin, index) => {
              const dragging = dragId === pin.id;
              const accent = pin.kind === "collection" ? accentStyle(pin.accent) : undefined;
              return (
                <li
                  key={pin.id}
                  data-sort-id={pin.id}
                  style={{ ...rowStyle(pin.id), ...accent } as CSSProperties}
                  className={cn("flex min-w-0 items-center gap-1.5 rounded-lg border py-1 pr-1 pl-1", sortRowClass(dragging), !dragging && "border-border bg-surface/50")}
                >
                  <button
                    type="button"
                    id={`fav-${pin.id}-handle`}
                    aria-label={`Reorder ${pin.label}`}
                    aria-describedby={`${labelId}-instructions`}
                    className={cn(
                      "grid size-9 shrink-0 touch-none place-items-center rounded text-muted-foreground transition-colors outline-none hover:bg-amethyst/[0.08] hover:text-amethyst focus-visible:ring-2 focus-visible:ring-ring",
                      dragging ? "cursor-grabbing bg-amethyst/15 text-amethyst" : "cursor-grab",
                    )}
                    title="Drag to reorder"
                    onPointerDown={(event) => startDrag(event, pin.id)}
                    onContextMenu={(event) => event.preventDefault()}
                    onKeyDown={(event) => onHandleKey(event, pin.id)}
                  >
                    <GripVertical aria-hidden className="size-4" />
                  </button>
                  <span aria-hidden className="w-4 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span aria-hidden className={cn("ml-1 grid size-7 shrink-0 place-items-center rounded-md", accent ? "bg-[var(--ca-soft)] text-[var(--ca)]" : "bg-amethyst/10 text-amethyst")}>
                    <PinGlyph pin={pin} className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {pin.label}
                    {index < 3 ? <span className="ml-2 hidden text-xs font-normal text-muted-foreground sm:inline">· In the phone dock</span> : null}
                  </span>
                  <Button id={`fav-${pin.id}-up`} type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-amethyst pointer-coarse:size-9" aria-label={`Move ${pin.label} up`} title="Move up" disabled={index === 0} onClick={() => move(pin.id, -1, "button")}>
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button id={`fav-${pin.id}-down`} type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-amethyst pointer-coarse:size-9" aria-label={`Move ${pin.label} down`} title="Move down" disabled={index === pins.length - 1} onClick={() => move(pin.id, 1, "button")}>
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-rose pointer-coarse:size-9" aria-label={`Remove ${pin.label} from favorites`} title="Remove" onClick={() => toggle(pin.id, pin.label)}>
                    <X aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>

      <div className="space-y-4">
        <p className="text-sm font-medium">Add places</p>
        {full ? <p className="text-xs text-amber-200/80">You have {MAX_NAV_PINS} favorites. Remove one to add another.</p> : null}
        {[...NAV_GROUPS.map((group) => ({ group, items: pages.filter((page) => page.group === group).map((page) => ({ id: pagePinId(page.id), label: page.label, icon: <page.icon aria-hidden className="size-3.5" />, accent: undefined as CSSProperties | undefined })) })),
          {
            group: "Collections",
            items: collections.map((collection) => ({
              id: collectionPinId(collection.id),
              label: collection.name,
              icon: <ClientCollectionIcon icon={collection.icon} className="size-3.5" />,
              accent: accentStyle(collection.accent_color),
            })),
          },
        ]
          .filter((section) => section.items.length > 0)
          .map((section) => (
            <div key={section.group}>
              <p className="mb-2 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">{section.group}</p>
              <ul className="flex flex-wrap gap-1.5">
                {section.items.map((item) => {
                  const pinned = ids.includes(item.id);
                  return (
                    <li key={item.id} className="min-w-0">
                      <button
                        type="button"
                        aria-pressed={pinned}
                        disabled={!pinned && full}
                        onClick={() => toggle(item.id, item.label)}
                        style={item.accent}
                        className={cn(
                          "inline-flex h-8 max-w-56 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-[color,background-color,border-color] outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45 pointer-coarse:h-10",
                          pinned
                            ? item.accent
                              ? "border-[var(--ca-line)] bg-[var(--ca-soft)] text-foreground"
                              : "border-amethyst/45 bg-amethyst/15 text-foreground"
                            : "border-border bg-surface/40 text-muted-foreground hover:border-amethyst/35 hover:text-foreground",
                        )}
                      >
                        <span className={cn("shrink-0", item.accent ? "text-[var(--ca)]" : pinned ? "text-amethyst" : "")}>{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                        {pinned ? <PinOff aria-hidden className="size-3 shrink-0 opacity-70" /> : <Pin aria-hidden className="size-3 shrink-0 opacity-60" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

function DockPreview({ dock }: { dock: boolean }) {
  return (
    <span className="flex w-full max-w-56 flex-col overflow-hidden rounded-md border border-white/10 bg-[#0e0b16]">
      <span className="h-12 bg-[radial-gradient(70%_90%_at_30%_0%,rgb(var(--accent-rgb)/0.28),transparent_70%)]" />
      <span className="flex items-center justify-around border-t border-white/10 bg-white/[0.04] px-1 py-1.5 text-white/70">
        {dock ? (
          <>
            <House className="size-3.5 text-amethyst" />
            <Star className="size-3.5" />
            <LibraryBig className="size-3.5" />
            <Settings className="size-3.5" />
            <Ellipsis className="size-3.5" />
          </>
        ) : (
          <>
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className={cn("h-3.5 w-7 rounded-sm", index === 0 ? "bg-amethyst/40" : "bg-white/15")} />
            ))}
            <Settings className="size-3.5" />
          </>
        )}
      </span>
    </span>
  );
}

const MOBILE_OPTIONS: Choice<MobileNavStyle>[] = [
  { value: "tabs", title: "Collection tabs", description: "The original bar: your collections, shown while you’re in the Archive.", preview: <DockPreview dock={false} /> },
  { value: "dock", title: "Favorites dock", description: "Home, your first three favorites and More (everything else) on every page.", preview: <DockPreview dock /> },
];

export function MobileNavSetting({ value, labelId }: { value: MobileNavStyle; labelId: string }) {
  return <ChoiceSetting settingKey="mobileNav" value={value} labelId={labelId} options={MOBILE_OPTIONS} className="sm:grid-cols-2" />;
}
