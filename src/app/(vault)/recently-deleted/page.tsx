import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { RecentlyDeleted } from "@/components/trash/recently-deleted";
import { loadRecentlyDeleted } from "@/lib/data/trash";
import { requireAccount } from "@/lib/supabase/auth";
import { TRASH_DAYS } from "@/lib/trash";

export const metadata: Metadata = { title: "Recently deleted" };

export default async function RecentlyDeletedPage() {
  const ctx = await requireAccount();
  const { items, destinations } = await loadRecentlyDeleted(ctx);
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        title="Recently deleted"
        description={`Put back collections, entries, files, labels, quick notes and To Do tasks deleted in the last ${TRASH_DAYS} days.`}
        icon={Trash2}
      />
      <RecentlyDeleted initialItems={items} destinations={destinations} />
    </PageContainer>
  );
}
