import { paintSprite, pictureStore, stamp, towerRes } from "./stacker-cache";
import { ISO, keptPen, pen, type Ctx, type Points, type Technique } from "./stacker-pens";
import { paintPart, sceneryParts, skyOf, type Kind, type Kit, type Part, type SkyView, type Stops } from "./stacker-scenery";
import { boxAt, flashOver, onFace, SIDES, slabSprite, type Side, type Solid, type WorldFace, type WorldSlab } from "./stacker-worlds";

/**
 * Turns a medium (how one art style paints a sky, a thing, a slab) into what the game draws with. Everything is painted
 * once into pictures; a frame only puts them down.
 */

export type StyledSlab = WorldSlab & { blocks: string; theme: string; raw: string };

export type StackerArt = {
  /** Color for writing on this scenery. */
  ink: (scenery: string) => string;
  sky: (c: Ctx, v: SkyView) => void;
  /** What the tower stands on, in the scenery's color. */
  base: (c: Ctx, color: string, scenery: string) => void;
  slab: (c: Ctx, b: StyledSlab) => void;
  pen: (c: Ctx) => Ctx;
};

export type Medium = {
  name: string;
  ink: (scenery: string) => string;
  sky: (g: Ctx, w: number, h: number, stops: Stops, scenery: string) => void;
  kit: (g: Ctx) => Kit;
  /** Things this medium builds in a way of its own. */
  own?: Partial<Record<Kind, (g: Ctx, p: Part) => void>>;
  slab: (g: Ctx, b: StyledSlab) => void;
  /** The column under the tower: `b` is 100 by 100, with its top at height 0. */
  base: (g: Ctx, b: Solid, color: string, scenery: string) => void;
  /** For the tower theme's patterns, the material and the perfect effects. */
  technique: Technique;
};

const pictures = pictureStore(48_000_000);
const COLUMN = 520;

export function artFrom(m: Medium): StackerArt {
  return {
    ink: m.ink,
    pen: keptPen(m.technique),
    sky: (c, v) => {
      const res = c.getTransform().a;
      const { low, high } = skyOf(v.scenery);
      const size = `${v.cw.toFixed(1)}x${v.ch.toFixed(1)}|${res.toFixed(3)}`;
      const sky = (name: string, stops: Stops) => stamp(c, pictures.get(`${m.name}|${v.scenery}|${name}|${size}`, () => paintSprite(res, { x0: 0, y0: 0, x1: v.cw, y1: v.ch }, (g) => m.sky(g, v.cw, v.ch, stops, v.scenery))));
      sky("low", low);
      const lift = Math.min(1, v.camera / 2400);
      const kept = c.globalAlpha;
      if (high && lift > 0.02) {
        c.globalAlpha = kept * lift;
        sky("high", high);
      }
      for (const p of sceneryParts(v)) {
        const [x0, y0, x1, y1] = p.area;
        const key = `${m.name}|${p.kind}|${p.color}|${p.s.toFixed(2)}|${p.w.toFixed(1)}|${p.seed}|${y1.toFixed(0)}|${res.toFixed(3)}`;
        const sprite = pictures.get(key, () =>
          paintSprite(res, { x0, y0, x1, y1 }, (g) => {
            const own = m.own?.[p.kind];
            if (own) own(g, p);
            else paintPart(m.kit(g), p);
          }),
        );
        c.globalAlpha = kept * p.alpha;
        stamp(c, sprite, p.x, p.y);
      }
      c.globalAlpha = kept;
    },
    base: (c, color, scenery) => {
      const res = towerRes(c);
      stamp(c, pictures.get(`${m.name}|base|${scenery}|${res}`, () => paintSprite(res, { x0: -130, y0: -64, x1: 130, y1: COLUMN }, (g) => m.base(g, boxAt(0, 0, 100, 100, -COLUMN - 60, 0), color, scenery))));
    },
    slab: (c, b) => {
      slabSprite(c, m.name, b, m.slab);
      flashOver(c, b);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Slabs: shared steps
// ---------------------------------------------------------------------------------------------

/** Paints every visible face flat: x along the edge, y down. */
export function eachFace(g: Ctx, b: Solid, paint: (side: Side, w: number, h: number) => void) {
  for (const side of SIDES) onFace(g, b, side, (w, h) => paint(side, w, h));
}

/** A face for the patterns that think in 0 to 1, laid out flat for `eachFace`. */
function flatFace(id: Side, w: number, h: number): WorldFace {
  return {
    id,
    len: w,
    at: (u, v) => {
      const x = (u * w) / ISO / 2;
      return [x, -(id === "top" ? v : 1 - v) * h, -x];
    },
  };
}

/** Works the tower theme and the material into a face, in the given technique. */
export function details(g: Ctx, b: StyledSlab, technique: Technique, side: Side, w: number, h: number) {
  if (!b.motif && !b.material) return;
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  const tool = pen(g, technique);
  const face = flatFace(side, w, h);
  b.motif?.(tool, face);
  b.material?.(tool, face);
  g.restore();
}

export type Corner = [number, number];
/** The seven corners in view: around the top, then the three below. */
export function corners(b: Solid) {
  const at = (x: number, y: number, z: number): Corner => [(x - z) * ISO, (x + z) / 2 - y];
  const [x0, x1, z0, z1] = [b.cx - b.w / 2, b.cx + b.w / 2, b.cz - b.d / 2, b.cz + b.d / 2];
  return { back: at(x0, b.y1, z0), right: at(x1, b.y1, z0), front: at(x1, b.y1, z1), left: at(x0, b.y1, z1), lowRight: at(x1, b.y0, z0), lowFront: at(x1, b.y0, z1), lowLeft: at(x0, b.y0, z1) };
}

/** The slab's outer line and the three edges inside it. */
export function edgesOf(b: Solid): { outer: Points; inner: Points[] } {
  const k = corners(b);
  return { outer: [...k.back, ...k.right, ...k.lowRight, ...k.lowFront, ...k.lowLeft, ...k.left], inner: [[...k.left, ...k.front], [...k.front, ...k.right], [...k.front, ...k.lowFront]] };
}
