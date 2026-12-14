import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { radialTexture, studioEnvironment } from "@/components/showcase/three-kit";
import { createFrameGovernor, renderPixelRatio } from "@/lib/render-budget";

/**
 * The Throne Room in 3D: a torch-lit treasure hall. The richest player's throne stands on a stepped dais with a
 * crown floating above it; second and third stand on silver and bronze pedestals. Every heap of coins is sized to a
 * fortune. Everything is built from primitives and instancing at load, with no downloaded models or textures.
 */

export type Royal = { name: string; balance: number; you: boolean; rank: number };
export type ThroneSceneOptions = {
  royals: Royal[];
  /** "off" renders a single still frame; "subtle" keeps the room alive but calmer. */
  motion: "full" | "subtle" | "off";
  /** Called once if the device can't keep up, so the page can show its flat layout instead. */
  onFail: () => void;
};

const TAU = Math.PI * 2;
const GOLD = new Color(0xffc94a);

/** Small seeded generator, so the hall is laid out the same on every visit. */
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

/** A canvas-painted texture: velvet, marble, banners. */
function painted(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(...repeat);
  }
  return texture;
}

function marbleTexture() {
  const random = seeded(7);
  return painted(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = "#1a0f1c";
      ctx.fillRect(0, 0, 512, 512);
      // Checkered slabs with soft veins.
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = (x + y) % 2 ? "#24132a" : "#160b18";
          ctx.fillRect(x * 128 + 1, y * 128 + 1, 126, 126);
        }
      }
      ctx.strokeStyle = "rgba(255, 214, 140, 0.07)";
      for (let i = 0; i < 40; i++) {
        ctx.lineWidth = 0.5 + random() * 1.4;
        ctx.beginPath();
        let x = random() * 512;
        let y = random() * 512;
        ctx.moveTo(x, y);
        for (let s = 0; s < 6; s++) {
          x += (random() - 0.5) * 90;
          y += (random() - 0.2) * 60;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255, 200, 90, 0.16)";
      ctx.lineWidth = 2;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 128, 0);
        ctx.lineTo(i * 128, 512);
        ctx.moveTo(0, i * 128);
        ctx.lineTo(512, i * 128);
        ctx.stroke();
      }
    },
    [6, 8],
  );
}

function velvetTexture(base: string, light: string) {
  return painted(256, 256, (ctx) => {
    const fade = ctx.createLinearGradient(0, 0, 256, 0);
    fade.addColorStop(0, base);
    fade.addColorStop(0.5, light);
    fade.addColorStop(1, base);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 256, 256);
    // Vertical folds.
    for (let x = 0; x < 256; x += 32) {
      const fold = ctx.createLinearGradient(x, 0, x + 32, 0);
      fold.addColorStop(0, "rgba(0,0,0,0.35)");
      fold.addColorStop(0.5, "rgba(255,255,255,0.06)");
      fold.addColorStop(1, "rgba(0,0,0,0.35)");
      ctx.fillStyle = fold;
      ctx.fillRect(x, 0, 32, 256);
    }
  });
}

function bannerTexture(field: string) {
  return painted(128, 320, (ctx) => {
    ctx.fillStyle = field;
    ctx.fillRect(0, 0, 128, 320);
    ctx.strokeStyle = "#f6c445";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 6, 108, 290);
    // A crown emblem.
    ctx.fillStyle = "#f6c445";
    ctx.beginPath();
    ctx.moveTo(34, 150);
    ctx.lineTo(28, 104);
    ctx.lineTo(48, 124);
    ctx.lineTo(64, 92);
    ctx.lineTo(80, 124);
    ctx.lineTo(100, 104);
    ctx.lineTo(94, 150);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(34, 156, 60, 10);
    ctx.beginPath();
    ctx.arc(64, 210, 16, 0, TAU);
    ctx.lineWidth = 4;
    ctx.stroke();
  });
}

/** A label that follows a point in the room (CSS2D), built with textContent only. */
function plaque(kind: "king" | "silver" | "bronze", title: string, royal: Royal) {
  const root = document.createElement("div");
  root.className = "tr3-plaque";
  root.dataset.kind = kind;
  if (royal.you) root.dataset.you = "";
  const titleEl = document.createElement("span");
  titleEl.className = "tr3-plaque-title";
  titleEl.textContent = title;
  const name = document.createElement("span");
  name.className = "tr3-plaque-name";
  name.textContent = royal.name;
  if (royal.you) {
    const you = document.createElement("span");
    you.className = "tr3-plaque-you";
    you.textContent = "you";
    name.append(you);
  }
  const coins = document.createElement("span");
  coins.className = "tr3-plaque-coins";
  coins.textContent = royal.balance.toLocaleString("en");
  root.append(titleEl, name, coins);
  return new CSS2DObject(root);
}

