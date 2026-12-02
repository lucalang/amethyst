import type { Metadata } from "next";
import { QuestionIndexPage } from "@/components/arcade/question-index-page";

export const metadata: Metadata = { title: "The Ascent index · Arcade" };

export default function TheAscentIndexPage() {
  return <QuestionIndexPage game="the-ascent" />;
}
