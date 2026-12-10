"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { chooseUsername } from "@/app/(vault)/settings/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_USERNAME_LENGTH } from "@/lib/validation/username";

/** Shown instead of the app until the account has a username. */
export function UsernameGate() {
  const [state, action, pending] = useActionState(chooseUsername, { status: "idle" });
  const failed = state.status === "error";
  return (
    <>
      <form action={action} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="username">Username</Label>
          <Input
            id="username"
            name="username"
            defaultValue={state.value}
            key={state.value}
            maxLength={MAX_USERNAME_LENGTH}
            autoComplete="nickname"
            autoFocus
            required
            className="h-10"
            aria-invalid={failed}
            aria-describedby="username-hint"
          />
          <p id="username-hint" role="status" className={failed ? "text-xs text-rose" : "text-xs text-muted-foreground"}>
            {failed ? state.message : "It must be unique. You can change it later in Settings → Profile."}
          </p>
        </div>
        <Button type="submit" className="h-10 w-full" disabled={pending}>
          {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
          Continue
        </Button>
      </form>
      <form action="/auth/signout" method="post" className="mt-3">
        <Button type="submit" variant="ghost" className="w-full text-muted-foreground">
          Sign out
        </Button>
      </form>
    </>
  );
}
