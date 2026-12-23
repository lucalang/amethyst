import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  PlaneGeometry,
  ShaderMaterial,
  Texture,
  Vector2,
  type Material,
} from "three";
import { PAINTED_WIDTH, paintedFrame, paintedSrc, type PaintedFrameId } from "@/lib/painted-frames";

/**
 * A painted frame as solid relief for the 3D viewer: its picture on a sheet raised by the height map,
 * with a stack of darker slices underneath that form its sides. Built around art one unit wide.
 */
export type PaintedRelief = {
  group: Group;
  /** The frame's own light, for frames that have one. */
  halo: MeshBasicMaterial | null;
  /** Follows the viewer's light strength; 1 is the picture as painted. */
  light: { value: number };
  dispose: () => void;
};

const VERTEX = /* glsl */ `
attribute float thick;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vLocal;
varying float vSlice;
void main() {
  vUv = uv;
  float slice = 1.0;
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    slice = instanceMatrix[2][2];
    p.z -= min(max(p.z, 0.0), thick) * (1.0 - slice);
  #endif
  vSlice = slice;
  vLocal = position;
  vec4 world = modelMatrix * p;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

/** Colours pass through as painted (display values); only relief shading, a highlight and the light strength are added. */
const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uHeight;
uniform vec2 uTexel;
uniform float uSide;
uniform float uLight;
uniform mat4 uModel;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vLocal;
varying float vSlice;
void main() {
  vec4 c = texture2D(uMap, vUv);
  if (c.a < (uSide > 0.5 ? 0.75 : 0.04)) discard;
  if (uSide > 0.5) {
    gl_FragColor = vec4(pow(c.rgb, vec3(1.25)) * mix(0.26, 0.62, vSlice) * uLight, 1.0);
    return;
  }
  float l = texture2D(uHeight, vUv - vec2(uTexel.x * 2.0, 0.0)).r;
  float r = texture2D(uHeight, vUv + vec2(uTexel.x * 2.0, 0.0)).r;
  float d = texture2D(uHeight, vUv - vec2(0.0, uTexel.y * 2.0)).r;
  float u = texture2D(uHeight, vUv + vec2(0.0, uTexel.y * 2.0)).r;
  vec3 n = normalize(mat3(uModel) * normalize(vec3((l - r) * 9.0, (d - u) * 9.0, 1.0)));
  vec3 toEye = normalize(cameraPosition - vWorld);
  vec3 toLight = normalize(vec3(-0.5, 0.75, 0.9));
  float spec = pow(max(0.0, dot(n, normalize(toLight + toEye))), 26.0);
  float shade = 0.86 + 0.22 * max(0.0, dot(n, toLight));
  // Steep walls between two heights only smear the picture, so they go dark.
  vec3 face = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
  shade *= mix(0.34, 1.0, smoothstep(0.10, 0.42, abs(face.z)));
  gl_FragColor = vec4((c.rgb * shade + c.rgb * spec * 0.55 + vec3(spec * 0.05)) * uLight, c.a);
}`;

const WORK_WIDTH = 900;
/** Height map grey → distance from the art, in art widths. */
const heightOf = (grey: number) => ((grey / 255) * 0.65 - 0.05) / 2;

async function loadImage(src: string) {
  const image = new Image();
  image.decoding = "async";
  image.src = src;
  await image.decode();
  return image;
}

