import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { CollectionIcon } from "@/components/categories/collection-icon";
import { AppShell } from "@/components/layout/app-shell";
import { UsernameGate } from "@/components/layout/username-gate";
import { VaultErrorBoundary } from "@/components/layout/vault-error-boundary";
import { isAdmin } from "@/lib/admin";
import { LATEST_CHANGE_ID } from "@/lib/changelog";
import { loadCollections } from "@/lib/data/collections";
import { loadPreferences, loadProfile } from "@/lib/data/preferences";
import { loadOwnBadges } from "@/lib/data/profiles";
import { loadOwnedCosmetics, toAvatarDecoration } from "@/lib/data/shop";
import { measureServer } from "@/lib/data/timing";
import { isProfileTitleId } from "@/lib/cosmetics";
import { ensureProfile, requireUser } from "@/lib/supabase/auth";
import { AuthShell } from "../(auth)/auth-shell";

type Profile = {
  display_name: string | null;
  avatar_url: string | null;
  avatar_decoration: string | null;
  profile_title: string | null;
  intro_seen_on: string | null;
} | null;

export default async function VaultLayout({ children }: { children: ReactNode }) {
  const ctx = await measureServer("layout.auth", requireUser);
  const loadShell = (profile: () => Promise<Profile>) => Promise.all([
    measureServer("layout.profile", profile),
    measureServer("layout.collections", () => loadCollections(ctx)),
    measureServer("layout.preferences", () => loadPreferences(ctx)),
    measureServer("layout.cosmetics", () => loadOwnedCosmetics(ctx).catch(() => [])),
    isAdmin(ctx),
    loadOwnBadges(ctx).catch(() => []),
    ctx.guest ? 0 : Promise.resolve(ctx.supabase.rpc("inbox_count")).then((result) => result.data ?? 0, () => 0),
  ]);
  let [profile, collections, preferences, owned, admin, badges, inbox] = await loadShell(() => loadProfile(ctx).catch(() => null));
  if (!profile) {
    if (!(await ensureProfile(ctx))) redirect("/auth/session-expired");
    // The cached read above saw no row, so re-read the new profile directly.
    const fresh = async () =>
      (await ctx.supabase.from("users").select("display_name, avatar_url, avatar_decoration, profile_title, intro_seen_on").eq("id", ctx.userId).maybeSingle()).data;
    [profile, collections, preferences, owned, admin, badges, inbox] = await loadShell(fresh);
  }
  // Every account needs a username. Nothing else renders until it has one; saving it revalidates this layout.
  if (profile && !ctx.guest && !profile.display_name?.trim()) {
    // An admin cleared a name that broke the rules: say so instead of the generic welcome.
    const { data: reset } = await ctx.supabase.from("users").select("name_reset_at").eq("id", ctx.userId).maybeSingle();
    return (
      <AuthShell
        title="Pick a username"
        description={
          reset?.name_reset_at
            ? "An admin reset your username because it broke the name rules: no insults, slurs or sexual names. Pick a new one to keep going."
            : "Everyone on Amethyst needs one now. It’s the name other members see on leaderboards and your profile page."
        }
      >
        <UsernameGate />
      </AuthShell>
    );
  }
  const avatarDecoration = toAvatarDecoration(profile?.avatar_decoration);
  const title = isProfileTitleId(profile?.profile_title) ? profile.profile_title : null;
  // The email is never used as a name; it only appears as private account detail.
  const account = { name: profile?.display_name?.trim() || null, avatarUrl: profile?.avatar_url ?? null, decoration: avatarDecoration, email: ctx.email ?? null, admin, guest: ctx.guest, inbox };
  const collectionIcons = Object.fromEntries(collections.map((item) => [item.id, <CollectionIcon key={item.id} icon={item.icon} className="size-full" />]));
  return (
    <AppShell
      account={account}
      collections={collections}
      collectionIcons={collectionIcons}
      userId={ctx.userId}
      introSeenOn={profile?.intro_seen_on ?? null}
      preferences={preferences}
      cosmetics={{ owned, avatarDecoration, badges, title }}
      latestChangeId={LATEST_CHANGE_ID}
    >
      <VaultErrorBoundary>{children}</VaultErrorBoundary>
    </AppShell>
  );
}
