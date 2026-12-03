"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Loader2, MoreHorizontal, Pencil, RefreshCw, Save, Sparkles, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { useCosmetics } from "@/components/layout/cosmetics-context";
import { useSettings } from "@/components/layout/settings-context";
import { errorMessage } from "@/components/workspace/client-utils";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api-client";
import {
  captureLook,
  lookMatches,
  lookSummary,
  MAX_APPEARANCE_PROFILES,
  MAX_PROFILE_NAME,
  PROFILE_GROUPS,
  profileNameSchema,
  usableLook,
  type AppearanceProfile,
  type ProfileLook,
  type SkippedSetting,
} from "@/lib/appearance-profiles";
import { cn } from "@/lib/utils";
import { CardStylePreview } from "./appearance-controls";
import "@/components/home/ambient-scene.css";

/** A miniature of the look: its theme's colours and its card style. */
function LookPreview({ look, fallbackTheme }: { look: ProfileLook; fallbackTheme: string }) {
  return (
    <div aria-hidden data-theme-preview={look.theme ?? fallbackTheme} className="relative overflow-hidden rounded-lg border border-border">
      <div className="flex items-center gap-1.5 border-b border-border px-2.5 py-1.5" style={{ background: "color-mix(in oklab, var(--background) 85%, var(--primary))" }}>
        <span className="size-2 rounded-full" style={{ background: "var(--primary)" }} />
        <span className="h-1.5 w-10 rounded-full" style={{ background: "color-mix(in oklab, var(--foreground) 55%, transparent)" }} />
        <span className="ml-auto h-1.5 w-6 rounded-full" style={{ background: "var(--rose, var(--primary))" }} />
      </div>
      <div className={cn("relative flex min-h-24 items-center px-4 py-3", look.homeAmbient && look.homeAmbient !== "none" && "scene-thumb")} data-scene={look.homeAmbient && look.homeAmbient !== "none" ? look.homeAmbient : undefined}>
        <span className="relative w-full">
          <CardStylePreview style={look.cardStyle ?? "classic"} />
        </span>
      </div>
    </div>
  );
}

function describeSkipped(skipped: SkippedSetting[]) {
  return skipped.map((item) => item.reason).join("; ");
}

