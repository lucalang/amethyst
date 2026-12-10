"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { GUEST_HOME } from "@/lib/guest";
import { STARTUP_COOKIE, STARTUP_PATH, startupCookieOptions } from "@/lib/startup";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validation/redirect";
import { USERNAME_TAKEN, usernameSchema } from "@/lib/validation/username";

export type AuthState = {
  status: "idle" | "error" | "success" | "unconfirmed";
  message?: string;
  email?: string;
  username?: string;
  fieldErrors?: Record<string, string>;
};

const emailSchema = z.email("Enter a valid email address.").max(320);

/** Mirrors the Supabase password policy (minimum_password_length, letters_digits). */
const newPasswordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(128, "Use at most 128 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/\d/, "Include at least one digit.");

/** Where email links land (see auth/confirm/route.ts); `type` tells the route what a PKCE `?code=` link was for. */
const confirmUrl = (next: string, type?: "recovery") =>
  `${serverEnv().APP_URL}/auth/confirm?${type ? `type=${type}&` : ""}next=${encodeURIComponent(next)}`;

function destination(next: unknown) {
  return safeNextPath(next);
}

export async function signInWithPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const parsed = z.object({ email: emailSchema, password: z.string().min(1, "Enter your password.").max(200) }).safeParse({
    email,
    password: formData.get("password"),
  });
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Enter your email and password.", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { status: "unconfirmed", message: "Confirm your email address first. Use the link we sent when you signed up.", email };
    }
    if (error.status === 429) return { status: "error", message: "Too many attempts. Wait a moment and try again.", email };
    return { status: "error", message: "Invalid email or password.", email };
  }

  const { error: profileError } = await supabase.rpc("ensure_profile");
  if (profileError) return { status: "error", message: "Signed in, but your profile could not be created. Try again.", email };
  const next = destination(formData.get("next"));
  (await cookies()).set(STARTUP_COOKIE, "1", startupCookieOptions(serverEnv().APP_URL.startsWith("https:")));
  redirect(next === "/" ? STARTUP_PATH : next);
}

/** Starts (or resumes) an anonymous guest session limited to the Arcade. */
export async function continueAsGuest(): Promise<AuthState> {
  const supabase = await createClient();
  const { data: current } = await supabase.auth.getClaims();
  if (current?.claims?.is_anonymous !== true) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) {
      if (error.status === 429) return { status: "error", message: "Too many guest sessions were started from this network. Try again later or sign in." };
      return { status: "error", message: "Guest play isn't available right now. Sign in or create an account instead." };
    }
    const { error: profileError } = await supabase.rpc("ensure_profile");
    if (profileError) return { status: "error", message: "The guest session couldn't be set up. Try again." };
  }
  (await cookies()).set(STARTUP_COOKIE, "1", startupCookieOptions(serverEnv().APP_URL.startsWith("https:")));
  redirect(GUEST_HOME);
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const parsed = z
    .object({ username: usernameSchema, email: emailSchema, password: newPasswordSchema, confirm: z.string() })
    .refine((value) => value.password === value.confirm, { message: "Passwords do not match.", path: ["confirm"] })
    .safeParse({ username, email, password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Check the highlighted fields.", fieldErrors, email, username };
  }

  const supabase = await createClient();
  const { data: free } = await supabase.rpc("username_available", { p_name: parsed.data.username });
  if (free === false) return { status: "error", message: "Check the highlighted fields.", fieldErrors: { username: USERNAME_TAKEN }, email, username };
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    // ensure_profile() claims the username when the confirmed account first signs in.
    options: { emailRedirectTo: confirmUrl("/"), data: { username: parsed.data.username } },
  });
  if (error) {
    if (error.code === "weak_password") return { status: "error", message: error.message, fieldErrors: { password: error.message }, email, username };
    if (error.code === "signup_disabled") return { status: "error", message: "Registration is currently closed.", email, username };
    if (error.status === 429) return { status: "error", message: "Too many sign-up emails were sent. Try again later.", email, username };
    return { status: "error", message: "Could not create the account. Try again.", email, username };
  }

  if (data.session) {
    // Email confirmation is disabled in this environment: the account is ready.
    await supabase.rpc("ensure_profile");
    redirect("/");
  }
  // Same answer whether or not the address was already registered (no account enumeration).
  return { status: "success", message: `We sent a confirmation link to ${parsed.data.email}. Open it to activate your account.`, email };
}

export async function resendConfirmation(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = emailSchema.safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email: parsed.data, options: { emailRedirectTo: confirmUrl("/") } });
  if (error?.status === 429) return { status: "error", message: "Please wait a moment before requesting another email.", email: parsed.data };
  return { status: "success", message: "If that account still needs confirming, a new link is on its way.", email: parsed.data };
}

export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = emailSchema.safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: confirmUrl("/auth/reset-password", "recovery") });
  if (error?.status === 429) return { status: "error", message: "Please wait a moment before requesting another email.", email: parsed.data };
  return { status: "success", message: "If an account exists for that address, a password reset link is on its way.", email: parsed.data };
}

export async function completePasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = z
    .object({ password: newPasswordSchema, confirm: z.string() })
    .refine((value) => value.password === value.confirm, { message: "Passwords do not match.", path: ["confirm"] })
    .safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the highlighted fields.", fieldErrors };
  }

  const supabase = await createClient();
  // The recovery link signed this browser in; without that session there is nothing to update.
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims?.sub || session.claims.is_anonymous === true) {
    return { status: "error", message: "Your reset link has expired. Request a new one below.", fieldErrors: { link: "expired" } };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { status: "error", message: "That's your current password. Choose a different one.", fieldErrors: { password: "same" } };
    if (error.code === "weak_password") return { status: "error", message: error.message, fieldErrors: { password: error.message } };
    if (error.status === 401 || error.code === "session_not_found" || error.code === "session_expired") {
      return { status: "error", message: "Your reset link has expired. Request a new one below.", fieldErrors: { link: "expired" } };
    }
    if (error.status === 429) return { status: "error", message: "Too many attempts. Wait a moment and try again." };
    return { status: "error", message: "Could not update your password. Try again." };
  }

  // The user stays signed in; the next page they open is their usual start page.
  (await cookies()).set(STARTUP_COOKIE, "1", startupCookieOptions(serverEnv().APP_URL.startsWith("https:")));
  return { status: "success", message: "Your password has been changed." };
}

export async function sendMagicLink(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = emailSchema.safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };
  const supabase = await createClient();
  // Magic links only sign in existing accounts; registration uses the sign-up form.
  await supabase.auth.signInWithOtp({ email: parsed.data, options: { shouldCreateUser: false, emailRedirectTo: confirmUrl("/") } });
  return { status: "success", message: "If an account exists for that address, a sign-in link is on its way.", email: parsed.data };
}
