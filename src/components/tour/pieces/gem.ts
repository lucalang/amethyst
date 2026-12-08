import { BufferGeometry, Color, Float32BufferAttribute, MeshPhysicalMaterial, Vector3 } from "three";
import { clamp01, type Kit, random } from "./kit";

type Ring = { count: number; radius: number; y: number; offset: number };

/**
 * A round brilliant cut, girdle on y = 0 and 2 units across: table, star and bezel facets on the crown,
 * a thin girdle, pavilion mains and a pointed culet. Unindexed so every facet shades flat.
 */
export function brilliantGeometry() {
  const step = (n: number) => (Math.PI * 2) / n;
  const TABLE: Ring = { count: 8, radius: 0.56, y: 0.37, offset: 0 };
  const STARS: Ring = { count: 8, radius: 0.82, y: 0.25, offset: step(16) };
  const UPPER: Ring = { count: 16, radius: 1, y: 0.025, offset: 0 };
  const LOWER: Ring = { count: 16, radius: 1, y: -0.025, offset: 0 };
  const PAVILION: Ring = { count: 8, radius: 0.46, y: -0.5, offset: step(16) };
  const point = (ring: Ring, k: number) => {
    const a = ring.offset + k * step(ring.count);
    return new Vector3(Math.cos(a) * ring.radius, ring.y, Math.sin(a) * ring.radius);
  };
  const positions: number[] = [];
  const colors: number[] = [];
  const centroid = new Vector3();
  const normal = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  const rand = random(11);
  /**
   * The cut is convex around the origin, so each facet faces away from it. Each facet also gets its own
   * brightness: light from the table, deeper in the pavilion, with the odd bright flash, which reads as
   * light bouncing around inside the stone.
   */
  const face = (a: Vector3, b: Vector3, c: Vector3) => {
    normal.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a));
    centroid.copy(a).add(b).add(c).divideScalar(3);
    const [p, q] = normal.dot(centroid) < 0 ? [c, b] : [b, c];
    positions.push(a.x, a.y, a.z, p.x, p.y, p.z, q.x, q.y, q.z);
    const depth = clamp01((0.37 - centroid.y) / 1.2);
    const flash = rand() < 0.14 ? 0.55 : 0;
    const shade = Math.min(1.25, 1.05 - depth * 0.55 + (rand() - 0.5) * 0.28 + flash);
    for (let v = 0; v < 3; v++) colors.push(shade, shade, shade);
  };
  /** Joins two rings with triangles, always advancing along whichever ring has the nearer next vertex. */
  const stitch = (A: Ring, B: Ring) => {
    const angle = (ring: Ring, k: number) => ring.offset + k * step(ring.count);
    let i = 0;
    let j = 0;
    while (i < A.count || j < B.count) {
      const takeA = j >= B.count || (i < A.count && angle(A, i + 1) <= angle(B, j + 1));
      if (takeA) {
        face(point(A, i), point(A, i + 1), point(B, j));
        i++;
      } else {
        face(point(A, i), point(B, j + 1), point(B, j));
        j++;
      }
    }
  };
  const top = new Vector3(0, TABLE.y, 0);
  for (let k = 0; k < TABLE.count; k++) face(top, point(TABLE, k), point(TABLE, k + 1));
  stitch(TABLE, STARS);
  stitch(STARS, UPPER);
  for (let k = 0; k < UPPER.count; k++) {
    face(point(UPPER, k), point(UPPER, k + 1), point(LOWER, k));
    face(point(LOWER, k), point(UPPER, k + 1), point(LOWER, k + 1));
  }
  stitch(LOWER, PAVILION);
  const culet = new Vector3(0, -0.86, 0);
  for (let k = 0; k < PAVILION.count; k++) face(culet, point(PAVILION, k), point(PAVILION, k + 1));
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Gives any geometry the cut-stone look: split into flat facets, each with its own shade (faces sharing
 * a normal share it, so a prism's side reads as one polished face, not two triangles). For `amethystMaterial`.
 */
export function facetGeometry(source: BufferGeometry, seed = 5) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  const position = geometry.getAttribute("position");
  const colors: number[] = [];
  const shades = new Map<string, number>();
  const rand = random(seed);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    const normal = b.sub(a).cross(c.sub(a)).normalize();
    const key = `${normal.x.toFixed(2)},${normal.y.toFixed(2)},${normal.z.toFixed(2)}`;
    let shade = shades.get(key);
    if (shade === undefined) {
      shade = Math.min(1.25, 0.82 + rand() * 0.3 + (rand() < 0.15 ? 0.3 : 0));
      shades.set(key, shade);
    }
    for (let v = 0; v < 3; v++) colors.push(shade, shade, shade);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Amethyst as a polished cut stone. Solid rather than refractive: transmission only refracts the dark
 * stage (and costs a scene pass), while per-facet shading, a mirror clearcoat and thin-film sheen read
 * as a lit gem on every GPU.
 */
export function amethystMaterial(kit: Kit, { tint = 0x9a68ff, glow = 0.2 }: { tint?: number; glow?: number } = {}) {
  const color = new Color(tint);
  return kit.keep(
    new MeshPhysicalMaterial({
      color,
      vertexColors: true,
      emissive: color.clone().multiplyScalar(glow),
      metalness: 0.28,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.09,
      iridescence: 0.45,
      iridescenceIOR: 1.45,
      envMapIntensity: 2.1,
      flatShading: true,
    }),
  );
}
