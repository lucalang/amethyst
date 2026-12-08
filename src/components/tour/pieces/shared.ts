import { Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Shape } from "three";
import { type Kit, paint } from "./kit";

export const TAU = Math.PI * 2;

type TextOptions = { height?: number; color?: string; weight?: number; font?: string; glow?: string; align?: "left" | "center" };

/** Text painted onto a transparent plane `height` world units tall (left-aligned planes start at x = 0). */
export function textPlane(kit: Kit, text: string, { height = 0.2, color = "#f3eeff", weight = 700, font = "system-ui, sans-serif", glow, align = "center" }: TextOptions = {}) {
  const size = 96;
  const spec = `${weight} ${size}px ${font}`;
  const probe = document.createElement("canvas").getContext("2d");
  let width = size * text.length * 0.6;
  if (probe) {
    probe.font = spec;
    width = probe.measureText(text).width;
  }
  const pad = glow ? 28 : 10;
  const w = Math.ceil(width + pad * 2);
  const h = Math.ceil(size * 1.25 + pad * 2);
  const map = kit.texture(
    paint(w, h, (ctx) => {
      ctx.font = spec;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 22;
      }
      ctx.fillStyle = color;
      ctx.fillText(text, w / 2, h / 2 + size * 0.04);
    }),
  );
  const geometry = kit.keep(new PlaneGeometry((w / h) * height, height));
  if (align === "left") geometry.translate(((w / h) * height) / 2, 0, 0);
  return new Mesh(geometry, kit.keep(new MeshBasicMaterial({ map, transparent: true, depthWrite: false })));
}

/** A square canvas texture painted once. */
export const painted = (kit: Kit, size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void) => kit.texture(paint(size, size, (ctx) => draw(ctx, size)));

/** The tour's dark glass for panels and boards. */
export const darkGlass = (kit: Kit, color = 0x150d24) =>
  kit.keep(new MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0.2, clearcoat: 0.75, clearcoatRoughness: 0.38, envMapIntensity: 0.9 }));

export const metal = (kit: Kit, color: number, roughness = 0.25, emissive = 0x000000) =>
  kit.keep(new MeshStandardMaterial({ color, metalness: 0.95, roughness, emissive, envMapIntensity: 1.2 }));

export const glowColor = (kit: Kit, color: number, opacity = 1) => kit.keep(new MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));

/** A cogwheel outline with `teeth` teeth, for extruding. */
export function gearShape(radius: number, teeth: number, depth = 0.14) {
  const shape = new Shape();
  const steps = teeth * 4;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    const r = i % 4 < 2 ? radius : radius - depth;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return shape;
}
