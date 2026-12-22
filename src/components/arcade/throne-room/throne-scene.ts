import {
  AdditiveBlending,
  AgXToneMapping,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DepthTexture,
  Float32BufferAttribute,
  HalfFloatType,
  InstancedMesh,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  Quaternion,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { initials } from "@/components/layout/profile-avatar";
import { integratedGpu } from "@/components/showcase/motion";
import { createFrameGovernor, renderPixelRatio } from "@/lib/render-budget";
import { CANDLES } from "./hall-places";
import { loadHall, loadTexture, type TextureOptions } from "./hall-assets";
import { type HallTextures, hallMaterial } from "./hall-materials";
import { BEAMS, CANDLE, CANDLE_VERTEX, COMBINE, DUST, DUST_VERTEX, FLAME, FLAME_VERTEX, FULLSCREEN, GRADE, PANORAMA, PANORAMA_VERTEX } from "./hall-shaders";
import { createLook } from "./throne-look";

/**
 * The Throne Room: the Amethyst treasury at night, modelled and lit in Blender. It is a leaderboard: the richest player
 * has the throne, second and third stand on silver and bronze plinths, and ranks 4 to 10 have the banners along
 * the way in. Everyone is there with their profile picture. The heaps on the plinths follow the balances.
 */
export type Royal = { name: string; balance: number; you: boolean; rank: number; avatar: string | null };
export type ThroneSceneOptions = {
  royals: Royal[];
  /** "off" renders a single still frame; "subtle" keeps the room alive but calmer. */
  /** CSS pixels at the right edge that the ranking covers; the hall is centred in the space that is left. */
  covered: () => number;
  motion: "full" | "subtle" | "off";
  /** The visitor left the podium view, or came back to it. */
  onAway: (away: boolean) => void;
  /** Called once the hall is on screen. */
  onReady: () => void;
  /** Called once if the hall can't load or the device can't keep up, so the page can show its flat layout instead. */
  onFail: () => void;
};

const TAU = Math.PI * 2;

/** Small seeded generator, so the coins lie the same on every visit. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where the camera starts (above the entrance) and where it comes to rest (before the stairs). `fov` is horizontal. */
const START = { eye: new Vector3(0, 10.9, 19.6), look: new Vector3(0, 5.2, -4), fov: 74 };
const REST = { eye: new Vector3(0, 3.6, 8.2), look: new Vector3(0, 2.6, -14), fov: 56 };

/** The tablets in front of the throne and the plinths, as modelled: they lean back by 38 degrees. */
const TILT = (38 * Math.PI) / 180;
const GOLD = new Color(1.0, 0.66, 0.27);
const SILVER = new Color(0.86, 0.89, 0.94);
const BRONZE = new Color(0.92, 0.52, 0.29);
const TABLETS = [
  { x: 0, z: -4.85, width: 3.6, height: 1.1, color: GOLD },
  { x: -4.3, z: -2.8, width: 2.5, height: 0.95, color: SILVER },
  { x: 4.3, z: -2.8, width: 2.5, height: 0.95, color: BRONZE },
];
/** The round medallions on the plinths of the second and the third. */
const MEDALLIONS = [
  { x: -4.75, y: 1.192, z: -3.6, floor: 2.13 },
  { x: 4.75, y: 0.984, z: -3.6, floor: 1.73 },
];
/** The gilded portrait frames: on the throne, and on the plinths. */
const FRAMES = [
  { x: 0, y: 3.97, z: -14.9, radius: 0.72 },
  { x: -4.75, y: 3.65, z: -4.55, radius: 0.56 },
  { x: 4.75, y: 3.25, z: -4.55, radius: 0.56 },
];
/** Cloth sizes in metres: the standards beside the dais, and the banners in the arches. */
const STANDARD = [1.7, 3.6] as const;
const BANNER = [2.0, 5.6] as const;

const SERIF = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const coinsText = (royal: Royal) => royal.balance.toLocaleString("en");

function painting(width: number, height: number, paint: (ctx: CanvasRenderingContext2D, fit: (text: string, x: number, y: number, size: number, room: number, style?: string) => number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = "#fff";
    ctx.textAlign = "center";
    paint(ctx, (text, x, y, size, room, style = "700") => {
      ctx.font = `${style} ${size}px ${SERIF}`;
      const wide = ctx.measureText(text).width;
      if (wide > room) ctx.font = `${style} ${(size * room) / wide}px ${SERIF}`;
      ctx.fillText(text, x, y);
      return Math.min(wide, room);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}

/** Two laurel branches, open at the top. */
function laurel(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, leaves = 11) {
  for (const side of [-1, 1]) {
    ctx.lineWidth = radius * 0.035;
    ctx.beginPath();
    ctx.arc(x, y, radius, Math.PI / 2, side > 0 ? -Math.PI * 0.32 : Math.PI * 1.32, side > 0);
    ctx.stroke();
    for (let i = 0; i < leaves; i++) {
      const angle = Math.PI / 2 - side * (0.16 + (i / leaves) * Math.PI * 0.8);
      const size = radius * (0.27 - (0.1 * i) / leaves);
      for (const lean of [-0.62, 0.62]) {
        ctx.save();
        ctx.translate(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
        ctx.rotate(angle - side * (Math.PI / 2) + side * lean);
        ctx.beginPath();
        ctx.ellipse(size * 0.6, 0, size * 0.6, size * 0.2, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

/** Rank, name and coins, white on black: used as the shape and the depth of the engraving. */
function engraving(royal: Royal, width: number, height: number) {
  const h = Math.round((1280 * height) / width);
  return painting(1280, h, (ctx, fit) => {
    laurel(ctx, h * 0.53, h * 0.5, h * 0.36);
    fit(String(royal.rank), h * 0.53, h * 0.69, h * 0.56, h * 0.5);
    const middle = (h + 1280) / 2;
    const room = 1280 - h - 90;
    const lift = royal.you ? h * 0.07 : 0;
    fit(royal.name, middle, h * 0.48 - lift, h * 0.36, room);
    fit(`${coinsText(royal)} coins`, middle, h * 0.8 - lift * 1.5, h * 0.23, room, "600");
    if (royal.you) fit("this is you", middle, h * 0.9, h * 0.14, room, "italic 600");
  });
}

/**
 * A player's profile picture, cropped to a circle on a transparent canvas; their initials until it has loaded, or when
 * they have none. `loaded` runs once the picture is in the texture.
 */
function portrait(royal: Royal, [width, height]: readonly [number, number], [x, y, radius]: readonly [number, number, number], loaded: () => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  if (!ctx) return texture;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.clip();
  const shade = ctx.createRadialGradient(x, y - radius * 0.4, 0, x, y, radius * 1.2);
  shade.addColorStop(0, "#6a2c96");
  shade.addColorStop(1, "#1d0a2c");
  ctx.fillStyle = shade;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.fillStyle = "#ffd980";
  ctx.textAlign = "center";
  ctx.font = `700 ${radius * 0.95}px ${SERIF}`;
  ctx.fillText(initials(royal.name), x, y + radius * 0.33);
  if (royal.avatar) {
    const image = new Image();
    // WebGL may only read pictures loaded in CORS mode.
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const scale = (radius * 2) / Math.min(image.naturalWidth, image.naturalHeight);
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
      texture.needsUpdate = true;
      loaded();
    };
    image.src = `${royal.avatar}?cors`;
  }
  return texture;
}

/** Where a banner's portrait sits, in pixels of a cloth 640 wide. */
const FACE = { y: 480, radius: 158 };

/** The gold threads of a ranked banner: a border, the rank, a wreath around the portrait, the name and the coins. */
function embroidery(royal: Royal, [width, height]: readonly [number, number]) {
  const h = Math.round((640 * height) / width);
  return painting(640, h, (ctx, fit) => {
    ctx.lineWidth = 7;
    ctx.strokeRect(16, -20, 608, h - 4);
    ctx.lineWidth = 5;
    ctx.strokeRect(74, -20, 492, h - 62);
    const star = (x: number, y: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const reach = i % 2 ? 8 : 23;
        ctx.lineTo(x + Math.cos((i * Math.PI) / 4) * reach, y + Math.sin((i * Math.PI) / 4) * reach);
      }
      ctx.fill();
    };
    const rows = Math.round((h - 50) / 66);
    for (let i = 0; i <= rows; i++) for (const x of [45, 595]) star(x, 30 + (i / rows) * (h - 80));
    for (let i = 1; i < 8; i++) star(45 + (i / 8) * 550, h - 50);
    fit(String(royal.rank), 320, h * 0.045 + 165, 200, 270);
    laurel(ctx, 320, FACE.y, FACE.radius + 38, 13);
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(320, FACE.y, FACE.radius + 4, 0, TAU);
    ctx.stroke();
    const top = FACE.y + FACE.radius;
    fit(royal.name, 320, top + 165, 104, 455);
    fit(coinsText(royal), 320, top + 275, 88, 455, "600");
    fit(royal.you ? "coins, and this is you" : "coins", 320, top + 340, 50, 455, "italic 600");
    // The rest of the cloth: a stem of leaves growing down.
    const from = top + 410;
    const room = h - 120 - from;
    if (room < 130) return;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(320, from);
    ctx.lineTo(320, from + room);
    ctx.stroke();
    star(320, from - 6);
    const pairs = Math.floor(room / 95);
    for (let i = 0; i < pairs; i++) {
      const size = 92 * (1 - (0.55 * i) / pairs);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(320, from + 40 + i * 95);
        ctx.rotate(Math.PI / 2 - side * 0.85);
        ctx.beginPath();
        ctx.ellipse(size * 0.75, 0, size * 0.75, size * 0.2, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  });
}

/** Draws the hall with its depth, gathers the moonbeams at a lower resolution and lays them over the picture. */
class HallPass extends Pass {
  private target: WebGLRenderTarget;
  private beams: WebGLRenderTarget;
  private march: ShaderMaterial;
  private combine: ShaderMaterial;
  private quad = new FullScreenQuad();
  constructor(
    private scene: Scene,
    private camera: PerspectiveCamera,
    private time: { value: number },
    samples: number,
    steps: number,
  ) {
    super();
    this.target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples, depthTexture: new DepthTexture(4, 4) });
    this.beams = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
    this.march = new ShaderMaterial({
      defines: { STEPS: steps },
      uniforms: { tDepth: { value: this.target.depthTexture }, uInverse: { value: new Matrix4() }, uEye: { value: new Vector3() }, uTime: time },
      vertexShader: FULLSCREEN,
      fragmentShader: BEAMS,
      depthTest: false,
      depthWrite: false,
    });
    this.combine = new ShaderMaterial({
      uniforms: { tScene: { value: this.target.texture }, tBeams: { value: this.beams.texture }, uTexel: { value: new Vector2() } },
      vertexShader: FULLSCREEN,
      fragmentShader: COMBINE,
      depthTest: false,
      depthWrite: false,
    });
  }
  override setSize(width: number, height: number) {
    this.target.setSize(width, height);
    const w = Math.max(1, Math.ceil(width / 3));
    const h = Math.max(1, Math.ceil(height / 3));
    this.beams.setSize(w, h);
    this.combine.uniforms.uTexel.value.set(1 / w, 1 / h);
  }
  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget) {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.march.uniforms.uInverse.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
    this.march.uniforms.uEye.value.setFromMatrixPosition(this.camera.matrixWorld);
    this.quad.material = this.march;
    renderer.setRenderTarget(this.beams);
    this.quad.render(renderer);
    this.quad.material = this.combine;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
  override dispose() {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.beams.dispose();
    this.march.dispose();
    this.combine.dispose();
    this.quad.dispose();
  }
}

export function createThroneScene(container: HTMLElement, options: ThroneSceneOptions) {
  const { royals, motion } = options;
  const still = motion === "off";
  const calm = motion === "subtle";
  const abort = new AbortController();
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(item: T) => (disposables.push(item), item);

  const renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  // Phones get smaller textures and less treasure. Integrated graphics keep those, but go without the mirrored floor
  // and take fewer steps through the haze.
  const small = window.matchMedia("(pointer: coarse)").matches || container.clientWidth < 640;
  const light = small || integratedGpu(renderer.getContext());
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.domElement.className = "tr3-canvas";
  container.append(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.2, 160);
  const time = { value: 0 };
  const composer = new EffectComposer(renderer);
  const hallPass = new HallPass(scene, camera, time, small ? 2 : 4, light ? 14 : 26);
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.36, 0.7, 1.0);
  const output = new OutputPass();
  const grade = new ShaderPass(new ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: FULLSCREEN, fragmentShader: GRADE }));
  for (const pass of [hallPass, bloom, output, grade]) composer.addPass(pass);

  // --- The floor's mirror image: the hall seen from below the floor, softened by its mipmaps -------------------
  const mirrorTarget = light ? null : keep(new WebGLRenderTarget(4, 4, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter }));
  const mirrorCamera = new PerspectiveCamera();
  const mirrorMatrix = new Matrix4();
  const shared = { uTime: time, uMirror: { value: mirrorTarget?.texture ?? null }, uMirrorMatrix: { value: mirrorMatrix } };
  const hiddenInMirror: Mesh[] = [];
  const mirrorLook = new Vector3();
  function renderMirror() {
    if (!mirrorTarget) return;
    camera.getWorldDirection(mirrorLook);
    mirrorCamera.position.copy(camera.position).setY(-camera.position.y);
    mirrorCamera.up.set(0, -1, 0);
    mirrorLook.y *= -1;
    mirrorCamera.lookAt(mirrorLook.add(mirrorCamera.position));
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
    mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirrorCamera.updateMatrixWorld();
    mirrorMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
    for (const mesh of hiddenInMirror) mesh.visible = false;
    renderer.setRenderTarget(mirrorTarget);
    renderer.clear();
    renderer.render(scene, mirrorCamera);
    for (const mesh of hiddenInMirror) mesh.visible = true;
  }

  // --- Building the hall from its files ------------------------------------------------------------------------
  const flames: ShaderMaterial[] = [];
  async function build() {
    const get = async (name: string, textureOptions?: TextureOptions) => keep(await loadTexture(name, abort.signal, textureOptions));
    const size = small ? "-s" : "";
    const tiled = { anisotropy: small ? 2 : light ? 8 : 16 };
    const baked = { clamp: true, channel: 1, anisotropy: 4 };
    const [hall, lit, probes, list, coinNormal, lead] = await Promise.all([
      loadHall(abort.signal),
      Promise.all(["arch", "col", "dais", "throne", "floor"].map(async (name) => [name, await get(`lm-${name}${size}`, baked)] as const)),
      Promise.all([get("env-hall"), get("env-seat"), get("env-sky")]),
      Promise.all([
        get("stone", { ...tiled, color: true }),
        get("stone-n", tiled),
        get("light", { ...tiled, color: true }),
        get("dark", { ...tiled, color: true }),
        get("smudge"),
        get("frieze-n", tiled),
        get("frieze-m", tiled),
        get("medal-n", tiled),
        get("medal-m", tiled),
        get("panel-n", tiled),
        get("panel-m", tiled),
        get("banner-m", { ...tiled, clamp: true }),
        get("fabric", { ...tiled, color: true }),
        get("velvet", { ...tiled, color: true }),
        get("floor", { ...tiled, clamp: true }),
        get("pile-n", tiled),
        get("pile-m", tiled),
      ]),
      get("coin-n"),
      get("lead", tiled),
    ]);
    if (abort.signal.aborted) return;
    const [stone, stoneN, lightMarble, dark, smudge, friezeN, friezeM, medalN, medalM, panelN, panelM, bannerM, fabric, velvet, floor, pileN, pileM] = list;
    // Matches the scale of the stone's colour.
    stoneN.repeat.set(0.5, 0.5);
    const textures: HallTextures = { stone, stoneN, light: lightMarble, dark, smudge, friezeN, friezeM, medalN, medalM, panelN, panelM, bannerM, fabric, velvet, floor, pileN, pileM };
    const maps = Object.fromEntries(lit);

    const pmrem = new PMREMGenerator(renderer);
    const sphere = keep(new SphereGeometry(60, 48, 32));
    const panorama = (map: Texture, max: number, night = false) => {
      // Its longitude wraps once, which mipmaps would show as a seam.
      map.generateMipmaps = false;
      map.minFilter = LinearFilter;
      return keep(new ShaderMaterial({ defines: night ? { NIGHT: "" } : {}, uniforms: { tMap: { value: map }, uMax: { value: max } }, vertexShader: PANORAMA_VERTEX, fragmentShader: PANORAMA, side: BackSide, depthWrite: false }));
    };
    const reflections = (map: Texture, max: number) => {
      const room = new Scene();
      room.add(new Mesh(sphere, panorama(map, max)));
      return keep(pmrem.fromScene(room, 0, 0.1, 100)).texture;
    };
    const hallLight = reflections(probes[0], hall.meta.probe.hall);
    const seatLight = reflections(probes[1], hall.meta.probe.seat);
    pmrem.dispose();

    const sky = new Mesh(sphere, panorama(probes[2], hall.meta.probe.sky, true));
    sky.position.set(0, 4, -12.7);
    sky.renderOrder = -1;
    scene.add(sky);

    const glass = keep(
      new ShaderMaterial({
        uniforms: { tLead: { value: lead } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform sampler2D tLead; varying vec2 vUv; void main() { float lead = texture2D(tLead, vUv).r; gl_FragColor = vec4(mix(vec3(0.07, 0.05, 0.17), vec3(0.004), lead), mix(0.45, 1.0, lead)); }",
        transparent: true,
        depthWrite: false,
        side: 2,
      }),
    );
    let hoard: Mesh | null = null;
    for (const part of hall.parts) {
      keep(part.geometry);
      if (part.material === "haze") continue;
      const atSeat = part.material === "hoard" || part.group === "throne" || part.group === "dais";
      // Banners carry ranks 4 to 10; without a player for the rank they keep the crown.
      const rank = part.material.startsWith("rank") ? Number(part.material.slice(4)) : 0;
      const royal = royals.find((entry) => entry.rank === rank);
      const cloth = royal ? { ...textures, bannerM: keep(embroidery(royal, rank < 6 ? STANDARD : BANNER)), portrait: keep(bannerFace(royal, rank < 6 ? STANDARD : BANNER)) } : textures;
      const name = royal ? "ranked" : rank ? "banner" : part.material;
      const material = part.group === "raw" ? glass : keep(hallMaterial(name, cloth, maps[part.group] ?? null, hall.meta.lm[part.group] ?? 8, atSeat ? seatLight : hallLight, shared, Boolean(mirrorTarget)));
      const mesh = new Mesh(part.geometry, material);
      if (part.material === "floor") hiddenInMirror.push(mesh);
      if (rank || ["leaf", "banner", "gold", "darkgold", "wood"].includes(part.material)) (material as MeshStandardMaterial).side = 2;
      if (part.material === "hoard") {
        hoard = mesh;
      }
      scene.add(mesh);
    }

    addTreasure(hoard, coinNormal, seatLight);
    addTablets(seatLight);
    addPortraits();
    addAir();
  }

  // --- Loose treasure: coins and cut stones lying on the modelled hoard, and the heaps on the plinths -------------
  function addTreasure(hoard: Mesh | null, normalMap: Texture, environment: Texture) {
    const top = Math.max(1, royals[0]?.balance ?? 1);
    const random = seeded(2026);
    const detail = small ? 0.45 : 1;
    const strewn = hoard ? Math.round(3600 * detail) : 0;
    const heaps = MEDALLIONS.flatMap(({ x, floor }, i) => {
      const royal = royals[i + 1];
      if (!royal) return [];
      // Heaped around the stem of the portrait, as high as the balance is close to the richest.
      const share = Math.min(1, royal.balance / top);
      return [{ x, y: floor, z: -4.55, radius: 0.5 + 0.36 * Math.sqrt(share), height: 0.2 + share * 0.5, count: Math.round((160 + share * 560) * detail) }];
    });
    const metal = { color: new Color(1.0, 0.64, 0.22), metalness: 1, envMap: environment } as const;
    const coin = keep(new CylinderGeometry(0.083, 0.083, 0.016, small ? 9 : 12));
    const coins = keep(new InstancedMesh(coin, keep(new MeshStandardMaterial({ ...metal, roughness: 0.22, normalMap, emissive: new Color(0.16, 0.075, 0.015) })), strewn + heaps.reduce((sum, heap) => sum + heap.count, 0)));
    const core = keep(new MeshStandardMaterial({ ...metal, color: new Color(0.3, 0.16, 0.04), roughness: 0.5 }));
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const spin = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const normal = new Vector3();
    const place = new Vector3();
    const one = new Vector3(1, 1, 1);
    const tone = new Color();
    const profile = (r: number) => Math.pow(1 - r, 1.25) * (1 - 0.18 * (1 - r));
    let index = 0;
    const put = (jitter: number) => {
      normal.x += (random() - 0.5) * jitter;
      normal.z += (random() - 0.5) * jitter;
      turn.setFromUnitVectors(up, normal.normalize()).multiply(spin.setFromAxisAngle(up, random() * TAU));
      coins.setMatrixAt(index, matrix.compose(place, turn, one));
      const shade = 0.6 + 0.4 * random();
      coins.setColorAt(index++, tone.setRGB(shade, shade * (0.94 + random() * 0.08), shade * (0.85 + random() * 0.2)));
    };
    const sampler = hoard ? new MeshSurfaceSampler(hoard).build() : null;
    // Missing from the sampler's type definitions.
    (sampler as unknown as { setRandomGenerator: (generator: () => number) => void } | null)?.setRandomGenerator(random);
    for (let i = 0; i < strewn; i++) {
      sampler?.sample(place, normal);
      place.addScaledVector(normal, 0.012);
      put(0.7);
    }
    for (const heap of heaps) {
      const outline = Array.from({ length: 14 }, (_, i) => new Vector2((i / 13) * heap.radius, profile(i / 13) * heap.height * 0.93)).reverse();
      const body = new Mesh(keep(new LatheGeometry(outline, 32)), core);
      body.position.set(heap.x, heap.y, heap.z);
      scene.add(body);
      for (let i = 0; i < heap.count; i++) {
        const r = Math.pow(random(), 0.55);
        const angle = random() * TAU;
        const slope = ((profile(Math.max(0, r - 0.04)) - profile(Math.min(1, r + 0.04))) * heap.height) / (0.08 * heap.radius);
        place.set(heap.x + Math.cos(angle) * r * heap.radius, heap.y + profile(r) * heap.height + 0.012 + random() * 0.02, heap.z + Math.sin(angle) * r * heap.radius);
        normal.set(Math.cos(angle) * slope, 1, Math.sin(angle) * slope);
        put(0.75);
      }
    }
    scene.add(coins);
    if (!sampler) return;

    const jewels = [new Color(0.75, 0.01, 0.06), new Color(0.03, 0.14, 0.8), new Color(0.01, 0.5, 0.2), new Color(0.42, 0.07, 0.7), new Color(0.5, 0.12, 0.95)];
    const cut = keep(new CylinderGeometry(0.045, 0.075, 0.03, 8, 1).toNonIndexed());
    const base = new CylinderGeometry(0.075, 0.0, 0.075, 8, 1).translate(0, -0.052, 0).toNonIndexed();
    const shape = keep(mergeGeometries([cut, base]));
    base.dispose();
    shape.computeVertexNormals();
    const stones = Math.round(520 * detail);
    const gems = keep(new InstancedMesh(shape, keep(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0.4, envMap: environment, envMapIntensity: 2.4 })), stones));
    for (let i = 0; i < stones; i++) {
      sampler.sample(place, normal);
      place.addScaledVector(normal, 0.04);
      normal.x += (random() - 0.5) * 1.3;
      normal.z += (random() - 0.5) * 1.3;
      gems.setMatrixAt(i, matrix.compose(place, turn.setFromUnitVectors(up, normal.normalize()), one.setScalar(0.8 + random() * random() * 1.7)));
      gems.setColorAt(i, jewels[i % jewels.length]);
    }
    scene.add(gems);
  }

  function addTablets(environment: Texture) {
    const engraved = (texture: Texture, color: Color, width: number, height: number) => {
      const material = keep(new MeshStandardMaterial({ color, metalness: 1, roughness: 0.3, envMap: environment, envMapIntensity: 1.3, emissive: color, emissiveIntensity: 0.3, alphaMap: keep(texture), bumpMap: texture, bumpScale: -3, transparent: true, depthWrite: false }));
      const mesh = new Mesh(keep(new PlaneGeometry(width, height)), material);
      scene.add(mesh);
      return mesh;
    };
    TABLETS.forEach((tablet, i) => {
      const royal = royals[i];
      if (!royal) return;
      const mesh = engraved(engraving(royal, tablet.width, tablet.height), tablet.color, tablet.width - 0.16, (tablet.height * (tablet.width - 0.16)) / tablet.width);
      const along = tablet.height / 2;
      mesh.rotation.x = -TILT;
      mesh.position.set(tablet.x, 0.1 + along * Math.cos(TILT) + 0.008 * Math.sin(TILT), tablet.z - along * Math.sin(TILT) + 0.008 * Math.cos(TILT));
    });
    MEDALLIONS.forEach((medallion, i) => {
      if (!royals[i + 1]) return;
      const numeral = painting(512, 512, (ctx, fit) => {
        laurel(ctx, 256, 256, 200, 13);
        fit(String(i + 2), 256, 360, 310, 300);
      });
      // Dark on the bright metal of the disc.
      const mesh = engraved(numeral, new Color(0.05, 0.035, 0.025), 0.82, 0.82);
      (mesh.material as MeshStandardMaterial).emissiveIntensity = 0;
      mesh.position.set(medallion.x, medallion.y, medallion.z + 0.062);
    });
  }

  /** Once a profile picture has arrived; a still hall has to be drawn again. */
  const redraw = () => {
    if (!abort.signal.aborted && ready && still) frame(performance.now());
  };
  const bannerFace = (royal: Royal, [width, height]: readonly [number, number]) => portrait(royal, [640, Math.round((640 * height) / width)], [320, FACE.y, FACE.radius], redraw);

  /** The pictures of the first three, in the gilded frames on the throne and the plinths. */
  function addPortraits() {
    FRAMES.forEach(({ x, y, z, radius }, i) => {
      const royal = royals[i];
      if (!royal) return;
      const picture = keep(portrait(royal, [512, 512], [256, 256, 256], redraw));
      const face = new Mesh(keep(new CircleGeometry(radius, 64)), keep(new MeshBasicMaterial({ map: picture, color: new Color(0.8, 0.8, 0.8) })));
      face.position.set(x, y, z + 0.03);
      scene.add(face);
    });
  }

  function addAir() {
    const flameShape = keep(new PlaneGeometry(1.0, 1.25).translate(0, 0.6, 0));
    for (const side of [-1, 1]) {
      const material = keep(new ShaderMaterial({ uniforms: { uTime: time, uSeed: { value: side * 7.3 + 10 } }, vertexShader: FLAME_VERTEX, fragmentShader: FLAME, transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2 }));
      flames.push(material);
      const flame = new Mesh(flameShape, material);
      flame.position.set(side * 2.95, 1.7, -5.98);
      flame.frustumCulled = false;
      scene.add(flame);
    }
    const candles = keep(new BufferGeometry());
    candles.setAttribute("position", new Float32BufferAttribute(CANDLES.flat(), 3));
    const lights = new Points(candles, keep(new ShaderMaterial({ uniforms: { uTime: time, uScale: dustScale }, vertexShader: CANDLE_VERTEX, fragmentShader: CANDLE, transparent: true, depthWrite: false, blending: AdditiveBlending })));
    scene.add(lights);

    const random = seeded(77);
    const count = small ? 500 : 1400;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions.set([(random() - 0.5) * 13, random() * 9, 8 - random() * 26], i * 3);
      seeds[i] = random();
    }
    const geometry = keep(new BufferGeometry());
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new Float32BufferAttribute(seeds, 1));
    const dust = new Points(geometry, keep(new ShaderMaterial({ uniforms: { uTime: time, uScale: dustScale }, vertexShader: DUST_VERTEX, fragmentShader: DUST, transparent: true, depthWrite: false, blending: AdditiveBlending })));
    dust.frustumCulled = false;
    scene.add(dust);
  }

  // --- Sizing and camera -----------------------------------------------------------------------------------------
  const dustScale = { value: 800 };
  let ready = false;
  const governor = createFrameGovernor(resize, fail);
  function resize() {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const ratio = renderPixelRatio(width, height, Math.max(window.devicePixelRatio, small ? 1 : light ? 1.25 : 1.6), small ? 1.25 : 2) * governor.scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    mirrorTarget?.setSize(Math.ceil((width * ratio) / 2), Math.ceil((height * ratio) / 2));
    dustScale.value = height * ratio;
    // The hall is framed for the part of the page the ranking leaves free, and simply continues behind it.
    const covered = Math.min(options.covered(), width * 0.5);
    camera.aspect = (width - covered) / height;
    if (covered) camera.setViewOffset(width - covered, height, 0, 0, width, height);
    else camera.clearViewOffset();
    if (ready && still) frame(performance.now());
  }

  const pointer = new Vector2();
  const eased = new Vector2();
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const box = container.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width - 0.5) * 2, ((event.clientY - box.top) / box.height - 0.5) * 2);
  };
  const onLeave = () => pointer.set(0, 0);
  if (!still) {
    container.addEventListener("pointermove", onPointer);
    container.addEventListener("pointerleave", onLeave);
  }

  const HOLD = 0.7;
  const FLIGHT = calm ? 3.5 : 6;
  let clock = 0;
  let last = 0;
  /** The guided view: the flight in, then the slow drift in front of the podium. */
  function guided() {
    const t = still ? 1 : Math.min(1, Math.max(0, (clock - HOLD) / FLIGHT));
    const ease = t * t * t * (t * (t * 6 - 15) + 10);
    const eye = new Vector3().lerpVectors(START.eye, REST.eye, ease);
    const look = new Vector3().lerpVectors(START.look, REST.look, ease);
    const drift = still ? 0 : ease * (calm ? 0.12 : 0.3);
    eye.x += Math.sin(clock * 0.16) * drift + eased.x * 0.75 * ease;
    eye.y += Math.sin(clock * 0.21) * drift * 0.25 - eased.y * 0.4 * ease;
    look.x += eased.x * 0.2 * ease;
    return { eye, look, fov: START.fov + (REST.fov - START.fov) * ease };
  }
  const visitor = createLook({ container, camera, rest: guided, still, ownsWheel: () => options.covered() > 0, wake: () => play(), onAway: options.onAway });

  function frame(now: number) {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    // The clock stops while the hall is off screen, so the flight is never missed.
    clock += dt;
    last = now;
    time.value = still ? 4 : clock;
    eased.lerp(pointer, 0.035);
    let fov: number;
    if (visitor.active) {
      // Whoever looks around has seen enough of the flight.
      clock = Math.max(clock, HOLD + FLIGHT);
      visitor.update(dt);
      fov = visitor.fov;
    } else {
      const view = guided();
      camera.position.copy(view.eye);
      camera.lookAt(view.look);
      fov = view.fov;
    }
    const across = Math.tan(((fov / 2) * Math.PI) / 180);
    // Tall screens see a little less of the sides, very wide ones a little less of the height.
    camera.fov = (2 * Math.atan(across / Math.min(1.9, Math.max(0.95, camera.aspect))) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderMirror();
    composer.render();
  }

  // --- Only animate while visible on screen and in a visible tab --------------------------------------------------
  let raf = 0;
  let onScreen = true;
  let running = false;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    governor.tick(now);
    frame(now);
    // A still hall is only drawn while someone looks around.
    if (still && !visitor.moving) stop();
  };
  function play() {
    if (!ready || (still && !visitor.active) || running || !onScreen || document.hidden) return;
    running = true;
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }
  function fail() {
    if (abort.signal.aborted) return;
    stop();
    options.onFail();
  }
  const visibility = () => (document.hidden ? stop() : play());
  document.addEventListener("visibilitychange", visibility);
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) play();
    else stop();
  });
  seen.observe(container);
  const sized = new ResizeObserver(resize);
  sized.observe(container);
  resize();

  build()
    .then(async () => {
      if (abort.signal.aborted) return;
      // Shaders compile in the background, so the page stays responsive.
      await renderer.compileAsync(scene, camera);
      if (abort.signal.aborted) return;
      ready = true;
      visitor.open();
      frame(performance.now());
      options.onReady();
      play();
    })
    .catch((error: unknown) => {
      if (abort.signal.aborted) return;
      console.error("Throne Room:", error);
      fail();
    });

  return {
    /** Glides to the place of a rank from 1 to 10. */
    visit: (rank: number) => ready && visitor.visit(rank),
    /** Back to the view of the podium. */
    home: () => visitor.home(),
    destroy() {
      abort.abort();
      stop();
      visitor.destroy();
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      container.removeEventListener("pointermove", onPointer);
      container.removeEventListener("pointerleave", onLeave);
      for (const item of disposables) item.dispose();
      for (const pass of [hallPass, bloom, output, grade]) pass.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export type ThroneScene = ReturnType<typeof createThroneScene>;
