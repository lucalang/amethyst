import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from "three";

/**
 * Loads the hall modelled in Blender: one gzipped binary with every mesh, plus WebP textures and baked light.
 * The folder is versioned so its files can be cached for good; new files need a new folder (see next.config.ts).
 */
const BASE = "/throne-room/v4/";

/** Where a delta-encoded, byte-planed column of numbers sits: [offset, count, bytes per value]. */
type Column = [number, number, number];
type HallMesh = {
  g: string;
  m: string;
  n: number;
  pl: number[];
  ps: number[];
  ul: number[];
  us: number[];
  i: Column;
  p: Column[];
  nr: Column[];
  uv: Column[];
  uv2?: Column[];
  c?: Column[];
};
type HallMeta = { lm: Record<string, number>; probe: Record<"hall" | "seat" | "sky", number>; meshes: HallMesh[] };
export type HallPart = { group: string; material: string; geometry: BufferGeometry };

function column(bytes: Uint8Array, [offset, count, width]: Column) {
  const out = new Int32Array(count);
  let value = 0;
  for (let i = 0; i < count; i++) {
    let z = 0;
    for (let k = 0; k < width; k++) z |= bytes[offset + k * count + i] << (8 * k);
    value += (z >>> 1) ^ -(z & 1);
    out[i] = value;
  }
  return out;
}

function interleave<T extends Uint16Array | Int8Array | Uint8Array | Float32Array>(target: T, stride: number, columns: Int32Array[], map?: (value: number, axis: number) => number) {
  columns.forEach((values, axis) => {
    for (let i = 0; i < values.length; i++) target[i * stride + axis] = map ? map(values[i], axis) : values[i];
  });
  return target;
}

export async function loadHall(signal: AbortSignal) {
  const response = await fetch(`${BASE}hall.bin`, { signal });
  if (!response.ok || !response.body) throw new Error("The hall could not be loaded");
  const buffer = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const header = new DataView(buffer).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, header))) as HallMeta;
  const bytes = new Uint8Array(buffer, 4 + header);
  const read = (columns: Column[]) => columns.map((entry) => column(bytes, entry));
  const parts = meta.meshes.map((mesh): HallPart => {
    const geometry = new BufferGeometry();
    const n = mesh.n;
    geometry.setAttribute("position", new BufferAttribute(interleave(new Float32Array(n * 3), 3, read(mesh.p), (v, axis) => mesh.pl[axis] + (v / 65535) * mesh.ps[axis]), 3));
    // Four bytes per normal and colour keep the vertex data aligned.
    geometry.setAttribute("normal", new BufferAttribute(interleave(new Int8Array(n * 4), 4, read(mesh.nr)), 4, true));
    geometry.setAttribute("uv", new BufferAttribute(interleave(new Float32Array(n * 2), 2, read(mesh.uv), (v, axis) => mesh.ul[axis] + (v / 65535) * mesh.us[axis]), 2));
    if (mesh.uv2) geometry.setAttribute("uv1", new BufferAttribute(interleave(new Uint16Array(n * 2), 2, read(mesh.uv2)), 2, true));
    if (mesh.c) geometry.setAttribute("baked", new BufferAttribute(interleave(new Uint8Array(n * 4), 4, read(mesh.c)), 4, true));
    const index = column(bytes, mesh.i);
    geometry.setIndex(new BufferAttribute(n > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    return { group: mesh.g, material: mesh.m, geometry };
  });
  return { meta, parts };
}

export type TextureOptions = { color?: boolean; clamp?: boolean; anisotropy?: number; channel?: number };

/** A texture decoded off the main thread, so uploading it doesn't stall the page. */
export async function loadTexture(name: string, signal: AbortSignal, { color = false, clamp = false, anisotropy = 1, channel = 0 }: TextureOptions = {}) {
  const response = await fetch(`${BASE}${name}.webp`, { signal });
  if (!response.ok) throw new Error(`Texture ${name} could not be loaded`);
  const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: "flipY", colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const texture = new Texture(bitmap);
  // Image bitmaps ignore flipY, so they are flipped while decoding.
  texture.flipY = false;
  texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = texture.wrapT = clamp ? ClampToEdgeWrapping : RepeatWrapping;
  texture.anisotropy = anisotropy;
  texture.channel = channel;
  texture.needsUpdate = true;
  return texture;
}
