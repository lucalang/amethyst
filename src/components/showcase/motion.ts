"use client";

import { useSyncExternalStore } from "react";
import { useSettings } from "@/components/layout/settings-context";
import type { MotionLevel } from "@/lib/preferences";

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** The account's animation level, lowered to "off" while the system asks for reduced motion. */
export function useMotionLevel(): MotionLevel {
  const { motion } = useSettings();
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia(REDUCED).matches, () => false);
  return reduced ? "off" : motion;
}

let webgl: boolean | undefined;
let renderer = "";

// CPU rasterizers (Chrome's fallback, Mesa, Windows' basic driver) take seconds per 3D frame and block the page.
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;
// Integrated and mobile GPUs: fine for the page, but short on fill rate for full-screen effects on dense displays.
const INTEGRATED_RENDERER = /intel(?!.*\barc\b)|mali|adreno|powervr|videocore/i;

function rendererName(context: WebGLRenderingContext | WebGL2RenderingContext) {
  const name = String(context.getParameter(context.RENDERER) ?? "");
  if (name && name !== "WebKit WebGL") return name;
  const info = context.getExtension("WEBGL_debug_renderer_info");
  return info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? "") : name;
}

/**
 * Whether this browser can create a hardware-accelerated WebGL context (checked once, then the probe
 * context is released). Software rendering counts as unavailable, so scenes show their flat layouts.
 */
export function webglAvailable(): boolean {
  if (webgl !== undefined) return webgl;
  try {
    const canvas = document.createElement("canvas");
    const options: WebGLContextAttributes = { failIfMajorPerformanceCaveat: true };
    const context = canvas.getContext("webgl2", options) ?? canvas.getContext("webgl", options);
    renderer = context ? rendererName(context) : "";
    webgl = Boolean(context) && !SOFTWARE_RENDERER.test(renderer);
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

/**
 * Whether the browser renders on an integrated or mobile GPU, so heavy scenes should start a tier lower. Laptops with
 * two GPUs may give a scene that asks for high performance the faster one: pass its context to judge that one.
 */
export function integratedGpu(context?: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  return webglAvailable() && INTEGRATED_RENDERER.test(context ? rendererName(context) : renderer);
}
