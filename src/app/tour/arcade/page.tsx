import type { Metadata } from "next";
import { Tour } from "@/components/tour/tour";
import { loadPreferences } from "@/lib/data/preferences";
import { getAuthContext } from "@/lib/supabase/auth";

export const metadata: Metadata = {
  title: "Arcade Tour",
  description: "A scrolling 3D tour of every Amethyst Arcade game: minigames, logic puzzles, guessing games and Full Games.",
};

/** Public tour of the Arcade's games; signed-in visitors keep their motion setting. */
export default async function ArcadeTourPage() {
  const ctx = await getAuthContext();
  const motion = ctx ? (await loadPreferences(ctx)).motion : "full";
  return <Tour tour="arcade" signedIn={Boolean(ctx)} admin={false} motion={motion} />;
}
