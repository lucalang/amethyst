import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InboxView } from "@/components/inbox/inbox-view";
import { inboxSchema } from "@/lib/inbox";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Inbox" };

export default async function InboxRoute() {
  const ctx = await requireUser();
  if (ctx.guest) redirect("/arcade");
  const { data } = await ctx.supabase.rpc("inbox_state");
  const parsed = inboxSchema.safeParse(data);
  return <InboxView initial={parsed.success ? parsed.data : { waiting: [], claimed: [] }} />;
}
