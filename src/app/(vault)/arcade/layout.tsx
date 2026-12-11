import type { ReactNode } from "react";
import { ArcadeSoundLoader } from "@/components/arcade/sound-loader";
import { SlimGate } from "@/components/layout/slim-gate";

/** Hidden while Slim Amethyst is on (see lib/slim.ts). */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <SlimGate area="Arcade">
      {children}
      <ArcadeSoundLoader />
    </SlimGate>
  );
}
