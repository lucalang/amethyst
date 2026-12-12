import type { ReactNode } from "react";
import { PageContainer } from "@/components/layout/app-shell";
import { SettingsSearch } from "@/components/layout/settings-search";
import { SettingsNav } from "../settings/settings-nav";
import "../settings/settings.css";

export default function StatsLayout({ children }: { children: ReactNode }) {
  return (
    <PageContainer className="max-w-6xl">
      <SettingsSearch area="Stats" />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[13.5rem_minmax(0,1fr)] md:gap-10 lg:gap-14">
        <SettingsNav area="stats" />
        <div className="min-w-0">{children}</div>
      </div>
    </PageContainer>
  );
}
