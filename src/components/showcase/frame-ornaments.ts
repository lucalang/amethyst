import {
  BufferGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LineCurve3,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Curve,
  type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FrameLookId } from "@/lib/frames";

/** Card measurements an ornament builds against: band size, band width, band corner radius, art short side, the band's top surface and the art's surface. */
export type OrnamentBox = { bw: number; bh: number; m: number; r: number; s: number; z: number; floor: number };
type Track = <T extends BufferGeometry | Material>(item: T) => T;
type Pt = [x: number, y: number];

/** Joins parts into one geometry (position + normal), so each ornament costs one draw call per material. */
function merge(parts: BufferGeometry[]): BufferGeometry {
  const flat = parts.map((part) => {
    const out = part.index ? part.toNonIndexed() : part;
    if (out !== part) part.dispose();
    out.deleteAttribute("uv");
    return out;
  });
  const merged = mergeGeometries(flat);
  for (const part of flat) part.dispose();
  if (!merged) throw new Error("Ornament parts could not be merged");
  return merged;
}

/** A round wire along a curve, with bead caps so the ends read as finished metal. */
function wire(curve: Curve<Vector3>, radius: number, segments: number, beads: [start: number, end: number] = [1, 1]): BufferGeometry[] {
  const parts: BufferGeometry[] = [new TubeGeometry(curve, segments, radius, 8, false)];
  beads.forEach((scale, i) => {
    if (!scale) return;
    const p = curve.getPoint(i);
    parts.push(new SphereGeometry(radius * scale, 10, 8).translate(p.x, p.y, p.z));
  });
  return parts;
}

/** A cut stone on the xy plane: girdle outline at z 0, a raised table with crown facets, a pavilion point behind. */
function gem(outline: Pt[], crown: number, pavilion: number, table = 0.42): BufferGeometry {
  const area = outline.reduce((sum, [x, y], i) => sum + x * outline[(i + 1) % outline.length][1] - outline[(i + 1) % outline.length][0] * y, 0);
  const ring = area < 0 ? [...outline].reverse() : outline;
  const cx = ring.reduce((sum, [x]) => sum + x, 0) / ring.length;
  const cy = ring.reduce((sum, [, y]) => sum + y, 0) / ring.length;
  const top = ring.map(([x, y]): Pt => [cx + (x - cx) * table, cy + (y - cy) * table]);
  const position: number[] = [];
  const tri = (...corners: [number, number, number][]) => corners.forEach((c) => position.push(...c));
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length];
    const [tax, tay] = top[i];
    const [tbx, tby] = top[(i + 1) % ring.length];
    tri([ax, ay, 0], [bx, by, 0], [tbx, tby, crown]);
    tri([ax, ay, 0], [tbx, tby, crown], [tax, tay, crown]);
    tri([bx, by, 0], [ax, ay, 0], [cx, cy, -pavilion]);
  });
  top.forEach((a, i) => tri([cx, cy, crown], [...a, crown], [...top[(i + 1) % top.length], crown]));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** One pillowy feather pointing along +y from its quill at the origin. */
