import type { Metadata } from "next";
import { loadCollections } from "@/lib/data/collections";
import { requireAccount } from "@/lib/supabase/auth";
import { SettingsGroup, SettingsHeader } from "../settings-ui";
import { ExportPanel, ImportPanel } from "./transfer-panels";

export const metadata: Metadata = { title: "Import and export" };

export default async function ImportExportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [ctx, query] = await Promise.all([requireAccount(), searchParams]);
  const collections = (await loadCollections(ctx)).map((collection) => ({ id: collection.id, name: collection.name, slug: collection.slug }));
  const requested = typeof query.collection === "string" ? query.collection : null;
  const initial = requested && collections.some((collection) => collection.id === requested) ? requested : null;

  return (
    <>
      <SettingsHeader title="Import and export" description="Take your archive, quick notes and To Do lists with you as a file, or bring entries in from one." />
      <SettingsGroup id="export" title="Export">
        <ExportPanel collections={collections} initialCollection={initial} />
      </SettingsGroup>
      <SettingsGroup id="import" title="Import" description="Imports always add: existing collections, entries, notes and lists are never changed or replaced.">
        <ImportPanel collections={collections} initialCollection={initial} />
      </SettingsGroup>
    </>
  );
}
