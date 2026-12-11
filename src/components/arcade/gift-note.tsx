"use client";

import { Gift as GiftIcon } from "lucide-react";
import { toast } from "sonner";
import type { Gift } from "@/lib/overrides";

/** "Luca sent you some luck", once the win is on screen. Safe to call with every result. */
export function showGift(gift: Gift | null | undefined) {
  if (!gift) return;
  toast(`${gift.from ?? "Someone"} sent you some luck`, {
    id: "gift-note",
    description: gift.note ?? undefined,
    icon: <GiftIcon aria-hidden className="size-4 text-amber-400" />,
    duration: 9000,
  });
}
