"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BookOpen, Check, Coins, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError, apiFetch } from "@/lib/api-client";
import { QUESTIONS } from "@/lib/minigames/blank-atlas";
import { INDEX_COINS, INDEX_META, type ClaimResult, type IndexEntry, type IndexGame } from "@/lib/question-index";

/** Every question of one game: locked until met in a round, then readable and worth a one-time coin reward. */
export function QuestionIndex({ game, entries }: { game: IndexGame; entries: IndexEntry[] }) {
  const [claimed, setClaimed] = useState(() => new Set(entries.filter((entry) => entry.claimed).map((entry) => entry.question)));
  const [busy, setBusy] = useState<string | null>(null);
  const inFlight = useRef(false);
  const discovered = new Set(entries.map((entry) => entry.question));
  const unclaimed = QUESTIONS.filter((question) => discovered.has(question.id) && !claimed.has(question.id));

  async function claim(question: string | null) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(question ?? "all");
    try {
      const result = await apiFetch<ClaimResult>("/api/arcade/question-index/claim", {
        method: "POST",
        json: question ? { game, questions: [question] } : { game },
      });
      setClaimed((current) => new Set([...current, ...result.claimed]));
      if (result.coins > 0) toast.success(`+${result.coins} coins`);
      if (result.balance !== null) window.dispatchEvent(new CustomEvent("archive:coins", { detail: result.balance }));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not claim the reward.");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return (
    <section aria-label="Question Index" className="grid gap-4">
      <div className="ui-panel flex flex-wrap items-center gap-3 p-4">
        <div className="grid gap-0.5">
          <p className="text-sm font-semibold">
            {discovered.size} / {QUESTIONS.length} discovered
          </p>
          <p className="text-xs text-muted-foreground">Meet a question in a round to unlock it. Each one pays {INDEX_COINS} coins once.</p>
        </div>
        <Button className="ml-auto" disabled={unclaimed.length === 0 || busy !== null} onClick={() => claim(null)}>
          {busy === "all" ? <Loader2 aria-hidden className="animate-spin" /> : <Coins aria-hidden />}
          Claim all{unclaimed.length > 0 ? ` (${unclaimed.length * INDEX_COINS})` : ""}
        </Button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {QUESTIONS.map((question, number) => {
          const found = discovered.has(question.id);
          const paid = claimed.has(question.id);
          return (
            <li key={question.id} className="ui-panel flex min-h-24 flex-col gap-2 p-3 data-[locked=true]:opacity-60" data-locked={found ? undefined : "true"}>
              <div className="flex items-start gap-2">
                <span className="text-xs tabular-nums text-muted-foreground">#{String(number + 1).padStart(2, "0")}</span>
                {found ? (
                  <div className="grid min-w-0 gap-0.5">
                    <p className="text-sm font-medium text-pretty">{question.prompt}</p>
                    {question.note ? <p className="text-xs text-muted-foreground text-pretty">{question.note}</p> : null}
                  </div>
                ) : (
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Lock aria-hidden className="size-3.5" />
                    <span aria-hidden>? ? ?</span>
                    <span className="sr-only">Not discovered yet</span>
                  </p>
                )}
              </div>
              <div className="mt-auto flex justify-end">
                {!found ? (
                  <span className="text-xs text-muted-foreground">Locked</span>
                ) : paid ? (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Check aria-hidden className="size-3.5" />
                    Claimed
                  </span>
                ) : (
                  <Button size="sm" variant="outline" className="h-8 px-2.5" disabled={busy !== null} onClick={() => claim(question.id)}>
                    {busy === question.id ? <Loader2 aria-hidden className="animate-spin" /> : <Coins aria-hidden />}
                    Claim {INDEX_COINS}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Records a question met in a round; quiet on failure (guests and offline play simply don't discover). */
export function discoverQuestion(game: IndexGame, question: string) {
  void apiFetch("/api/arcade/question-index", { method: "POST", json: { game, questions: [question] } }).catch(() => {});
}

/** The header link from a game to its Question Index. */
export function QuestionIndexLink({ game }: { game: IndexGame }) {
  return (
    <Button asChild variant="outline" size="sm" className="h-8 px-2.5">
      <Link href={INDEX_META[game].href} prefetch={false} aria-label={`${INDEX_META[game].title} question index`} title="Question Index">
        <BookOpen aria-hidden />
        <span aria-hidden className="hidden sm:inline">Index</span>
      </Link>
    </Button>
  );
}