function pixelsOf(image: HTMLImageElement, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No 2D context");
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

function textureOf(image: HTMLImageElement, anisotropy: number) {
  const texture = new Texture(image);
  texture.colorSpace = NoColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/** How deep each spot may be: the radius of the widest circle inside the silhouette that covers it, so thin parts stay thin. */
function thicknessMap(color: Uint8ClampedArray, W: number, H: number) {
  const Q = 3;
  const CAP = 14;
  const qx = Math.ceil(W / Q);
  const qy = Math.ceil(H / Q);
  const inside = new Float32Array(qx * qy);
  const radius = new Float32Array(qx * qy);
  for (let y = 0; y < qy; y++) {
    for (let x = 0; x < qx; x++) inside[y * qx + x] = color[(Math.min(H - 1, y * Q + 1) * W + Math.min(W - 1, x * Q + 1)) * 4 + 3] > 128 ? 99 : 0;
  }
  const relax = (x: number, y: number, dx: number, dy: number, cost: number) => {
    const X = x + dx;
    const Y = y + dy;
    const value = (X < 0 || Y < 0 || X >= qx || Y >= qy ? 0 : inside[Y * qx + X]) + cost;
    if (value < inside[y * qx + x]) inside[y * qx + x] = value;
  };
  for (let y = 0; y < qy; y++) {
    for (let x = 0; x < qx; x++) {
      relax(x, y, -1, 0, 1);
      relax(x, y, 0, -1, 1);
      relax(x, y, -1, -1, Math.SQRT2);
      relax(x, y, 1, -1, Math.SQRT2);
    }
  }
  for (let y = qy - 1; y >= 0; y--) {
    for (let x = qx - 1; x >= 0; x--) {
      relax(x, y, 1, 0, 1);
      relax(x, y, 0, 1, 1);
      relax(x, y, 1, 1, Math.SQRT2);
      relax(x, y, -1, 1, Math.SQRT2);
    }
  }
  for (let y = 1; y < qy - 1; y++) {
    for (let x = 1; x < qx - 1; x++) {
      const k = y * qx + x;
      const own = inside[k];
      const d = Math.min(CAP, own);
      if (!d) continue;
      // Only ridge spots matter; in wide areas every third one is enough.
      if (own < CAP ? [1, -1, qx, -qx].some((step) => inside[k + step] > own + 0.5) : (x + y) % 3) continue;
      const n = Math.ceil(d);
      for (let j = -n; j <= n; j++) {
        for (let i = -n; i <= n; i++) {
          const X = x + i;
          const Y = y + j;
          if (i * i + j * j <= (d + 1) * (d + 1) && X >= 0 && Y >= 0 && X < qx && Y < qy && radius[Y * qx + X] < d) radius[Y * qx + X] = d;
        }
      }
    }
  }
  return (x: number, y: number) =>
    Math.min(0.063, (Math.max(1, radius[Math.min(qy - 1, Math.floor(y / Q)) * qx + Math.min(qx - 1, Math.floor(x / Q))]) * Q * 1.5 * PAINTED_WIDTH) / W);
}

/** A sheet over the picture's solid parts, one point every `step` pixels, raised by the height map. */
function sheetGeometry(color: Uint8ClampedArray, height: Uint8ClampedArray, W: number, H: number, step: number, thick: (x: number, y: number) => number) {
  const nx = Math.floor((W - 1) / step) + 1;
  const ny = Math.floor((H - 1) / step) + 1;
  const tall = (PAINTED_WIDTH * H) / W;
  const ids = new Int32Array(nx * ny).fill(-1);
  const positions: number[] = [];
  const uvs: number[] = [];
  const thicks: number[] = [];
  const index: number[] = [];
  const alpha = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : color[(y * W + x) * 4 + 3]);
  // See-through parts (jellyfish, glass) keep their own height; the thin soft edge of a solid part does not count.
  const seeThrough = (x: number, y: number) =>
    [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([dx, dy]) => {
      const a = alpha(x + dx, y + dy);
      return a >= 0 && a <= 250;
    });
  const point = (cx: number, cy: number) => {
    const k = cy * nx + cx;
    if (ids[k] >= 0) return ids[k];
    const x = cx * step;
    const y = cy * step;
    const a = alpha(x, y);
    const own = heightOf(height[(y * W + x) * 4]);
    let z = a > 10 ? own : 0;
    if (!(a > 128 || (a > 30 && seeThrough(x, y)))) {
      // Outside the silhouette: take the nearest solid height, so edges stay up.
      let sum = 0;
      let found = 0;
      for (let r = 1; r <= step * 2 && !found; r++) {
        for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
          if (alpha(x + dx, y + dy) <= 128) continue;
          sum += heightOf(height[((y + dy) * W + x + dx) * 4]);
          found++;
        }
      }
      if (found) z = sum / found;
    }
    ids[k] = positions.length / 3;
    positions.push((x / (W - 1) - 0.5) * PAINTED_WIDTH, (0.5 - y / (H - 1)) * tall, z);
    uvs.push((x + 0.5) / W, 1 - (y + 0.5) / H);
    thicks.push(thick(x, y));
    return ids[k];
  };
  const filled = (cx: number, cy: number) => {
    for (let j = 0; j <= step; j++) {
      for (let i = 0; i <= step; i++) if (alpha(cx * step + i, cy * step + j) > 10) return true;
    }
    return false;
  };
  for (let y = 0; y < ny - 1; y++) {
    for (let x = 0; x < nx - 1; x++) {
      if (!filled(x, y)) continue;
      const [a, b, c, d] = [point(x, y), point(x + 1, y), point(x, y + 1), point(x + 1, y + 1)];
      index.push(a, c, b, b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("thick", new Float32BufferAttribute(thicks, 1));
  geometry.setIndex(index);
  return geometry;
}

/** Loads a painted frame's pictures and builds its relief. Rejects when a picture can't be loaded. */
export async function loadPaintedRelief(frame: PaintedFrameId, square: boolean, anisotropy: number): Promise<PaintedRelief> {
  const glows = paintedFrame(frame).glow;
  const [picture, heights, glow] = await Promise.all([
    loadImage(paintedSrc(frame, square, glows ? "-d" : "")),
    loadImage(paintedSrc(frame, square, "-z")),
    glows ? loadImage(paintedSrc(frame, square, "-g")) : null,
  ]);
  // Phones get a coarser mesh with fewer slices.
  const light = window.matchMedia("(pointer: coarse)").matches;
  const W = WORK_WIDTH;
  const H = Math.round((W * picture.naturalHeight) / picture.naturalWidth);
  const color = pixelsOf(picture, W, H);
  const height = pixelsOf(heights, W, H);
  const thick = thicknessMap(color, W, H);

  const map = textureOf(picture, anisotropy);
  const heightMap = textureOf(heights, 1);
  const strength = { value: 1 };
  const model = { value: new Matrix4() };
  const material = (side: boolean) =>
    new ShaderMaterial({
      uniforms: { uMap: { value: map }, uHeight: { value: heightMap }, uTexel: { value: new Vector2(1 / W, 1 / H) }, uSide: { value: side ? 1 : 0 }, uLight: strength, uModel: model },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: !side,
      side: DoubleSide,
      toneMapped: false,
    });
  const top = material(false);
  const sides = material(true);
  const sheet = new Mesh(sheetGeometry(color, height, W, H, light ? 4 : 3, thick), top);
  sheet.renderOrder = 2;
  sheet.onBeforeRender = () => model.value.copy(sheet.matrixWorld);
  const count = light ? 8 : 14;
  const slices = new InstancedMesh(sheetGeometry(color, height, W, H, light ? 6 : 4, thick), sides, count);
  const matrix = new Matrix4();
  for (let i = 0; i < count; i++) slices.setMatrixAt(i, matrix.makeScale(1, 1, i / count));
  slices.frustumCulled = false;

  const group = new Group();
  group.add(slices, sheet);
  const owned: (BufferGeometry | Material | Texture)[] = [map, heightMap, top, sides, sheet.geometry, slices.geometry];
  let halo: MeshBasicMaterial | null = null;
  if (glow) {
    const glowMap = textureOf(glow, 1);
    halo = new MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    const plane = new Mesh(new PlaneGeometry(PAINTED_WIDTH, (PAINTED_WIDTH * H) / W), halo);
    plane.position.z = 0.018;
    plane.renderOrder = 1;
    group.add(plane);
    owned.push(glowMap, halo, plane.geometry);
  }
  return {
    group,
    halo,
    light: strength,
    dispose: () => {
      slices.dispose();
      for (const item of owned) item.dispose();
    },
  };
}
