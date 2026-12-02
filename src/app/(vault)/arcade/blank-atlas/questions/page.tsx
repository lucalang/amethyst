import type { Metadata } from "next";
import { QuestionIndexPage } from "@/components/arcade/question-index-page";

export const metadata: Metadata = { title: "The Descent index · Arcade" };

export default function TheDescentIndexPage() {
  return <QuestionIndexPage game="blank-atlas" />;
}
