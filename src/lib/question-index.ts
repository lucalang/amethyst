/**
 * Question Index for The Ascent and The Descent: every question met in a round is discovered for that game, and each
 * discovered question pays INDEX_COINS once when claimed (supabase/migrations/20261222002000_question_index.sql).
 */
import { z } from "zod";
import { QUESTIONS } from "@/lib/minigames/blank-atlas";

export const INDEX_GAMES = ["the-ascent", "blank-atlas"] as const;
export type IndexGame = (typeof INDEX_GAMES)[number];
export const INDEX_COINS = 25;

export const INDEX_META: Record<IndexGame, { title: string; play: string; href: string }> = {
  "the-ascent": { title: "The Ascent", play: "/arcade/the-ascent", href: "/arcade/the-ascent/questions" },
  "blank-atlas": { title: "The Descent", play: "/arcade/blank-atlas", href: "/arcade/blank-atlas/questions" },
};

const QUESTION_IDS = new Set(QUESTIONS.map((question) => question.id));
const gameSchema = z.enum(INDEX_GAMES);
const questionSchema = z.string().refine((id) => QUESTION_IDS.has(id), "Unknown question.");

export const discoverSchema = z.object({ game: gameSchema, questions: z.array(questionSchema).min(1).max(7) }).strict();
/** No `questions` claims every discovered, unclaimed question. */
export const claimSchema = z.object({ game: gameSchema, questions: z.array(questionSchema).min(1).max(QUESTIONS.length).optional() }).strict();

export type IndexEntry = { question: string; claimed: boolean };
export type ClaimResult = { claimed: string[]; coins: number; balance: number | null };
