import type { AmbientScene as AmbientSceneId } from "@/lib/ambient-scenes";
import "./ambient-scene.css";

const LAYERS: Record<Exclude<AmbientSceneId, "none">, string[]> = {
  rain: ["amb-city", "amb-tile amb-drops", "amb-tile amb-rain-far", "amb-tile amb-rain"],
  starfield: ["amb-nebula", "amb-tile amb-stars-far", "amb-tile amb-stars-near"],
  aurora: ["amb-ribbon amb-ribbon-a", "amb-ribbon amb-ribbon-b", "amb-ribbon amb-ribbon-c"],
};

/** Home's optional background scene: decorative CSS layers behind the page, never focusable or announced. */
export function AmbientScene({ scene }: { scene: AmbientSceneId }) {
  if (scene === "none") return null;
  return (
    <div aria-hidden className="ambient-scene" data-scene={scene}>
      {LAYERS[scene].map((layer) => (
        <div key={layer} className={`amb-layer ${layer}`} />
      ))}
    </div>
  );
}
