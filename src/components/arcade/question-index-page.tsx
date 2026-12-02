import Link from "next/link";
import { BookOpen, Gamepad2 } from "lucide-react";
import { ARCADE_CABINETS } from "@/components/arcade/previews";
import { PageContainer, PageHeader } from "@/components/layout/app-shell";
import { EntranceScope } from "@/components/layout/entrance-scope";
import { Button } from "@/components/ui/button";
import { loadQuestionIndex } from "@/lib/data/arcade";
import { INDEX_META, type IndexGame } from "@/lib/question-index";
import { requireUser } from "@/lib/supabase/auth";
import { QuestionIndex } from "./question-index";

/** A game's Question Index as its own page, linked from the game's header. */
export async function QuestionIndexPage({ game }: { game: IndexGame }) {
  const ctx = await requireUser();
  const entries = await loadQuestionIndex(ctx, game);
  const meta = INDEX_META[game];
  return (
    <EntranceScope>
      <PageContainer>
        <PageHeader
          title={`${meta.title} · Index`}
          icon={BookOpen}
          tone={ARCADE_CABINETS[game].hue}
          actions={
            <Button asChild size="sm" className="h-9 px-3.5">
              <Link href={meta.play}>
                <Gamepad2 aria-hidden />
                Play {meta.title}
              </Link>
            </Button>
          }
        />
        <QuestionIndex game={game} entries={entries} />
      </PageContainer>
    </EntranceScope>
  );
}
