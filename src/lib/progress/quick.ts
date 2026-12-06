/** An entry's card progress, broken down for quick ticking from the library. */
export type QuickProgress = {
  entry: { id: string; title: string; slug: string; progressLabel: string | null };
  /** Files that count toward the card's progress, in name order. */
  files: { id: string; name: string; kind: "checklist" | "note"; total: number; checked: number }[];
  /** Items of the counted checklists, in file then list order. */
  items: { id: string; fileId: string; label: string; checked: boolean; starred: boolean; dueDate: string | null }[];
  /** More items exist than were sent. */
  truncated: boolean;
};

/** Done and total across the counted files: the numbers the library card shows. */
export function quickTotals(progress: Pick<QuickProgress, "files">): { done: number; total: number } {
  return progress.files.reduce((sum, file) => ({ done: sum.done + file.checked, total: sum.total + file.total }), { done: 0, total: 0 });
}
