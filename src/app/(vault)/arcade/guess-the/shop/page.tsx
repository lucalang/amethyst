import type { Metadata } from "next";
import { GameShopPage } from "@/components/arcade/shop/game-shop-page";

export const metadata: Metadata = { title: "Guess The ... shop · Arcade" };

/** One shop for every Guess The ... mode: what's bought and equipped here applies in Chart, Flag, Size and Price. */
export default function GuessTheShopPage() {
  return <GameShopPage game="guess-the" />;
}