/** Save, name, apply, update and delete appearance profiles. */
export function ProfilesManager({ profiles }: { profiles: AppearanceProfile[] }) {
  const router = useRouter();
  const preferences = useSettings();
  const { owned } = useCosmetics();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AppearanceProfile | null>(null);
  const [overwriting, setOverwriting] = useState<AppearanceProfile | null>(null);
  const current = captureLook(preferences);
  const full = profiles.length >= MAX_APPEARANCE_PROFILES;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const parsed = profileNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the name.");
    setSaving(true);
    setError(null);
    try {
      await apiFetch("/api/appearance-profiles", { method: "POST", json: { name: parsed.data } });
      toast.success(`Saved “${parsed.data}”.`);
      setName("");
      router.refresh();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function run(id: string, action: () => Promise<void>) {
    setBusy(id);
    try {
      await action();
    } catch (actionError) {
      toast.error(errorMessage(actionError));
    } finally {
      setBusy(null);
    }
  }

  const apply = (profile: AppearanceProfile) =>
    run(profile.id, async () => {
      const result = await apiFetch<{ applied: string[]; skipped: SkippedSetting[] }>(`/api/appearance-profiles/${profile.id}/apply`, { method: "POST" });
      if (result.skipped.length) toast.warning(`Applied “${profile.name}”, keeping your current choice where ${describeSkipped(result.skipped)}.`);
      else toast.success(`Applied “${profile.name}”.`);
      router.refresh();
    });

  const rename = (profile: AppearanceProfile, next: string) =>
    run(profile.id, async () => {
      const parsed = profileNameSchema.safeParse(next);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the name.");
      if (parsed.data !== profile.name) await apiFetch(`/api/appearance-profiles/${profile.id}`, { method: "PATCH", json: { name: parsed.data } });
      setRenaming(null);
      router.refresh();
    });

  const overwrite = (profile: AppearanceProfile) =>
    run(profile.id, async () => {
      await apiFetch(`/api/appearance-profiles/${profile.id}`, { method: "PATCH", json: { captureCurrent: true } });
      toast.success(`“${profile.name}” now matches your current look.`);
      setOverwriting(null);
      router.refresh();
    });

  const remove = (profile: AppearanceProfile) =>
    run(profile.id, async () => {
      await apiFetch(`/api/appearance-profiles/${profile.id}`, { method: "DELETE" });
      toast.success(`Deleted “${profile.name}”.`);
      setDeleting(null);
      router.refresh();
    });

  return (
    <div className="space-y-6">
      <form onSubmit={save} className="ui-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="w-full shrink-0 sm:w-56">
          <LookPreview look={current} fallbackTheme={preferences.theme} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label htmlFor="profile-name" className="block text-sm font-medium">
            Save your current look
          </label>
          <p className="text-xs text-muted-foreground">{lookSummary(current).join(" · ")}</p>
          <div className="flex flex-wrap gap-2">
            <Input
              id="profile-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={MAX_PROFILE_NAME}
              placeholder="e.g. Late-night reading"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "profile-name-error" : undefined}
              disabled={saving || full}
              className="h-10 min-w-0 flex-1 sm:max-w-72"
            />
            <Button type="submit" className="h-10 gap-2 px-4" disabled={saving || full || !name.trim()}>
              {saving ? <Loader2 aria-hidden className="animate-spin" /> : <Save aria-hidden />} Save profile
            </Button>
          </div>
          {error ? (
            <p id="profile-name-error" role="alert" className="text-xs text-rose">
              {error}
            </p>
          ) : full ? (
            <p className="text-xs text-amber-200/80">You have {MAX_APPEARANCE_PROFILES} profiles. Delete one to save another.</p>
          ) : null}
        </div>
      </form>

      {profiles.length ? (
        <ul aria-label="Saved profiles" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {profiles.map((profile) => {
            const active = lookMatches(profile.look, preferences);
            const { skipped } = usableLook(profile.look, owned);
            const pending = busy === profile.id;
            return (
              <li key={profile.id} data-selected={active} className="ui-card flex min-w-0 flex-col gap-3 p-3.5">
                <LookPreview look={profile.look} fallbackTheme={preferences.theme} />
                <div className="flex min-w-0 items-start gap-2">
                  <div className="min-w-0 flex-1">
                    {renaming === profile.id ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void rename(profile, String(new FormData(event.currentTarget).get("name") ?? ""));
                        }}
                        className="flex gap-1.5"
                      >
                        <Input name="name" defaultValue={profile.name} maxLength={MAX_PROFILE_NAME} aria-label={`New name for ${profile.name}`} autoFocus className="h-8 text-sm" onKeyDown={(event) => event.key === "Escape" && setRenaming(null)} />
                        <Button type="submit" size="icon-sm" aria-label="Save name" disabled={pending}>
                          <Check aria-hidden />
                        </Button>
                      </form>
                    ) : (
                      <p className="flex items-center gap-2 truncate text-sm font-semibold">
                        <span className="truncate">{profile.name}</span>
                        {active ? <span className="shrink-0 rounded-full bg-amethyst/15 px-2 py-0.5 text-[10px] font-semibold text-amethyst ring-1 ring-amethyst/30">In use</span> : null}
                      </p>
                    )}
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{lookSummary(profile.look).join(" · ") || "No appearance settings"}</p>
                  </div>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`More actions for ${profile.name}`} disabled={pending}>
                        <MoreHorizontal aria-hidden />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-60">
                      <DropdownMenuItem onSelect={() => setRenaming(profile.id)}>
                        <Pencil aria-hidden /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setOverwriting(profile)}>
                        <RefreshCw aria-hidden /> Update to current look
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(profile)}>
                        <Trash2 aria-hidden /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {skipped.length ? (
                  <p className="flex items-start gap-1.5 rounded-md border border-amber-300/20 bg-amber-300/[0.06] px-2 py-1.5 text-[11px] leading-4 text-amber-100/85">
                    <AlertTriangle aria-hidden className="mt-px size-3 shrink-0" />
                    <span>Partly available: {describeSkipped(skipped)}. Applying keeps your current choice there.</span>
                  </p>
                ) : null}
                <Button type="button" variant={active ? "outline" : "default"} className="mt-auto h-9 gap-2" disabled={pending} onClick={() => void apply(profile)}>
                  {pending ? <Loader2 aria-hidden className="animate-spin" /> : active ? <Sparkles aria-hidden /> : <Wand2 aria-hidden />}
                  {active ? "Apply again" : "Apply"}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed border-white/[0.1] px-4 py-6 text-center text-sm text-muted-foreground">
          No profiles yet. Set things up the way you like in Themes, Artwork frames and Appearance, then save it here.
        </p>
      )}

      <details className="rounded-lg border border-border px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium">What a profile includes</summary>
        <ul className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
          {PROFILE_GROUPS.map((group) => (
            <li key={group.id}>
              <span className="font-medium text-foreground">{group.label}:</span> {group.keys.length} setting{group.keys.length === 1 ? "" : "s"}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Never included: your collections and entries, Home sections, greeting, featured item, widgets, favorites, shortcuts, startup, time zone and editor text settings.</p>
      </details>

      <AlertDialog open={Boolean(overwriting)} onOpenChange={(open) => !open && setOverwriting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update “{overwriting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>The profile will be replaced with your current look. Nothing else changes.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button type="button" disabled={busy === overwriting?.id} onClick={() => overwriting && void overwrite(overwriting)}>
              Update profile
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Your current appearance stays as it is.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button type="button" variant="destructive" disabled={busy === deleting?.id} onClick={() => deleting && void remove(deleting)}>
              Delete
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
