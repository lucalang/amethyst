import { type Camera, CanvasTexture, HalfFloatType, type Scene, SRGBColorSpace, Vector2, type WebGLRenderer, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** How much the post chain may cost: full on discrete GPUs, lighter on integrated ones. */
export type PostTier = { samples: number; bloomScale: number; grain: number };
export const POST_TIERS = {
  full: { samples: 4, bloomScale: 0.5, grain: 0.03 },
  light: { samples: 2, bloomScale: 0.33, grain: 0.03 },
} satisfies Record<string, PostTier>;

/** The tour's finish: a soft vignette and fine grain, which also dithers away banding in the dark gradients. */
const FINISH = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uGrain: { value: 0.03 },
    uVignette: { value: 0.32 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uGrain;
uniform float uVignette;
uniform float uAspect;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 color = texture2D(tDiffuse, vUv);
  vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
  float vignette = 1.0 - uVignette * smoothstep(0.35, 1.05, length(d));
  float noise = hash(floor(gl_FragCoord.xy) + fract(uTime * 7.0) * 97.0) - 0.5;
  color.rgb = color.rgb * vignette + noise * uGrain;
  gl_FragColor = color;
}`,
};

/**
 * The stage behind every piece, painted to match the page's CSS backdrop (`.tour-backdrop`) in the
 * reader's accent, so the canvas can fade in over it without a seam and glow can bloom against it.
 */
export function paintBackdrop(host: HTMLElement) {
  const style = getComputedStyle(host);
  const rgb = (name: string, fallback: string) => (style.getPropertyValue(name).trim() || fallback).split(/[\s,]+/).map(Number).join(",");
  const accent = rgb("--accent-rgb", "165 124 255");
  const rose = rgb("--rose-rgb", "244 114 168");
  const canvas = document.createElement("canvas");
  const W = 1024;
  const H = 640;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Each radial is drawn as a circle in a scaled frame, so its radii follow the box like CSS percentages.
    const ellipse = (cx: number, cy: number, rx: number, ry: number, stops: [number, string][]) => {
      ctx.save();
      ctx.translate(cx * W, cy * H);
      ctx.scale(rx * W, ry * H);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, color] of stops) gradient.addColorStop(at, color);
      ctx.fillStyle = gradient;
      ctx.fillRect(-W, -H, W * 2, H * 2);
      ctx.restore();
    };
    ellipse(0.5, 0.5, 1.2, 0.9, [
      [0, "#0a0614"],
      [0.7, "#030206"],
      [1, "#030206"],
    ]);
    ctx.globalCompositeOperation = "lighter";
    ellipse(0.68, 0.46, 0.48, 0.55, [
      [0, `rgba(${accent},0.2)`],
      [0.7, `rgba(${accent},0)`],
    ]);
    ellipse(0.18, 0.92, 0.36, 0.4, [
      [0, `rgba(${rose},0.09)`],
      [0.7, `rgba(${rose},0)`],
    ]);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * Caps linear HDR before bloom: a mirror facet catching a point light can reach hundreds, and one such
 * pixel would flood half the frame with glow. Anything above the cap already tone-maps to near white.
 */
const CLAMP = {
  uniforms: { tDiffuse: { value: null }, uMax: { value: 6 } },
  vertexShader: FINISH.vertexShader,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uMax;
varying vec2 vUv;
void main() {
  vec4 color = texture2D(tDiffuse, vUv);
  float peak = max(color.r, max(color.g, color.b));
  // Scale (not per-channel min) so capped highlights keep their hue.
  gl_FragColor = vec4(color.rgb * min(1.0, uMax / max(peak, 1e-4)), color.a);
}`,
};

/** Render → cap highlights → bloom (only what is genuinely bright) → tone mapping and colour space → vignette and grain. */
export function createPost(renderer: WebGLRenderer, scene: Scene, camera: Camera, tier: PostTier) {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: tier.samples });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const clamp = new ShaderPass(CLAMP);
  composer.addPass(clamp);
  // Threshold well above 1 (linear, before tone mapping): painted screens and lit cards stay crisp; only hot emissives and flares glow.
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.3, 0.5, 1.6);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(FINISH);
  finish.uniforms.uGrain.value = tier.grain;
  composer.addPass(finish);
  const size = new Vector2();

  return {
    bloom,
    /** The scene is drawn into this (linear, no tone mapping), so shaders must be warmed against it. */
    target,
    setSize(width: number, height: number) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
      renderer.getDrawingBufferSize(size);
      bloom.resolution.set(Math.round(size.x * tier.bloomScale), Math.round(size.y * tier.bloomScale));
      bloom.setSize(Math.round(size.x * tier.bloomScale), Math.round(size.y * tier.bloomScale));
      finish.uniforms.uAspect.value = width / Math.max(1, height);
    },
    render(time: number) {
      finish.uniforms.uTime.value = time;
      composer.render();
    },
    dispose() {
      clamp.dispose();
      bloom.dispose();
      finish.dispose();
      composer.dispose();
      target.dispose();
    },
  };
}
