"use client";

import type { ReactNode } from "react";
import { UserRound, Users } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Switches the Minigames page between your own totals and everyone's; both are rendered by the server. */
export function MinigameScopeToggle({ mine, everyone }: { mine: ReactNode; everyone: ReactNode }) {
  return (
    <Tabs defaultValue="mine" className="gap-6">
      <TabsList aria-label="Whose totals to show" className="h-10 w-full sm:w-fit">
        <TabsTrigger value="mine" className="px-4">
          <UserRound aria-hidden /> Yours
        </TabsTrigger>
        <TabsTrigger value="everyone" className="px-4">
          <Users aria-hidden /> Everyone
        </TabsTrigger>
      </TabsList>
      <TabsContent value="mine" className="text-base">{mine}</TabsContent>
      <TabsContent value="everyone" className="text-base">{everyone}</TabsContent>
    </Tabs>
  );
}
