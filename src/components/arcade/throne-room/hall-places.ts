/** Places in the hall that the page fills itself. They must match the Blender model. World space: y up, throne at -z. */

type Place = [number, number, number];

function candelabrum(x: number, floor: number, z: number, height: number): Place[] {
  const arms = Array.from({ length: 6 }, (_, i): Place => {
    const angle = (i * Math.PI) / 3 + 0.3;
    return [x + Math.cos(angle) * 0.47, floor + height * 0.84 + 0.29, z - Math.sin(angle) * 0.47];
  });
  return [[x, floor + height + 0.33, z], ...arms];
}

function chandelier(z: number, y: number): Place[] {
  const outer = Array.from({ length: 12 }, (_, i): Place => [Math.cos((i * Math.PI) / 6) * 1.5, y + 0.45, z - Math.sin((i * Math.PI) / 6) * 1.5]);
  const inner = Array.from({ length: 6 }, (_, i): Place => [Math.cos((i * Math.PI) / 3) * 0.78, y + 1.11, z - Math.sin((i * Math.PI) / 3) * 0.78]);
  return [...outer, ...inner];
}

/** The tip of every candle. */
export const CANDLES: Place[] = [
  ...[-1, 1].flatMap((side) => [...candelabrum(side * 3.3, 2.5, -16.9, 2.3), ...candelabrum(side * 5.85, 0, -1.75, 2.2)]),
  ...chandelier(9.8, 12.9),
  ...chandelier(1.4, 12.9),
  ...chandelier(-6.4, 12.3),
];
