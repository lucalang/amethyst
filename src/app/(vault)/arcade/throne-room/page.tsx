import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThroneRoom } from "@/components/arcade/throne-room/throne-room";
import { PageContainer } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { parseCoinLeaderboard } from "@/lib/gambling-stats";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "The Throne Room · Arcade" };

export default async function ThroneRoomPage() {
  const ctx = await requireUser();
  const { data, error } = await ctx.supabase.rpc("coin_leaderboard", { p_limit: 25 });
  if (error) throw new Error("The Throne Room could not be opened.");

  return (
    <PageContainer className="max-w-6xl">
      <div className="mb-4 flex justify-end">
        <Button asChild variant="outline" size="sm" className="h-9 px-3">
          <Link href="/arcade"><ArrowLeft aria-hidden />Arcade</Link>
        </Button>
      </div>
      <ThroneRoom board={parseCoinLeaderboard(data)} />
    </PageContainer>
  );
}
