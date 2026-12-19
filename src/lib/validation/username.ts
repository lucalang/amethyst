import { z } from "zod";
import { USERNAME_BLOCKED, usernameAllowed } from "./username-moderation";

export { USERNAME_BLOCKED };

export const MAX_USERNAME_LENGTH = 80;
export const USERNAME_TAKEN = "That username is already taken. Try another one.";

const hasControls = (value: string) => [...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);

/** The public name of an account (`users.display_name`): required, and unique ignoring case (checked by the database). */
export const usernameSchema = z
  .string()
  .trim()
  .min(1, "Pick a username.")
  .max(MAX_USERNAME_LENGTH, `Usernames can be at most ${MAX_USERNAME_LENGTH} characters.`)
  .refine((value) => !hasControls(value), "Usernames cannot contain control characters.")
  .refine(usernameAllowed, USERNAME_BLOCKED);