function feather(length: number, width: number, thickness: number) {
  const vane = new Shape();
  vane.moveTo(0, 0);
  vane.bezierCurveTo(width * 0.55, length * 0.15, width * 0.62, length * 0.62, width * 0.1, length);
  vane.bezierCurveTo(-width * 0.2, length * 0.86, -width * 0.48, length * 0.56, -width * 0.4, length * 0.26);
  vane.quadraticCurveTo(-width * 0.26, length * 0.05, 0, 0);
  const bevel = Math.min(thickness, width * 0.18);
  return new ExtrudeGeometry(vane, { depth: thickness, bevelEnabled: true, bevelThickness: thickness * 0.8, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -thickness / 2);
}

/**
 * Seraph wings: layered pearl feathers fan out from behind the frame's shoulders,
 * under a tilted golden halo holding a star-cut stone.
 */
function seraph({ bw, bh, m, s, z }: OrnamentBox, track: Track) {
  const group = new Group();
  const pearl = track(new MeshPhysicalMaterial({ color: 0xf7efe2, metalness: 0, roughness: 0.4, sheen: 1, sheenColor: 0xffe2a8, sheenRoughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.25 }));
  const gold = track(new MeshPhysicalMaterial({ color: 0xe8c074, metalness: 1, roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.18, emissive: 0x4a300a, emissiveIntensity: 0.5 }));
  const star = track(
    new MeshPhysicalMaterial({ color: 0xfff1cc, metalness: 0.3, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.6, iridescenceIOR: 1.5, emissive: 0xffc861, emissiveIntensity: 0.3, flatShading: true }),
  );

  // Right wing, built around its root on the band's outer edge; the left wing is its mirror image.
  const root = new Vector3(bw / 2 - m * 0.25, bh / 2 - s * 0.2, 0);
  const tiers: { z: number; width: number; lift: number; feathers: [angle: number, length: number][]; shaft: boolean }[] = [
    { z: 0, width: 0.07, lift: 0, shaft: true, feathers: [[6, 0.24], [16, 0.32], [26, 0.38], [36, 0.41], [46, 0.4], [56, 0.36], [66, 0.3], [76, 0.23]] },
    { z: z * 0.55, width: 0.075, lift: 0.012, shaft: true, feathers: [[12, 0.2], [26, 0.25], [40, 0.27], [54, 0.25], [68, 0.19]] },
    { z: z + s * 0.004, width: 0.075, lift: 0.004, shaft: false, feathers: [[18, 0.11], [38, 0.13], [58, 0.11]] },
  ];
  const vanes: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const place = new Matrix4();
  const step = new Matrix4();
  const thickness = s * 0.006;
  tiers.forEach((tier, t) =>
    tier.feathers.forEach(([degrees, length], i) => {
      const angle = (degrees * Math.PI) / 180;
      const l = length * s;
      const w = tier.width * s;
      place
        .makeTranslation(root.x, root.y, root.z)
        .multiply(step.makeRotationY(0.28))
        .multiply(step.makeTranslation(Math.cos(angle) * tier.lift * s, Math.sin(angle) * tier.lift * s, tier.z))
        .multiply(step.makeRotationZ(angle - Math.PI / 2))
        .multiply(step.makeRotationX(0.14))
        .multiply(step.makeRotationY((i % 2 ? 0.2 : -0.2) * (t === 2 ? 0.5 : 1)));
      vanes.push(feather(l, w, thickness).applyMatrix4(place));
      if (tier.shaft) {
        const shaft = new LineCurve3(new Vector3(0, l * 0.04, thickness * 1.3), new Vector3(w * 0.05, l * 0.85, thickness * 1.3));
        trim.push(...wire(shaft, s * 0.0018, 6, [0, 0]).map((part) => part.applyMatrix4(place)));
      }
    }),
  );
  // A pearl clasp in a gold ring covers the feather roots.
  const clasp = new Vector3(bw / 2, root.y + s * 0.01, z + s * 0.012);
  trim.push(new TorusGeometry(s * 0.025, s * 0.006, 10, 40).translate(clasp.x, clasp.y, clasp.z));
  const plumage = track(merge(vanes));
  const gilding = track(merge(trim));
  const claspPearl = track(new SphereGeometry(s * 0.02, 20, 14).translate(clasp.x, clasp.y, clasp.z));
  for (const sx of [1, -1]) {
    for (const [geometry, material] of [[plumage, pearl], [gilding, gold], [claspPearl, pearl]] as const) {
      const mesh = new Mesh(geometry, material);
      mesh.scale.x = sx;
      group.add(mesh);
    }
  }

  // The halo floats above the top edge, its near side tipped toward the viewer; the stone hangs inside it on a gold stem.
  const centre = new Vector3(0, bh / 2 + s * 0.1, z * 0.5);
  const halo = track(
    merge([
      new TorusGeometry(s * 0.15, s * 0.009, 10, 80).rotateX(-1.2).translate(centre.x, centre.y, centre.z),
      ...wire(new LineCurve3(new Vector3(0, bh / 2 - m / 2, z + s * 0.004), new Vector3(0, centre.y - s * 0.055, centre.z)), s * 0.0045, 4, [1.6, 0]),
      ...[-1, 1].map((side) => new SphereGeometry(s * 0.01, 12, 10).translate(side * s * 0.15, centre.y, centre.z)),
    ]),
  );
  group.add(new Mesh(halo, gold));
  const points: Pt[] = Array.from({ length: 8 }, (_, i) => {
    const a = Math.PI / 2 + (i * Math.PI) / 4;
    const d = i % 2 ? s * 0.022 : s * 0.062;
    return [centre.x + Math.cos(a) * d, centre.y + Math.sin(a) * d];
  });
  group.add(new Mesh(track(gem(points, s * 0.02, s * 0.01, 0.3).translate(0, 0, centre.z)), star));

  // Pearls on the lower corners balance the composition.
  const pearlGeometry = track(new SphereGeometry(s * 0.017, 20, 14).translate(-(bw / 2 - m / 2), -(bh / 2 - m / 2), z + s * 0.01));
  for (const sx of [1, -1]) {
    const mesh = new Mesh(pearlGeometry, pearl);
    mesh.scale.x = sx;
    group.add(mesh);
  }
  return group;
}

/** Sculpted ornaments per frame (frames without an entry are just the band). */
export const ORNAMENTS: Partial<Record<FrameLookId, (box: OrnamentBox, track: Track) => Group>> = {
  "seraph-wings": seraph,
};
