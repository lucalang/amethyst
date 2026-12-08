import type { CSSProperties } from "react";
import { Gem } from "lucide-react";
import { PageContainer } from "@/components/layout/app-shell";

/** Shown when a casino game's data can't be loaded. */
export function CasinoClosed({ game }: { game: string }) {
  return (
    <PageContainer>
      <div role="status" className="ui-empty enter mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-10 text-center text-sm text-muted-foreground" style={{ "--tone": "#a78bfa" } as CSSProperties}>
        <span aria-hidden className="ui-icon">
          <Gem className="size-4.5" />
        </span>
        {game} is closed for maintenance right now. Your coins are safe; try again later.
      </div>
    </PageContainer>
  );
}
