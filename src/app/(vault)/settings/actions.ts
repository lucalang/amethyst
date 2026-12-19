"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAccount as requireUser } from "@/lib/supabase/auth";
import { AVATAR_DECORATION_IDS, MAX_PROFILE_BADGES, PROFILE_BADGE_IDS, PROFILE_TITLE_IDS } from "@/lib/cosmetics";
import { artworkUrl } from "@/lib/validation/entries";
import { USERNAME_BLOCKED, USERNAME_TAKEN, usernameSchema } from "@/lib/validation/username";

export type FormState = { status: "idle" | "success" | "error"; message?: string };

const hasControls = (value: string) => [...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);

/** Claims a username for an account that has none yet (see UsernameGate). `value` refills the field after an error. */
export async function chooseUsername(_prev: FormState & { value?: string }, formData: FormData): Promise<FormState & { value?: string }> {
  const ctx = await requireUser();
  const value = String(formData.get("username") ?? "");
  const parsed = usernameSchema.safeParse(value);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Pick a username.", value };
  const { error } = await ctx.supabase.from("users").update({ display_name: parsed.data }).eq("id", ctx.userId);
  if (error) return { status: "error", message: error.code === "23505" ? USERNAME_TAKEN : error.hint === "username_blocked" ? USERNAME_BLOCKED : "Could not save your username. Try again.", value };
  revalidatePath("/", "layout");
  return { status: "success" };
}

const profileSchema = z.object({
  displayName: usernameSchema,
  motto: z
    .string()
    .transform((value) => value.replace(/\s+/g, " ").trim())
    .pipe(z.string().max(160, "Keep your motto to 160 characters.").refine((value) => !hasControls(value), "Mottos cannot contain control characters."))
    .transform((value) => value || null),
  avatarUrl: artworkUrl.transform((value) => value || null),
  avatarDecoration: z.union([z.literal(""), z.enum(AVATAR_DECORATION_IDS)]).transform((value) => value || null),
  profileBadges: z
    .array(z.enum(PROFILE_BADGE_IDS))
    .max(MAX_PROFILE_BADGES, `You can wear up to ${MAX_PROFILE_BADGES} badges.`)
    .refine((ids) => new Set(ids).size === ids.length, "Each badge can only be worn once."),
  profileTitle: z.union([z.literal(""), z.enum(PROFILE_TITLE_IDS)]).transform((value) => value || null),
});

/** Profile details (name, avatar, motto, flair) shown on the member profile page. Sign-in email and password are handled separately. */
export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireUser();
  const parsed = profileSchema.safeParse({
    displayName: formData.get("displayName") ?? "",
    motto: formData.get("motto") ?? "",
    avatarUrl: formData.get("avatarUrl") ?? "",
    avatarDecoration: formData.get("avatarDecoration") ?? "",
    profileBadges: formData.getAll("profileBadges"),
    profileTitle: formData.get("profileTitle") ?? "",
  });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Check your profile details." };

  const { error } = await ctx.supabase
    .from("users")
    .update({
      display_name: parsed.data.displayName,
      motto: parsed.data.motto,
      avatar_url: parsed.data.avatarUrl,
      avatar_decoration: parsed.data.avatarDecoration,
      profile_title: parsed.data.profileTitle,
    })
    .eq("id", ctx.userId);
  const badges = error ? null : await ctx.supabase.rpc("set_profile_badges", { p_badges: parsed.data.profileBadges });
  if (error?.hint === "cosmetic_not_owned" || badges?.error?.hint === "cosmetic_not_owned") return { status: "error", message: "One of those isn't in your collection yet. Decorations come from the Shop; badges and titles from the Vault." };
  if (error?.code === "23505") return { status: "error", message: USERNAME_TAKEN };
  if (error?.hint === "username_blocked") return { status: "error", message: USERNAME_BLOCKED };
  if (error || badges?.error) return { status: "error", message: "Could not save your profile." };
  revalidatePath("/", "layout");
  return { status: "success", message: "Profile saved." };
}

const passwordSchema = z
  .object({
    password: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(128)
      .regex(/[A-Za-z]/, "Include a letter.")
      .regex(/\d/, "Include a digit."),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, { message: "Passwords do not match.", path: ["confirm"] });

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireUser();
  const parsed = passwordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid password." };

  const { error } = await ctx.supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: error.message.includes("different") ? error.message : "Could not update password." };
  return { status: "success", message: "Password updated." };
}