export function createThroneScene(container: HTMLElement, options: ThroneSceneOptions) {
  const { royals, motion } = options;
  const still = motion === "off";
  const calm = motion === "subtle";
  const king = royals[0];
  const top = Math.max(1, king?.balance ?? 1);
  const share = (royal: Royal | undefined) => (royal ? Math.max(0.12, Math.min(1, royal.balance / top)) : 0);

  // --- Renderer, camera, post-processing --------------------------------------------------------------------
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.domElement.className = "tr3-canvas";
  container.append(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.className = "tr3-labels";
  container.append(labels.domElement);

  const scene = new Scene();
  scene.background = new Color(0x0b0510);
  scene.fog = new FogExp2(0x12071a, 0.055);
  const environment = studioEnvironment(renderer, new Color(0xffb347), new Color(0x9b4dff), true, 1.2);
  scene.environment = environment;

  const camera = new PerspectiveCamera(42, 1, 0.1, 80);
  const lookAt = new Vector3(0, 1.55, -2.8);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), calm ? 0.55 : 0.75, 0.55, 0.78);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Everything created is disposed on teardown.
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const geo = <T extends BufferGeometry>(g: T) => (geometries.push(g), g);
  const mat = <T extends Material>(m: T) => (materials.push(m), m);
  const add = (g: BufferGeometry, m: Material, position: [number, number, number], parent: Object3D = scene, rotation?: [number, number, number]) => {
    const mesh = new Mesh(g, m);
    mesh.position.set(...position);
    if (rotation) mesh.rotation.set(...rotation);
    parent.add(mesh);
    return mesh;
  };

  // --- Materials ---------------------------------------------------------------------------------------------
  const gold = mat(new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.22 }));
  const darkGold = mat(new MeshStandardMaterial({ color: 0xb07a18, metalness: 1, roughness: 0.38 }));
  const silver = mat(new MeshStandardMaterial({ color: 0xdfe6f2, metalness: 1, roughness: 0.2 }));
  const bronze = mat(new MeshStandardMaterial({ color: 0xd08a4e, metalness: 1, roughness: 0.3 }));
  const velvet = mat(new MeshStandardMaterial({ map: velvetTexture("#4a0619", "#a3143a"), roughness: 0.85, metalness: 0 }));
  const carpet = mat(new MeshStandardMaterial({ map: velvetTexture("#55071d", "#8d1131"), roughness: 0.95 }));
  const stone = mat(new MeshStandardMaterial({ color: 0x2a1830, roughness: 0.6, metalness: 0.1 }));
  const marble = mat(new MeshStandardMaterial({ map: marbleTexture(), roughness: 0.18, metalness: 0.2 }));
  const coinMaterial = mat(new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.28, emissive: 0x3a2200, emissiveIntensity: 0.35 }));
  const gemColors = [0xff2e5a, 0x4c8dff, 0x34d399, 0xb384ff];
  const gemMaterials = gemColors.map((color) => mat(new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, metalness: 0.2, roughness: 0.05 })));

  // --- The hall ------------------------------------------------------------------------------------------------
  const floor = add(geo(new PlaneGeometry(26, 34)), marble, [0, 0, -2], scene, [-Math.PI / 2, 0, 0]);
  floor.receiveShadow = false;
  add(geo(new PlaneGeometry(2.4, 13)), carpet, [0, 0.012, 2.6], scene, [-Math.PI / 2, 0, 0]);
  const carpetTrim = geo(new BoxGeometry(0.06, 0.02, 13));
  add(carpetTrim, gold, [-1.22, 0.02, 2.6]);
  add(carpetTrim, gold, [1.22, 0.02, 2.6]);

  // Back wall with a great gold-trimmed arch.
  add(geo(new PlaneGeometry(26, 14)), stone, [0, 7, -8.5]);
  const arch = add(geo(new TorusGeometry(4.6, 0.12, 12, 64, Math.PI)), gold, [0, 4.2, -8.4]);
  arch.scale.set(1, 1.15, 1);
  add(geo(new BoxGeometry(0.24, 4.2, 0.24)), gold, [-4.6, 2.1, -8.4]);
  add(geo(new BoxGeometry(0.24, 4.2, 0.24)), gold, [4.6, 2.1, -8.4]);
  // The arch's glowing alcove behind the throne.
  const alcove = mat(new MeshBasicMaterial({ map: radialTexture([[0, "rgba(255,170,60,0.55)"], [0.5, "rgba(160,40,90,0.25)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false }));
  add(geo(new PlaneGeometry(10, 10)), alcove, [0, 4, -8.3]);

  // Columns down both sides, each with a gold capital and base.
  const shaft = geo(new CylinderGeometry(0.38, 0.44, 7, 20));
  const ring = geo(new CylinderGeometry(0.62, 0.62, 0.32, 20));
  const pillarMaterial = mat(new MeshStandardMaterial({ color: 0x3a2236, roughness: 0.35, metalness: 0.15 }));
  const columnZ = [3.5, 0, -3.5, -7];
  for (const side of [-1, 1]) {
    for (const z of columnZ) {
      const x = side * 6.2;
      add(shaft, pillarMaterial, [x, 3.5, z]);
      add(ring, gold, [x, 0.16, z]);
      add(ring, gold, [x, 6.9, z]);
    }
  }

  // Banners hung between the columns.
  const bannerGeometry = geo(new PlaneGeometry(1.1, 2.75));
  const banners: Mesh[] = [];
  const crimsonBanner = mat(new MeshStandardMaterial({ map: bannerTexture("#7a1030"), side: DoubleSide, roughness: 0.8 }));
  const violetBanner = mat(new MeshStandardMaterial({ map: bannerTexture("#3b1a6b"), side: DoubleSide, roughness: 0.8 }));
  for (const side of [-1, 1]) {
    for (const [index, z] of [1.75, -1.75, -5.25].entries()) {
      const banner = add(bannerGeometry, index % 2 ? violetBanner : crimsonBanner, [side * 6.05, 4.6, z], scene, [0, (side * -Math.PI) / 2, 0]);
      banners.push(banner);
    }
  }

  // --- The dais and the throne ------------------------------------------------------------------------------
  const dais = new Group();
  dais.position.set(0, 0, -3.2);
  scene.add(dais);
  [
    [5.4, 0.22, 3.4, 0.11],
    [4.2, 0.22, 2.6, 0.33],
    [3.0, 0.22, 1.9, 0.55],
  ].forEach(([w, h, d, y]) => {
    add(geo(new BoxGeometry(w, h, d)), stone, [0, y, 0], dais);
    add(geo(new BoxGeometry(w + 0.02, 0.03, 0.05)), gold, [0, y + h / 2, d / 2], dais);
  });

  const throne = new Group();
  throne.position.set(0, 0.66, -0.2);
  dais.add(throne);
  add(geo(new BoxGeometry(1.7, 0.5, 1.2)), gold, [0, 0.25, 0], throne);
  add(geo(new BoxGeometry(1.5, 0.16, 1.05)), velvet, [0, 0.58, 0.05], throne);
  add(geo(new BoxGeometry(1.7, 2.6, 0.22)), gold, [0, 1.8, -0.52], throne);
  add(geo(new BoxGeometry(1.32, 2.2, 0.06)), velvet, [0, 1.75, -0.39], throne);
  // Rounded top of the back, a crest and its ruby.
  add(geo(new CylinderGeometry(0.85, 0.85, 0.22, 32, 1, false, 0, Math.PI)), gold, [0, 3.1, -0.52], throne, [Math.PI / 2, 0, Math.PI / 2]);
  add(geo(new ConeGeometry(0.14, 0.55, 4)), gold, [0, 4.15, -0.52], throne);
  add(geo(new OctahedronGeometry(0.2)), gemMaterials[0], [0, 3.55, -0.38], throne);
  for (const side of [-1, 1]) {
    // Armrests, finials, posts and spires.
    add(geo(new BoxGeometry(0.24, 0.32, 1.25)), darkGold, [side * 0.92, 0.82, 0.02], throne);
    add(geo(new SphereGeometry(0.16, 20, 14)), gold, [side * 0.92, 1.02, 0.6], throne);
    add(geo(new OctahedronGeometry(0.09)), gemMaterials[1], [side * 0.92, 1.24, 0.6], throne);
    add(geo(new CylinderGeometry(0.09, 0.11, 2.9, 12)), gold, [side * 0.95, 1.45, -0.52], throne);
    add(geo(new ConeGeometry(0.13, 0.45, 12)), gold, [side * 0.95, 3.12, -0.52], throne);
    add(geo(new SphereGeometry(0.1, 16, 12)), gold, [side * 0.95, 3.42, -0.52], throne);
  }

  // The crown, floating and turning above the seat.
  const crown = new Group();
  crown.position.set(0, 2.05, -0.05);
  throne.add(crown);
  add(geo(new CylinderGeometry(0.34, 0.3, 0.2, 32, 1, true)), gold, [0, 0, 0], crown).material = mat(new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.15, side: DoubleSide, emissive: 0x6b4500, emissiveIntensity: 0.5 }));
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * TAU;
    add(geo(new ConeGeometry(0.07, 0.24, 8)), gold, [Math.cos(angle) * 0.32, 0.2, Math.sin(angle) * 0.32], crown);
    add(geo(new SphereGeometry(0.04, 10, 8)), gold, [Math.cos(angle) * 0.32, 0.34, Math.sin(angle) * 0.32], crown);
    add(geo(new OctahedronGeometry(0.045)), gemMaterials[i % gemMaterials.length], [Math.cos(angle + TAU / 12) * 0.33, 0, Math.sin(angle + TAU / 12) * 0.33], crown);
  }
  const crownHalo = new Sprite(mat(new SpriteMaterial({ map: radialTexture([[0, "rgba(255,226,140,0.9)"], [0.4, "rgba(255,180,60,0.25)"], [1, "rgba(0,0,0,0)"]]), blending: AdditiveBlending, depthWrite: false, transparent: true })));
  crownHalo.scale.set(1.6, 1.6, 1);
  crown.add(crownHalo);

  // --- Pedestals for second and third ------------------------------------------------------------------
  const pedestal = (royal: Royal | undefined, x: number, height: number, metal: MeshStandardMaterial) => {
    const group = new Group();
    group.position.set(x, 0, -1.4);
    scene.add(group);
    add(geo(new CylinderGeometry(0.85, 0.95, height, 40)), metal, [0, height / 2, 0], group);
    add(geo(new CylinderGeometry(1.0, 1.0, 0.1, 40)), darkGold, [0, height + 0.05, 0], group);
    add(geo(new CylinderGeometry(1.05, 1.05, 0.12, 40)), darkGold, [0, 0.06, 0], group);
    return { group, top: height + 0.1, royal };
  };
  const second = pedestal(royals[1], -3.15, 1.15, silver);
  const third = pedestal(royals[2], 3.15, 0.85, bronze);

  // --- Coins: every heap is one instanced mesh --------------------------------------------------------------
  const coinGeometry = geo(new CylinderGeometry(0.11, 0.11, 0.022, 18));
  type Heap = { x: number; y: number; z: number; radius: number; height: number; count: number };
  const heaps: Heap[] = [];
  // The king's hoard on both sides of the dais.
  const kingHoard = share(king);
  if (king) {
    heaps.push({ x: -2.1, y: 0.22, z: -3.0, radius: 1.0 + kingHoard * 0.5, height: 0.6 + kingHoard * 0.9, count: Math.round(420 + kingHoard * 700) });
    heaps.push({ x: 2.1, y: 0.22, z: -3.0, radius: 1.0 + kingHoard * 0.5, height: 0.55 + kingHoard * 0.85, count: Math.round(400 + kingHoard * 650) });
    heaps.push({ x: 0, y: 0.66, z: -2.15, radius: 0.75, height: 0.22 + kingHoard * 0.2, count: 160 });
  }
  for (const stand of [second, third]) {
    if (!stand.royal) continue;
    const size = share(stand.royal);
    heaps.push({ x: stand.group.position.x, y: stand.top, z: stand.group.position.z, radius: 0.78, height: 0.2 + size * 0.7, count: Math.round(120 + size * 360) });
  }
  // Treasure along the hall's edges.
  for (const [x, z, radius, height, count] of [
    [-4.8, 1.6, 0.9, 0.5, 240],
    [4.9, 1.2, 1.0, 0.6, 280],
    [-5.0, -5.6, 1.2, 0.8, 380],
    [5.1, -5.8, 1.1, 0.7, 340],
    [-2.6, 3.8, 0.55, 0.25, 90],
    [2.9, 3.4, 0.6, 0.3, 110],
  ] as const) {
    heaps.push({ x, y: 0, z, radius, height, count });
  }

  const random = seeded(2026);
  const placed = heaps.reduce((sum, heap) => sum + heap.count, 0);
  const coins = new InstancedMesh(coinGeometry, coinMaterial, placed);
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const euler = new Object3D();
  const scale = new Vector3(1, 1, 1);
  const gemSpots: Vector3[] = [];
  let index = 0;
  for (const heap of heaps) {
    for (let i = 0; i < heap.count; i++) {
      // A cone: more coins near the middle, stacked higher there.
      const r = heap.radius * Math.sqrt(random());
      const angle = random() * TAU;
      const rise = heap.height * Math.pow(1 - r / heap.radius, 1.4) * (0.55 + random() * 0.45);
      euler.rotation.set((random() - 0.5) * 1.1, random() * TAU, (random() - 0.5) * 1.1);
      quaternion.setFromEuler(euler.rotation);
      matrix.compose(new Vector3(heap.x + Math.cos(angle) * r, heap.y + 0.012 + rise, heap.z + Math.sin(angle) * r), quaternion, scale);
      coins.setMatrixAt(index++, matrix);
      if (i % 37 === 0) gemSpots.push(new Vector3(heap.x + Math.cos(angle) * r * 0.8, heap.y + rise + 0.05, heap.z + Math.sin(angle) * r * 0.8));
    }
  }
  coins.instanceMatrix.needsUpdate = true;
  scene.add(coins);

  // Gems scattered in the gold.
  const gemGeometry = geo(new OctahedronGeometry(0.07));
  gemMaterials.forEach((material, colour) => {
    const spots = gemSpots.filter((_, i) => i % gemMaterials.length === colour);
    const gems = new InstancedMesh(gemGeometry, material, Math.max(1, spots.length));
    spots.forEach((spot, i) => {
      euler.rotation.set(random() * TAU, random() * TAU, 0);
      quaternion.setFromEuler(euler.rotation);
      gems.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
    });
    gems.count = spots.length;
    gems.instanceMatrix.needsUpdate = true;
    scene.add(gems);
  });

  // Open chests overflowing with light.
  const chestGlow = mat(new MeshBasicMaterial({ color: 0xffd36b }));
  const chestWood = mat(new MeshStandardMaterial({ color: 0x4a2412, roughness: 0.7 }));
  for (const [x, z, turn] of [
    [-3.9, -3.9, 0.5],
    [3.9, -4.1, -0.5],
    [-2.9, 2.2, 0.3],
  ] as const) {
    const chest = new Group();
    chest.position.set(x, 0, z);
    chest.rotation.y = turn;
    scene.add(chest);
    add(geo(new BoxGeometry(0.9, 0.5, 0.55)), chestWood, [0, 0.25, 0], chest);
    add(geo(new BoxGeometry(0.92, 0.06, 0.57)), gold, [0, 0.12, 0], chest);
    add(geo(new BoxGeometry(0.92, 0.06, 0.57)), gold, [0, 0.42, 0], chest);
    add(geo(new PlaneGeometry(0.84, 0.5)), chestGlow, [0, 0.5, 0], chest, [-Math.PI / 2, 0, 0]);
    const lid = add(geo(new BoxGeometry(0.9, 0.08, 0.55)), chestWood, [0, 0.72, -0.4], chest, [-1.1, 0, 0]);
    add(geo(new BoxGeometry(0.92, 0.09, 0.06)), gold, [0, 0, 0.25], lid);
  }

  // --- Lights -------------------------------------------------------------------------------------------
  scene.add(new AmbientLight(0x2a1630, 0.9));
  scene.add(new HemisphereLight(0xffcf8a, 0x1a0820, 0.45));
  const spot = new SpotLight(0xffe2a6, 70, 22, 0.5, 0.55, 1.4);
  spot.position.set(0, 9.5, 0.5);
  spot.target.position.set(0, 1.4, -3.2);
  scene.add(spot, spot.target);
  const rim = new PointLight(0xb070ff, 18, 14, 1.6);
  rim.position.set(0, 4.5, -7.2);
  scene.add(rim);

  // Torches on the four front columns: a flickering light and a flame sprite.
  const flameTexture = radialTexture([[0, "rgba(255,250,220,1)"], [0.25, "rgba(255,190,80,0.95)"], [0.6, "rgba(255,90,20,0.35)"], [1, "rgba(0,0,0,0)"]]);
  const torches: { light: PointLight; flame: Sprite; seed: number }[] = [];
  for (const [i, [x, z]] of ([
    [-5.75, 0],
    [5.75, 0],
    [-5.75, -3.5],
    [5.75, -3.5],
  ] as const).entries()) {
    add(geo(new CylinderGeometry(0.05, 0.08, 0.7, 10)), darkGold, [x, 3.05, z], scene, [0, 0, x < 0 ? -0.35 : 0.35]);
    add(geo(new CylinderGeometry(0.17, 0.1, 0.18, 14)), gold, [x + (x < 0 ? 0.13 : -0.13), 3.42, z]);
    const flame = new Sprite(mat(new SpriteMaterial({ map: flameTexture, blending: AdditiveBlending, depthWrite: false, transparent: true })));
    flame.position.set(x + (x < 0 ? 0.13 : -0.13), 3.72, z);
    flame.scale.set(0.55, 0.85, 1);
    scene.add(flame);
    const light = new PointLight(0xff9a3c, 9, 9, 1.7);
    light.position.copy(flame.position);
    scene.add(light);
    torches.push({ light, flame, seed: i * 1.7 });
  }

  // --- Coins raining from the ceiling, and embers in the air --------------------------------------------
  const RAIN = still ? 0 : calm ? 30 : 90;
  const rain = new InstancedMesh(coinGeometry, coinMaterial, Math.max(1, RAIN));
  rain.instanceMatrix.setUsage(DynamicDrawUsage);
  rain.count = RAIN;
  const drops = Array.from({ length: RAIN }, () => ({
    x: (random() - 0.5) * 11,
    z: -6 + random() * 9,
    y: random() * 10,
    speed: 0.9 + random() * 1.1,
    spin: (random() - 0.5) * 8,
    tilt: random() * TAU,
  }));
  scene.add(rain);

  const EMBERS = still ? 260 : 520;
  const emberPositions = new Float32Array(EMBERS * 3);
  for (let i = 0; i < EMBERS; i++) {
    emberPositions[i * 3] = (random() - 0.5) * 14;
    emberPositions[i * 3 + 1] = random() * 8;
    emberPositions[i * 3 + 2] = -8 + random() * 13;
  }
  const emberGeometry = geo(new BufferGeometry());
  emberGeometry.setAttribute("position", new Float32BufferAttribute(emberPositions, 3));
  const embers = new Points(
    emberGeometry,
    mat(new PointsMaterial({ size: 0.06, map: radialTexture([[0, "rgba(255,230,160,1)"], [1, "rgba(0,0,0,0)"]]), blending: AdditiveBlending, depthWrite: false, transparent: true, color: 0xffd27a })),
  );
  scene.add(embers);

  // --- Name plaques ---------------------------------------------------------------------------------------
  // Wide: the Sovereign's on the front of the dais (the throne stays in view), the others in front of their
  // pedestals. Narrow: the Sovereign's above the throne and the others down on the floor, so none overlap.
  const kingLabel = king ? plaque("king", "The Sovereign", king) : null;
  if (kingLabel) dais.add(kingLabel);
  const standLabels = [second, third].flatMap((stand, i) => {
    if (!stand.royal) return [];
    const label = plaque(i === 0 ? "silver" : "bronze", i === 0 ? "Second" : "Third", stand.royal);
    stand.group.add(label);
    return [label];
  });
  function placeLabels(narrow: boolean) {
    kingLabel?.position.set(0, narrow ? 5.1 : 0.05, narrow ? -0.4 : 1.95);
    for (const label of standLabels) label.position.set(0, narrow ? 0.05 : 0.25, narrow ? 1.6 : 1.15);
  }

  // --- Sizing, camera and the loop -------------------------------------------------------------------------
  let width = 1;
  let height = 1;
  const governor = createFrameGovernor(() => resize(), () => {
    stop();
    options.onFail();
  });
  function resize() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    const ratio = renderPixelRatio(width, height, window.devicePixelRatio, 1.75) * governor.scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    bloom.resolution.set(width / 2, height / 2);
    labels.setSize(width, height);
    camera.aspect = width / height;
    // Narrow screens step back so both pedestals stay in frame.
    camera.fov = width < 640 ? 58 : width < 900 ? 50 : 42;
    camera.updateProjectionMatrix();
    placeLabels(width < 640);
    if (still) frame(performance.now());
  }

  const pointer = new Vector2();
  const eased = new Vector2();
  const onPointer = (event: PointerEvent) => {
    const box = container.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width - 0.5) * 2, ((event.clientY - box.top) / box.height - 0.5) * 2);
  };
  if (!still) container.addEventListener("pointermove", onPointer);

  const start = performance.now();
  const INTRO = still ? 0 : 3200;
  const temp = new Vector3();
  function frame(now: number) {
    const t = (now - start) / 1000;
    const intro = INTRO ? Math.min(1, (now - start) / INTRO) : 1;
    const ease = 1 - Math.pow(1 - intro, 3);

    // Fly in down the carpet, then drift and follow the pointer a little.
    eased.lerp(pointer, 0.04);
    const sway = still ? 0 : Math.sin(t * (calm ? 0.06 : 0.11)) * (calm ? 0.5 : 1.1);
    const distance = width < 640 ? 11.5 : width < 900 ? 11 : 10.4;
    camera.position.set(sway + eased.x * 0.7, 2.9 + (1 - ease) * 1.5 - eased.y * 0.35, distance + (1 - ease) * 7);
    camera.lookAt(temp.copy(lookAt).setX(lookAt.x + eased.x * 0.25));

    if (!still) {
      crown.rotation.y = t * 0.6;
      crown.position.y = 2.05 + Math.sin(t * 1.4) * 0.08;
      crownHalo.material.opacity = 0.75 + Math.sin(t * 2.1) * 0.2;
      for (const [i, banner] of banners.entries()) banner.rotation.z = Math.sin(t * 0.7 + i) * 0.025;
      for (const torch of torches) {
        const flicker = Math.sin(t * 13 + torch.seed) * 0.5 + Math.sin(t * 7.3 + torch.seed * 2) * 0.5;
        torch.light.intensity = 8 + flicker * (calm ? 0.8 : 2);
        torch.flame.scale.set(0.5 + flicker * 0.05, 0.85 + flicker * 0.12, 1);
      }
      const dt = 1 / 60;
      for (const [i, drop] of drops.entries()) {
        drop.y -= drop.speed * dt * 1.6;
        if (drop.y < 0.05) drop.y = 9 + Math.random() * 2;
        euler.rotation.set(drop.tilt + t * drop.spin * 0.3, t * drop.spin, 0.6);
        quaternion.setFromEuler(euler.rotation);
        rain.setMatrixAt(i, matrix.compose(temp.set(drop.x, drop.y, drop.z), quaternion, scale));
      }
      rain.instanceMatrix.needsUpdate = true;
      const positions = emberGeometry.getAttribute("position");
      for (let i = 0; i < EMBERS; i++) {
        let y = positions.getY(i) + dt * (0.15 + (i % 7) * 0.04);
        if (y > 8) y = 0;
        positions.setY(i, y);
        positions.setX(i, positions.getX(i) + Math.sin(t + i) * 0.002);
      }
      positions.needsUpdate = true;
    }

    composer.render();
    labels.render(scene, camera);
  }

  // Only animate while visible on screen and in a visible tab.
  let raf = 0;
  let onScreen = true;
  let running = false;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    governor.tick(now);
    frame(now);
  };
  function play() {
    if (still || running || !onScreen || document.hidden) return;
    running = true;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }
  const visibility = () => (document.hidden ? stop() : play());
  document.addEventListener("visibilitychange", visibility);
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) play();
    else stop();
  });
  seen.observe(container);
  const sized = new ResizeObserver(() => resize());
  sized.observe(container);
  resize();
  if (still) frame(performance.now());
  else play();

  return {
    destroy() {
      stop();
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      container.removeEventListener("pointermove", onPointer);
      for (const g of geometries) g.dispose();
      for (const m of materials) {
        for (const value of Object.values(m)) if (value && typeof value === "object" && "isTexture" in value) (value as { dispose: () => void }).dispose();
        m.dispose();
      }
      environment.dispose();
      coins.dispose();
      rain.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}

export type ThroneScene = ReturnType<typeof createThroneScene>;
