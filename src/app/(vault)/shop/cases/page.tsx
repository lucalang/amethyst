import type { Metadata } from "next";
import Link from "next/link";
import { Backpack, Package, Store } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { EntranceScope } from "@/components/layout/entrance-scope";
import { LootboxShop } from "@/components/lootboxes/lootbox-shop";
import { Button } from "@/components/ui/button";
import { loadLootState } from "@/lib/data/inventory";
import { requireUser } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Cases · Shop" };

export default async function CasesShopPage({ searchParams }: { searchParams: Promise<{ case?: string | string[] }> }) {
  const ctx = await requireUser();
  const [state, { case: picked }] = await Promise.all([loadLootState(ctx).catch(() => null), searchParams]);
  return (
    <EntranceScope>
      <PageContainer>
        <PageHeader
          title="Cases"
          icon={Package}
          description="Pick a case, buy it with Coins and open it in your Inventory for cosmetics. Every reward and its exact chance is listed with each case."
          actions={
            <div className="flex gap-2">
              <Button asChild variant="outline" size="sm" className="h-9 px-3">
                <Link href="/shop">
                  <Store aria-hidden />
                  Shop
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="h-9 px-3">
                <Link href="/inventory?tab=cases">
                  <Backpack aria-hidden />
                  Inventory
                </Link>
              </Button>
            </div>
          }
        />
        <LootboxShop state={state} initialCase={typeof picked === "string" ? picked : null} />
      </PageContainer>
    </EntranceScope>
  );
}
