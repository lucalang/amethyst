import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  CurvePath,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  LineCurve3,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { radialTexture } from "@/components/showcase/three-kit";
import { glowSprite } from "./core";
import { amethystMaterial, brilliantGeometry, facetGeometry } from "./gem";
import { AMETHYST, clamp01, easeBack, easeInOut, easeOut, GOLD, type Kit, lerp, paint, type PieceBuilder, random, ROSE, slab, smooth } from "./kit";
import { darkGlass, glowColor, metal, painted, TAU, textPlane } from "./shared";

const CYAN = 0x4fd6ec;
const MINT = 0x4dd6a0;

/** A square puzzle board facing the camera, with `n`×`n` painted cells; `cell` gives a cell's centre just above the face. */
function puzzleBoard(kit: Kit, n: number, size: number, paintCell: (ctx: CanvasRenderingContext2D, r: number, c: number, x: number, y: number, s: number) => void) {
  const { keep } = kit;
  const board = new Group();
  const pad = 0.18;
  const face = painted(kit, 1024, (ctx, s) => {
    ctx.fillStyle = "#140d24";
    ctx.fillRect(0, 0, s, s);
    const inset = (pad / (size + pad * 2)) * s;
    const cs = (s - inset * 2) / n;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        ctx.save();
        paintCell(ctx, r, c, inset + c * cs, inset + r * cs, cs);
        ctx.restore();
      }
  });
  const side = keep(new MeshStandardMaterial({ color: 0x140d24, roughness: 0.5, metalness: 0.3 }));
  board.add(new Mesh(keep(slab(size + pad * 2, size + pad * 2, 0.16, 0.22, 0.03)), [keep(new MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.55 })), side]));
  const pitch = size / n;
  const cell = (r: number, c: number, z = 0.12) => new Vector3((c - (n - 1) / 2) * pitch, ((n - 1) / 2 - r) * pitch, z);
  return { board, pitch, cell };
}

const cellBox = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string, radius = 0.14) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9, s * radius);
  ctx.fill();
};

/** Number tiles: one cached pair of materials per value. */
function numberTiles(kit: Kit, colors: (value: number) => [string, string]) {
  const cache = new Map<number, Material[]>();
  return (value: number) => {
    let found = cache.get(value);
    if (!found) {
      const [bg, fg] = colors(value);
      const map = kit.texture(
        paint(128, 128, (ctx) => {
          const fill = ctx.createLinearGradient(0, 0, 128, 128);
          fill.addColorStop(0, bg);
          fill.addColorStop(1, new Color(bg).multiplyScalar(0.7).getStyle());
          ctx.fillStyle = fill;
          ctx.fillRect(0, 0, 128, 128);
          const label = String(value);
          ctx.font = `800 ${label.length > 2 ? 46 : 60}px system-ui, sans-serif`;
          ctx.fillStyle = fg;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(label, 64, 68);
        }),
      );
      found = [
        kit.keep(new MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.3 })),
        kit.keep(new MeshStandardMaterial({ color: new Color(bg).multiplyScalar(0.5), roughness: 0.4 })),
      ];
      cache.set(value, found);
    }
    return found;
  };
}

/** A path of grid cells as a straight-segment curve. */
function cellPath(points: Vector3[]) {
  const path = new CurvePath<Vector3>();
  for (let i = 1; i < points.length; i++) path.add(new LineCurve3(points[i - 1], points[i]));
  return path;
}

/** Shows the first `progress` of a tube, whole tubular segments at a time. */
function revealTube(tube: Mesh<TubeGeometry>, progress: number) {
  const { tubularSegments, radialSegments } = tube.geometry.parameters;
  tube.geometry.setDrawRange(0, Math.round(clamp01(progress) * tubularSegments) * radialSegments * 6);
}

/* Gem Chase */

const MAZE = ["#########", "#...#...#", "#.#.#.#.#", "#.......#", "#.##.##.#", "#.......#", "#.#.#.#.#", "#...#...#", "#########"];
const CHASE: [number, number][] = [
  [7, 1], [6, 1], [5, 1], [4, 1], [3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 4], [3, 5], [2, 5], [1, 5], [1, 6], [1, 7], [2, 7], [3, 7], [4, 7],
  [5, 7], [5, 6], [5, 5], [5, 4], [4, 4],
];
const PRISM_AT = 15;

export const gameGemChase: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const board = new Group();
  group.add(board);
  const pitch = 0.42;
  const at = (r: number, c: number, z = 0.18) => new Vector3((c - 4) * pitch, (4 - r) * pitch, z);
  board.add(new Mesh(keep(slab(9 * pitch + 0.3, 9 * pitch + 0.3, 0.1, 0.2, 0.02)), darkGlass(kit, 0x0b0a1d)));
  const walls: Vector3[] = [];
  const open: [number, number][] = [];
  MAZE.forEach((row, r) => [...row].forEach((ch, c) => (ch === "#" ? walls.push(at(r, c, 0.16)) : open.push([r, c]))));
  const wallMesh = new InstancedMesh(
    keep(new BoxGeometry(pitch * 0.92, pitch * 0.92, 0.26)),
    keep(new MeshPhysicalMaterial({ color: 0x1b3d66, emissive: CYAN, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.2, clearcoat: 1, transparent: true, opacity: 0.9 })),
    walls.length,
  );
  keep(wallMesh);
  const dummy = new Object3D();
  walls.forEach((position, i) => {
    dummy.position.copy(position);
    dummy.updateMatrix();
    wallMesh.setMatrixAt(i, dummy.matrix);
  });
  board.add(wallMesh);
  const pathIndex = new Map(CHASE.map(([r, c], i) => [`${r},${c}`, i]));
  const dotGeometry = keep(new SphereGeometry(0.045, 10, 8));
  const dotMaterial = glowColor(kit, 0xfff1c4);
  const dots = open.map(([r, c]) => {
    const dot = new Mesh(dotGeometry, dotMaterial);
    dot.position.copy(at(r, c));
    board.add(dot);
    return { dot, eatenAt: pathIndex.get(`${r},${c}`) ?? Infinity };
  });
  const prism = new Mesh(keep(new OctahedronGeometry(0.13, 0)), keep(new MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xf0abfc, emissiveIntensity: 0.8, roughness: 0.05, iridescence: 1, flatShading: true })));
  prism.position.copy(at(...CHASE[PRISM_AT]));
  board.add(prism);
  const points = CHASE.map(([r, c]) => at(r, c, 0.24));
  const player = new Group();
  player.add(new Mesh(keep(new OctahedronGeometry(0.17, 0)), keep(new MeshPhysicalMaterial({ color: AMETHYST, emissive: 0x4a1fb0, emissiveIntensity: 0.7, roughness: 0.1, clearcoat: 1, flatShading: true }))));
  player.add(glowSprite(kit, "rgba(190,150,255,0.8)", 1.1));
  board.add(player);
  const ghostProfile = [[0.001, 0.2], [0.12, 0.17], [0.17, 0.05], [0.17, -0.16], [0.001, -0.16]].map(([x, y]) => new Vector2(x, y));
  const ghostGeometry = keep(new LatheGeometry(ghostProfile, 20));
  const shadeColors = [ROSE, CYAN, GOLD, MINT].map((c) => new Color(c));
  const scared = new Color(0x3d5bff);
  const ghosts = shadeColors.map((color, k) => {
    const material = keep(new MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 0.4, roughness: 0.2, transparent: true, opacity: 0.85 }));
    const ghost = new Mesh(ghostGeometry, material);
    ghost.rotation.x = Math.PI / 2;
    board.add(ghost);
    return { ghost, material, color, lag: 3 + k * 1.6 };
  });
  const along = (f: number, target: Vector3) => {
    const x = Math.min(points.length - 1, Math.max(0, f));
    const i = Math.min(points.length - 2, Math.floor(x));
    return target.lerpVectors(points[i], points[i + 1], x - i);
  };

  return {
    group,
    key: new Color(0xd6f6ff),
    rim: new Color(AMETHYST),
    place(layout) {
      board.rotation.set(layout === "tall" ? -0.25 : -0.35, layout === "tall" ? 0 : -0.3, 0.03);
      board.scale.setScalar(layout === "tall" ? 0.95 : 1.05);
    },
    update({ t, hold, clock, energy }) {
      const f = smooth(0.02, 0.95, hold) * (points.length - 1);
      along(f, player.position);
      player.rotation.y = clock * 3;
      player.rotation.z = Math.sin(clock * 10) * 0.2 * energy;
      dots.forEach(({ dot, eatenAt }, i) => {
        dot.visible = f < eatenAt - 0.3;
        dot.scale.setScalar(easeOut(smooth(-0.7 + (i % 9) * 0.03, -0.3 + (i % 9) * 0.03, t)) + 0.001);
      });
      const powered = f >= PRISM_AT;
      prism.visible = !powered;
      prism.rotation.y = clock * 2;
      prism.scale.setScalar(1 + Math.sin(clock * 4) * 0.15 * energy);
      ghosts.forEach(({ ghost, material, color, lag }, k) => {
        // Chase until the prism, then turn tail and flee back down the corridor.
        const g = powered ? PRISM_AT - lag - (f - PRISM_AT) * 1.4 : f - lag;
        along(g, ghost.position);
        ghost.position.z = 0.24 + Math.sin(clock * 3 + k) * 0.03 * energy;
        ghost.visible = g > -0.5;
        const flash = powered && f > points.length - 3 ? (Math.sin(clock * 12) > 0 ? 1 : 0) : 0;
        material.color.copy(powered ? (flash ? color : scared) : color);
        material.emissive.copy(material.color);
      });
    },
  };
};

/* Paper Trails */

export const gamePaperTrails: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const sheet = new Group();
  group.add(sheet);
  const paper = painted(kit, 1024, (ctx, s) => {
    ctx.fillStyle = "#f2ead9";
    ctx.fillRect(0, 0, s, s);
    const rand = random(8);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = `rgba(120,100,70,${rand() * 0.06})`;
      ctx.fillRect(rand() * s, rand() * s, 1 + rand() * 3, 1);
    }
    ctx.strokeStyle = "rgba(110,140,200,0.18)";
    ctx.lineWidth = 2;
    for (let y = 40; y < s; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y);
      ctx.stroke();
    }
  });
  sheet.add(new Mesh(keep(slab(4.4, 3.4, 0.04, 0.04)), [keep(new MeshStandardMaterial({ map: paper, roughness: 0.9 })), keep(new MeshStandardMaterial({ color: 0xd9cfba, roughness: 0.9 }))]));
  const cut = (w: number, h: number, color: number, x: number, y: number) => {
    const mesh = new Mesh(keep(slab(w, h, 0.05, 0.08)), keep(new MeshStandardMaterial({ color, roughness: 0.85 })));
    mesh.position.set(x, y, 0.06);
    sheet.add(mesh);
    return mesh;
  };
  cut(1.3, 1.3, 0x8a5cff, -1.25, 0.35);
  cut(1.2, 1, 0x4fb8d6, 1.35, 0.95);
  cut(1, 1.2, 0xf0a640, 1.4, -0.85);
  const claimGeometry = keep(slab(1.35, 1.25, 0.05, 0.04));
  claimGeometry.translate(0.675, -0.625, 0);
  const claim = new Mesh(claimGeometry, keep(new MeshStandardMaterial({ color: 0x8a5cff, roughness: 0.85, transparent: true, opacity: 0 })));
  claim.position.set(-0.6, 0.3, 0.065);
  sheet.add(claim);
  const route = cellPath([new Vector3(-0.6, 0.25, 0.1), new Vector3(0.7, 0.25, 0.1), new Vector3(0.7, -0.9, 0.1), new Vector3(-0.6, -0.9, 0.1), new Vector3(-0.6, -0.3, 0.1)]);
  const trail = new Mesh(keep(new TubeGeometry(route, 160, 0.035, 8, false)), keep(new MeshStandardMaterial({ color: 0xb48cff, emissive: 0x4a1fb0, emissiveIntensity: 0.6, transparent: true })));
  sheet.add(trail);
  const head = new Group();
  head.add(new Mesh(keep(new BoxGeometry(0.16, 0.16, 0.16)), keep(new MeshStandardMaterial({ color: 0x6b3fe0, emissive: 0x2b0d66, roughness: 0.4 }))));
  head.add(glowSprite(kit, "rgba(165,124,255,0.6)", 0.9));
  sheet.add(head);
  const rival = new Mesh(keep(new BoxGeometry(0.14, 0.14, 0.14)), keep(new MeshStandardMaterial({ color: 0x2f8fb0, roughness: 0.4 })));
  sheet.add(rival);
  const rivalLoop = new CatmullRomCurve3([new Vector3(0.6, 1.55, 0.12), new Vector3(2.1, 1.5, 0.12), new Vector3(2.1, 0.35, 0.12), new Vector3(0.6, 0.4, 0.12)], true);

  return {
    group,
    key: new Color(0xfff5e0),
    rim: new Color(AMETHYST),
    place(layout) {
      sheet.rotation.set(layout === "tall" ? -0.3 : -0.42, layout === "tall" ? 0 : -0.3, 0.05);
      sheet.scale.setScalar(layout === "tall" ? 0.8 : 0.95);
    },
    update({ hold, clock, energy }) {
      const draw = smooth(0.05, 0.6, hold);
      revealTube(trail, draw);
      route.getPointAt(Math.max(0.001, draw), head.position);
      head.position.z = 0.16;
      head.rotation.z = clock * 2;
      // Back home: the fenced-in paper becomes yours and the trail is spent.
      const fillIn = easeOut(smooth(0.6, 0.75, hold));
      claim.material.opacity = fillIn;
      claim.scale.set(1, 1, Math.max(0.001, fillIn));
      trail.material.opacity = 1 - fillIn;
      trail.visible = fillIn < 0.99;
      rivalLoop.getPointAt((clock * 0.05 * energy + hold * 0.3) % 1, rival.position);
    },
  };
};

/* Zip */

export const gameZip: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const n = 6;
  const { board, cell } = puzzleBoard(kit, n, 3.3, (ctx, _r, _c, x, y, s) => cellBox(ctx, x, y, s, "#221838"));
  group.add(board);
  // A spiral visits every cell once.
  const order: [number, number][] = [];
  let top = 0;
  let left = 0;
  let bottom = n - 1;
  let right = n - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) order.push([top, c]);
    for (let r = top + 1; r <= bottom; r++) order.push([r, right]);
    if (top < bottom) for (let c = right - 1; c >= left; c--) order.push([bottom, c]);
    if (left < right) for (let r = bottom - 1; r > top; r--) order.push([r, left]);
    top++;
    left++;
    bottom--;
    right--;
  }
  const route = cellPath(order.map(([r, c]) => cell(r, c, 0.16)));
  const tube = new Mesh(keep(new TubeGeometry(route, order.length * 6, 0.13, 10, false)), keep(new MeshStandardMaterial({ color: 0xff8a5c, emissive: 0xff5a2a, emissiveIntensity: 0.55, roughness: 0.3 })));
  board.add(tube);
  const stops = [0, 7, 14, 21, 28, order.length - 1];
  const numbers = stops.map((index, k) => {
    const disk = new Group();
    disk.add(new Mesh(keep(new CircleGeometry(0.19, 32)), glowColor(kit, 0x1a1033)));
    const ring = new Mesh(keep(new TorusGeometry(0.19, 0.03, 8, 32)), glowColor(kit, 0xffd2b8));
    const label = textPlane(kit, String(k + 1), { height: 0.26, weight: 800 });
    label.position.z = 0.01;
    disk.add(ring, label);
    disk.position.copy(cell(...order[index], 0.3));
    board.add(disk);
    return { disk, index };
  });
  const head = glowSprite(kit, "rgba(255,170,120,0.95)", 1.1);
  board.add(head);

  return {
    group,
    key: new Color(0xffe8d8),
    rim: new Color(AMETHYST),
    place(layout) {
      board.rotation.set(layout === "tall" ? -0.2 : -0.28, layout === "tall" ? 0 : -0.3, 0.04);
      board.scale.setScalar(layout === "tall" ? 0.95 : 1);
    },
    update({ t, hold, clock, energy }) {
      const draw = smooth(0.04, 0.85, hold);
      revealTube(tube, draw);
      route.getPointAt(Math.max(0.001, draw), head.position);
      head.position.z = 0.3;
      head.material.opacity = draw > 0 && draw < 1 ? 1 : 0;
      const reached = draw * (order.length - 1);
      numbers.forEach(({ disk, index }, k) => {
        const enter = easeOut(smooth(-0.7 + k * 0.05, -0.25 + k * 0.05, t));
        const pop = Math.sin(smooth(index - 0.5, index + 1.5, reached) * Math.PI);
        disk.scale.setScalar(Math.max(0.001, enter * (1 + pop * 0.35)));
      });
      const done = smooth(0.85, 0.95, hold);
      tube.material.emissiveIntensity = 0.55 + done * (0.5 + Math.sin(clock * 3) * 0.15 * energy);
    },
  };
};

/* Patches */

const PATCHES: [number, number, number, number][] = [
  [0, 0, 2, 2], [0, 2, 1, 3], [1, 2, 2, 1], [1, 3, 2, 2], [2, 0, 3, 1], [2, 1, 1, 1], [3, 1, 2, 2], [3, 3, 1, 2], [4, 3, 1, 2],
];
const FABRICS = ["#e2508c", "#4fb8d6", "#f0a640", "#8a5cff", "#4dd6a0", "#ff8a5c", "#bd9bff", "#f472a8", "#5aa0ff"];

export const gamePatches: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const n = 5;
  const { board, cell, pitch } = puzzleBoard(kit, n, 3.3, (ctx, _r, _c, x, y, s) => {
    ctx.strokeStyle = "rgba(203,184,255,0.25)";
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(x + 4, y + 4, s - 8, s - 8);
  });
  group.add(board);
  const patches = PATCHES.map(([r, c, h, w], i) => {
    const area = h * w;
    const map = kit.texture(
      paint(128 * w, 128 * h, (ctx) => {
        const W = 128 * w;
        const H = 128 * h;
        ctx.fillStyle = FABRICS[i];
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 2;
        for (let d = -H; d < W; d += 14) {
          ctx.beginPath();
          ctx.moveTo(d, 0);
          ctx.lineTo(d + H, H);
          ctx.stroke();
        }
        ctx.setLineDash([10, 7]);
        ctx.strokeStyle = "rgba(255,248,230,0.9)";
        ctx.lineWidth = 4;
        ctx.strokeRect(10, 10, W - 20, H - 20);
        ctx.setLineDash([]);
        ctx.font = "800 64px system-ui, sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(area), W / 2, H / 2 + 4);
      }),
    );
    const mesh = new Mesh(
      keep(slab(w * pitch - 0.06, h * pitch - 0.06, 0.08, 0.08, 0.015)),
      [keep(new MeshStandardMaterial({ map, roughness: 0.85 })), keep(new MeshStandardMaterial({ color: new Color(FABRICS[i]).multiplyScalar(0.6), roughness: 0.9 }))],
    );
    const home = cell(r, c).add(new Vector3(((w - 1) * pitch) / 2, (-(h - 1) * pitch) / 2, 0.02));
    board.add(mesh);
    const clue = textPlane(kit, String(area), { height: 0.3, color: "#cbb8ff", weight: 800 });
    clue.position.copy(home).setZ(0.1);
    board.add(clue);
    return { mesh, home, clue, spin: (i % 2 ? 1 : -1) * 0.6 };
  });

  return {
    group,
    key: new Color(0xfff0e0),
    rim: new Color(ROSE),
    place(layout) {
      board.rotation.set(layout === "tall" ? -0.2 : -0.28, layout === "tall" ? 0 : -0.3, -0.03);
      board.scale.setScalar(layout === "tall" ? 0.95 : 1);
    },
    update({ hold, clock, energy }) {
      patches.forEach(({ mesh, home, clue, spin }, i) => {
        const k = easeOut(smooth(0.04 + i * 0.085, 0.16 + i * 0.085, hold));
        mesh.visible = k > 0.001;
        mesh.position.set(home.x, home.y + (1 - k) * 0.8, home.z + (1 - k) * 2.2);
        mesh.rotation.set((1 - k) * 0.8, 0, (1 - k) * spin);
        clue.visible = k < 0.9;
        clue.material.opacity = 0.6 + Math.sin(clock * 2 + i) * 0.2 * energy;
      });
    },
  };
};

/* Tango */

const TANGO_ROWS = ["SSMSMM", "MMSMSS", "MMSMSS", "SSMSMM", "SSMSMM", "MMSMSS"];
const TANGO_GIVEN = new Set([0, 4, 9, 14, 19, 23, 26, 31, 35]);

export const gameTango: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const n = 6;
  const { board, cell, pitch } = puzzleBoard(kit, n, 3.3, (ctx, _r, _c, x, y, s) => cellBox(ctx, x, y, s, "#f3ecdf", 0.08));
  group.add(board);
  const sunMap = painted(kit, 256, (ctx, s) => {
    const c = s / 2;
    ctx.fillStyle = "#ffb547";
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((i / 12) * TAU);
      ctx.beginPath();
      ctx.moveTo(-14, -70);
      ctx.lineTo(0, -118);
      ctx.lineTo(14, -70);
      ctx.fill();
      ctx.restore();
    }
    const fill = ctx.createRadialGradient(c - 20, c - 20, 6, c, c, 70);
    fill.addColorStop(0, "#fff1b8");
    fill.addColorStop(1, "#ff9a3c");
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(c, c, 66, 0, TAU);
    ctx.fill();
  });
  const moonMap = painted(kit, 256, (ctx, s) => {
    const c = s / 2;
    const fill = ctx.createRadialGradient(c - 30, c - 30, 6, c, c, 100);
    fill.addColorStop(0, "#e6f0ff");
    fill.addColorStop(1, "#5a7ad6");
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(c, c, 96, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(c + 48, c - 30, 84, 0, TAU);
    ctx.fill();
  });
  const face = keep(new PlaneGeometry(pitch * 0.82, pitch * 0.82));
  const materials = {
    S: keep(new MeshBasicMaterial({ map: sunMap, transparent: true, side: DoubleSide })),
    M: keep(new MeshBasicMaterial({ map: moonMap, transparent: true, side: DoubleSide })),
  };
  const tokens: { mesh: Mesh; order: number; given: boolean }[] = [];
  let next = 0;
  TANGO_ROWS.forEach((row, r) =>
    [...row].forEach((kind, c) => {
      const i = r * n + c;
      const mesh = new Mesh(face, materials[kind as "S" | "M"]);
      // Just above the board's face (z 0.11 with its bevel), not inside it.
      mesh.position.copy(cell(r, c, 0.13));
      board.add(mesh);
      const given = TANGO_GIVEN.has(i);
      tokens.push({ mesh, given, order: given ? -1 : next++ });
    }),
  );
  const fills = next;
  const signs: [number, number, number, number, string][] = [
    [1, 0, 1, 1, "="],
    [2, 4, 3, 4, "×"],
    [4, 1, 4, 2, "="],
    [0, 3, 0, 4, "×"],
  ];
  for (const [r1, c1, r2, c2, sign] of signs) {
    const mark = textPlane(kit, sign, { height: 0.2, color: "#6b5a8f", weight: 800 });
    mark.position.copy(cell(r1, c1, 0.125)).lerp(cell(r2, c2, 0.125), 0.5);
    board.add(mark);
  }

  return {
    group,
    key: new Color(0xfff3dc),
    rim: new Color(0x5a7ad6),
    place(layout) {
      board.rotation.set(layout === "tall" ? -0.2 : -0.28, layout === "tall" ? 0 : -0.3, 0.03);
      board.scale.setScalar(layout === "tall" ? 0.95 : 1);
    },
    update({ t, hold, clock, energy }) {
      tokens.forEach(({ mesh, order, given }, i) => {
        if (given) {
          mesh.scale.setScalar(Math.max(0.001, easeOut(smooth(-0.7 + (i % 6) * 0.04, -0.3 + (i % 6) * 0.04, t))));
          mesh.rotation.y = 0;
          return;
        }
        const at = 0.04 + (order / fills) * 0.8;
        const k = smooth(at, at + 0.06, hold);
        mesh.visible = k > 0.001;
        mesh.rotation.y = (1 - easeBack(k)) * (Math.PI / 2);
        mesh.scale.setScalar(Math.max(0.001, k));
      });
      const done = smooth(0.88, 0.95, hold);
      board.position.z = done * Math.sin(clock * 1.5) * 0.06 * energy;
    },
  };
};

/* Queens */

const QUEENS = [1, 3, 5, 0, 2, 4];
const REALMS = ["#c9b6ff", "#ffc2d6", "#b8ecff", "#ffe2a6", "#c6f2d6", "#ffd0b8"];

export const gameQueens: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const n = 6;
  // Each cell belongs to its nearest crown's realm.
  const realm = (r: number, c: number) => {
    let best = 0;
    let bestD = Infinity;
    QUEENS.forEach((qc, qr) => {
      const d = Math.abs(qr - r) * 1.1 + Math.abs(qc - c);
      if (d < bestD) {
        bestD = d;
        best = qr;
      }
    });
    return best;
  };
  const { board, cell } = puzzleBoard(kit, n, 3.3, (ctx, r, c, x, y, s) => {
    ctx.fillStyle = REALMS[realm(r, c)];
    ctx.fillRect(x, y, s + 1, s + 1);
    ctx.strokeStyle = "rgba(20,13,36,0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, s, s);
  });
  group.add(board);
  const gold = metal(kit, GOLD, 0.18, 0x5a3800);
  const crownGroup = () => {
    const crown = new Group();
    const band = new Mesh(keep(new CylinderGeometry(0.17, 0.15, 0.12, 24, 1, true)), gold);
    crown.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const spike = new Mesh(spikeGeometry, gold);
      spike.position.set(Math.cos(a) * 0.15, 0.12, Math.sin(a) * 0.15);
      const jewel = new Mesh(jewelGeometry, jewelMaterial);
      jewel.position.set(Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15);
      crown.add(spike, jewel);
    }
    crown.rotation.x = Math.PI / 2 - 0.35;
    return crown;
  };
  const spikeGeometry = keep(new ConeGeometry(0.04, 0.14, 8));
  const jewelGeometry = keep(new SphereGeometry(0.025, 8, 6));
  const jewelMaterial = glowColor(kit, ROSE);
  const crowns = QUEENS.map((c, r) => {
    const crown = crownGroup();
    const home = cell(r, c, 0.2);
    crown.position.copy(home);
    board.add(crown);
    return { crown, home };
  });
  const xMarks = [[0, 0], [1, 1], [2, 2], [3, 4], [5, 5], [4, 0], [1, 5]].map(([r, c]) => {
    const mark = textPlane(kit, "×", { height: 0.24, color: "#4a3a66", weight: 700 });
    mark.position.copy(cell(r, c, 0.125));
    board.add(mark);
    return mark;
  });
  const shine = glowSprite(kit, "rgba(255,210,120,0.8)", 1.2);
  board.add(shine);

  return {
    group,
    key: new Color(0xfff0d8),
    rim: new Color(AMETHYST),
    place(layout) {
      board.rotation.set(layout === "tall" ? -0.22 : -0.3, layout === "tall" ? 0 : -0.3, -0.03);
      board.scale.setScalar(layout === "tall" ? 0.95 : 1);
    },
    update({ hold, clock, energy }) {
      xMarks.forEach((mark, i) => {
        mark.material.opacity = smooth(0.02 + i * 0.03, 0.06 + i * 0.03, hold) * (1 - smooth(0.85, 0.95, hold));
      });
      let last = -1;
      crowns.forEach(({ crown, home }, i) => {
        const at = 0.12 + i * 0.12;
        const k = smooth(at, at + 0.1, hold);
        if (k > 0) last = i;
        crown.visible = k > 0.001;
        const drop = 1 - easeBack(k);
        crown.position.set(home.x, home.y, home.z + drop * 1.6);
        crown.rotation.y = (1 - k) * 3 + Math.sin(clock + i) * 0.1 * energy;
      });
      if (last >= 0) shine.position.copy(crowns[last].home).setZ(0.3);
      shine.material.opacity = last >= 0 ? 0.5 + smooth(0.85, 0.95, hold) * 0.5 : 0;
    },
  };
};

/* Sumbreak */

export const gameSumbreak: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const board = new Group();
  group.add(board);
  board.add(new Mesh(keep(slab(4.4, 1.5, 0.14, 0.3, 0.03)), darkGlass(kit, 0x0d1a24)));
  const palette: Record<number, [string, string]> = {
    2: ["#4dd6c0", "#06302a"],
    4: ["#4fb8ec", "#04213a"],
    8: ["#6b8cff", "#ffffff"],
    16: ["#a57cff", "#ffffff"],
    32: ["#f472a8", "#ffffff"],
  };
  const materials = numberTiles(kit, (value) => palette[value]);
  const geometry = keep(slab(0.72, 0.72, 0.2, 0.14, 0.03));
  const values = [2, 2, 4, 8, 16];
  const spacing = 0.82;
  const tiles = values.map((value, i) => {
    const mesh = new Mesh(geometry, materials(value));
    const home = new Vector3((i - 2) * spacing, 0, 0.2);
    mesh.position.copy(home);
    board.add(mesh);
    return { mesh, home, value };
  });
  const glow = glowSprite(kit, "rgba(244,114,168,0.85)", 2.6);
  board.add(glow);
  const burst = glowSprite(kit, "rgba(120,220,255,0.9)", 1.6);
  board.add(burst);
  const steps = [0.08, 0.28, 0.48, 0.68];

  return {
    group,
    key: new Color(0xd6fff6),
    rim: new Color(ROSE),
    place(layout) {
      board.rotation.set(-0.25, layout === "tall" ? 0 : -0.3, 0);
      board.scale.setScalar(layout === "tall" ? 0.78 : 1);
    },
    update({ t, hold, clock, energy }) {
      let burstK = 0;
      tiles.forEach(({ mesh, home, value }, i) => {
        const enter = easeOut(smooth(-0.7 + i * 0.06, -0.25 + i * 0.06, t));
        mesh.position.copy(home);
        mesh.position.z += (1 - enter) * 2;
        mesh.scale.setScalar(Math.max(0.001, enter));
        // Tile i slides into tile i+1 at its step; tile i+1 then holds the sum.
        if (i < steps.length) {
          const slide = easeInOut(smooth(steps[i], steps[i] + 0.12, hold));
          mesh.position.x = lerp(home.x, tiles[i + 1].home.x, slide);
          mesh.position.z += Math.sin(slide * Math.PI) * 0.3;
          mesh.visible = slide < 1;
        }
        const mergedAt = i > 0 ? steps[i - 1] + 0.12 : -1;
        const merged = i > 0 && hold >= mergedAt;
        mesh.material = materials(merged ? value * 2 : value);
        if (merged) {
          const pop = smooth(mergedAt, mergedAt + 0.08, hold);
          mesh.scale.setScalar(enter * (1 + Math.sin(pop * Math.PI) * 0.3));
          if (pop < 1) burstK = pop;
          burst.position.copy(home).setZ(0.4);
        }
      });
      burst.material.opacity = Math.sin(burstK * Math.PI);
      burst.scale.setScalar(0.8 + burstK * 1.6);
      const last = tiles[tiles.length - 1];
      const done = smooth(0.8, 0.88, hold);
      glow.position.copy(last.home).setZ(0.3);
      glow.material.opacity = done * (0.85 + Math.sin(clock * 2.4) * 0.15 * energy);
      last.mesh.position.z += done * (0.2 + Math.sin(clock * 2) * 0.04 * energy);
    },
  };
};

/* Guess The ... */

export const gameGuessThe: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const panel = new Group();
  group.add(panel);
  const W = 3.6;
  const H = 2.3;
  const grid = kit.texture(
    paint(900, 576, (ctx) => {
      ctx.fillStyle = "#120c22";
      ctx.fillRect(0, 0, 900, 576);
      ctx.strokeStyle = "rgba(203,184,255,0.12)";
      ctx.lineWidth = 2;
      for (let x = 0; x <= 900; x += 75) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 576);
        ctx.stroke();
      }
      for (let y = 0; y <= 576; y += 72) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(900, y);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(165,124,255,0.08)";
      ctx.fillRect(495, 0, 405, 576);
    }),
  );
  panel.add(new Mesh(keep(slab(W, H, 0.08, 0.2, 0.02)), [keep(new MeshStandardMaterial({ map: grid, emissiveMap: grid, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.4 })), darkGlass(kit)]));
  const rand = random(44);
  const series = (from: number, count: number, start: number, drift: number) => {
    const out: Vector3[] = [];
    let y = start;
    for (let i = 0; i <= count; i++) {
      out.push(new Vector3(-W / 2 + 0.2 + ((from + i) / 24) * (W - 0.4), y, 0.08));
      y += drift + (rand() - 0.5) * 0.32;
      y = Math.max(-H / 2 + 0.25, Math.min(H / 2 - 0.25, y));
    }
    return out;
  };
  const known = series(0, 13, -0.5, 0.04);
  const end = known[known.length - 1].y;
  const real = series(13, 11, end, 0.07);
  const guess = series(13, 11, end, 0.055);
  const line = (points: Vector3[], color: number, radius: number) =>
    new Mesh(keep(new TubeGeometry(new CatmullRomCurve3(points), points.length * 8, radius, 8, false)), keep(new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.3 })));
  const knownLine = line(known, 0xf3eeff, 0.03);
  const guessLine = line(guess, AMETHYST, 0.035);
  const realLine = line(real, ROSE, 0.035);
  panel.add(knownLine, guessLine, realLine);
  const pen = glowSprite(kit, "rgba(190,150,255,0.95)", 0.7);
  panel.add(pen);
  const score = textPlane(kit, "94 pts", { height: 0.34, weight: 800, color: "#fff1dc", glow: "rgba(255,195,90,0.95)" });
  score.position.set(1.05, H / 2 - 0.35, 0.15);
  panel.add(score);

  const props = new Group();
  group.add(props);
  const flagMap = kit.texture(
    paint(300, 200, (ctx) => {
      ["#2b5fd9", "#f3eeff", "#e2508c"].forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(i * 100, 0, 100, 200);
      });
      ctx.fillStyle = "#ffc35a";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 14 : 34;
        const a = -Math.PI / 2 + (i / 10) * TAU;
        ctx.lineTo(150 + Math.cos(a) * r, 100 + Math.sin(a) * r);
      }
      ctx.fill();
    }),
  );
  const flag = new Mesh(keep(slab(0.9, 0.6, 0.03, 0.05)), [keep(new MeshStandardMaterial({ map: flagMap, roughness: 0.6 })), keep(new MeshStandardMaterial({ color: 0xdddddd }))]);
  const tag = new Group();
  tag.add(new Mesh(keep(slab(0.8, 0.44, 0.04, 0.08)), metal(kit, GOLD, 0.25, 0x3a2200)));
  const price = textPlane(kit, "$ ?", { height: 0.28, weight: 800, color: "#3d1f00" });
  price.position.z = 0.03;
  tag.add(price);
  const big = new Mesh(keep(new SphereGeometry(0.34, 32, 20)), keep(new MeshStandardMaterial({ color: CYAN, emissive: 0x0b3b55, roughness: 0.25, metalness: 0.2 })));
  const small = new Mesh(keep(new SphereGeometry(0.14, 24, 16)), keep(new MeshStandardMaterial({ color: MINT, emissive: 0x0b3b25, roughness: 0.25, metalness: 0.2 })));
  const sizes = new Group();
  small.position.x = 0.55;
  sizes.add(big, small);
  props.add(flag, tag, sizes);
  const orbit = [flag, tag, sizes];

  return {
    group,
    key: new Color(0xf0e6ff),
    rim: new Color(ROSE),
    place(layout) {
      const tall = layout === "tall";
      panel.rotation.set(-0.06, tall ? 0 : -0.25, 0);
      panel.scale.setScalar(tall ? 0.85 : 1);
      props.scale.setScalar(tall ? 0.8 : 1);
    },
    update({ t, hold, clock, energy, layout }) {
      revealTube(knownLine, easeOut(smooth(-0.6, -0.05, t)));
      const draw = smooth(0.08, 0.45, hold);
      revealTube(guessLine, draw);
      new CatmullRomCurve3(guess).getPointAt(Math.max(0.001, draw), pen.position);
      pen.position.z = 0.15;
      pen.material.opacity = draw > 0 && draw < 1 ? 1 : 0;
      revealTube(realLine, easeInOut(smooth(0.5, 0.75, hold)));
      score.scale.setScalar(Math.max(0.001, easeBack(smooth(0.78, 0.9, hold))));
      const tall = layout === "tall";
      orbit.forEach((item, i) => {
        const a = (i / orbit.length) * TAU + clock * 0.15 * energy + hold * 0.8;
        item.position.set(Math.cos(a) * (tall ? 1.9 : 2.6), (tall ? -1.9 : 0) + Math.sin(a) * (tall ? 0.5 : 1.6), 0.9 + Math.sin(a * 2) * 0.3);
        item.rotation.set(0.1, Math.sin(clock * 0.5 + i) * 0.4, Math.sin(clock * 0.4 + i) * 0.1);
        item.scale.setScalar(Math.max(0.001, easeOut(smooth(-0.5 + i * 0.1, -0.1 + i * 0.1, t))));
      });
    },
  };
};

/* Who Am I? */

const GEMFOLK = ["#a57cff", "#f472a8", "#4fd6ec", "#ffc35a", "#4dd6a0", "#ff8a5c", "#bd9bff", "#e2508c", "#5aa0ff", "#ffd6f0", "#8ad65a", "#f0a640"];
const SECRET = 6;

function paintGemfolk(ctx: CanvasRenderingContext2D, w: number, h: number, i: number) {
  const rand = random(i * 31 + 5);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#241838");
  bg.addColorStop(1, "#120c22");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const color = GEMFOLK[i % GEMFOLK.length];
  ctx.fillStyle = new Color(color).multiplyScalar(0.55).getStyle();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.98, w * 0.42, h * 0.3, 0, 0, TAU);
  ctx.fill();
  const cx = w / 2;
  const cy = h * 0.42;
  const r = w * (0.26 + rand() * 0.06);
  const sides = 5 + Math.floor(rand() * 3);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let k = 0; k < sides; k++) {
    const a = -Math.PI / 2 + (k / sides) * TAU;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.15);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.15);
  ctx.lineTo(cx - r * 0.6, cy - r * 0.2);
  ctx.lineTo(cx, cy);
  ctx.fill();
  ctx.fillStyle = "#1a1033";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.35, cy + r * 0.1, r * 0.1, 0, TAU);
    ctx.fill();
  }
  if (rand() > 0.5) {
    ctx.fillStyle = "#ffc35a";
    ctx.fillRect(cx - r * 0.5, cy - r * 1.35, r, r * 0.18);
  }
}

export const gameWhoAmI: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const table = new Group();
  group.add(table);
  table.add(new Mesh(keep(slab(3.7, 2.9, 0.1, 0.2, 0.02)), keep(new MeshStandardMaterial({ color: 0x2a1840, roughness: 0.6, metalness: 0.2 }))));
  const cardW = 0.66;
  const cardH = 0.88;
  const cardGeometry = keep(slab(cardW, cardH, 0.04, 0.06));
  cardGeometry.translate(0, cardH / 2, 0);
  const back = keep(new MeshStandardMaterial({ color: 0x3b2a5c, roughness: 0.4, metalness: 0.3 }));
  const faces = GEMFOLK.map((_, i) => kit.texture(paint(132, 176, (ctx) => paintGemfolk(ctx, 132, 176, i))));
  const cards = GEMFOLK.map((_, i) => {
    const pivot = new Group();
    const c = i % 4;
    const r = Math.floor(i / 4);
    pivot.position.set((c - 1.5) * 0.82, 0.38 - r * 0.98, 0.07);
    pivot.add(new Mesh(cardGeometry, [keep(new MeshStandardMaterial({ map: faces[i], emissiveMap: faces[i], emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.4 })), back]));
    table.add(pivot);
    return pivot;
  });
  const order = [0, 11, 3, 8, 1, 10, 4, 9, 2, 7, 5];
  const secret = new Group();
  const front = new Mesh(keep(slab(cardW * 1.3, cardH * 1.3, 0.04, 0.08)), [keep(new MeshStandardMaterial({ map: faces[SECRET], emissiveMap: faces[SECRET], emissive: 0xffffff, emissiveIntensity: 0.35 })), back]);
  front.rotation.y = Math.PI;
  const mystery = kit.texture(
    paint(132, 176, (ctx) => {
      const fill = ctx.createLinearGradient(0, 0, 132, 176);
      fill.addColorStop(0, "#8a5cff");
      fill.addColorStop(1, "#e2508c");
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, 132, 176);
      ctx.font = "800 110px system-ui, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", 66, 94);
    }),
  );
  const cover = new Mesh(keep(slab(cardW * 1.3, cardH * 1.3, 0.04, 0.08)), [keep(new MeshStandardMaterial({ map: mystery, emissiveMap: mystery, emissive: 0xffffff, emissiveIntensity: 0.35 })), back]);
  cover.position.z = 0.03;
  secret.add(front, cover, glowSprite(kit, "rgba(244,114,168,0.6)", 2.4));
  group.add(secret);

  return {
    group,
    key: new Color(0xfff0e8),
    rim: new Color(AMETHYST),
    place(layout) {
      const tall = layout === "tall";
      table.rotation.set(-0.5, tall ? 0 : -0.3, 0);
      table.scale.setScalar(tall ? 0.85 : 1);
      table.position.set(0, tall ? -0.6 : -0.3, 0);
      secret.position.set(tall ? 1.3 : 2.2, tall ? 1.4 : 1.3, 1);
    },
    update({ t, hold, clock, energy }) {
      cards.forEach((pivot, i) => {
        const at = order.indexOf(i);
        const stand = easeOut(smooth(-0.7 + i * 0.03, -0.25 + i * 0.03, t));
        const fall = at < 0 ? 0 : easeInOut(smooth(0.05 + at * 0.06, 0.12 + at * 0.06, hold));
        pivot.rotation.x = Math.PI / 2 - stand * (Math.PI / 2) + fall * (Math.PI / 2 - 0.08) - 0.2 * (1 - fall) * stand;
      });
      // Your own card: everyone else knows it; you find out last.
      const reveal = easeInOut(smooth(0.78, 0.92, hold));
      secret.rotation.y = reveal * Math.PI + Math.sin(clock * 0.8) * 0.12 * energy;
      secret.rotation.z = Math.sin(clock * 0.6) * 0.04 * energy;
    },
  };
};

/* The Descent */

export const gameDescent: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const world = new Group();
  group.add(world);
  // The sanctum you sink away from: pale stone, gold trim, a lit stone at its heart.
  const stone = keep(new MeshPhysicalMaterial({ color: 0x8a86a0, roughness: 0.55, metalness: 0.1, clearcoat: 0.3, clearcoatRoughness: 0.4 }));
  const trim = keep(new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.28 }));
  const sanctum = new Group();
  const platform = new Mesh(keep(new CylinderGeometry(1.1, 1.0, 0.16, 64)), stone);
  const underside = new Mesh(keep(facetGeometry(new ConeGeometry(1.0, 0.9, 10, 2), 23)), amethystMaterial(kit, { tint: 0x4a4068, glow: 0.04 }));
  underside.rotation.x = Math.PI;
  underside.position.y = -0.53;
  const inlay = new Mesh(keep(new TorusGeometry(0.98, 0.012, 8, 96)), trim);
  inlay.rotation.x = Math.PI / 2;
  inlay.position.y = 0.085;
  sanctum.add(platform, underside, inlay);
  const pillar = keep(new CylinderGeometry(0.055, 0.065, 1, 20));
  const capital = keep(new CylinderGeometry(0.1, 0.07, 0.06, 20));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const column = new Mesh(pillar, stone);
    column.position.set(Math.cos(a) * 0.85, 0.58, Math.sin(a) * 0.85);
    const head = new Mesh(capital, trim);
    head.position.set(Math.cos(a) * 0.85, 1.1, Math.sin(a) * 0.85);
    sanctum.add(column, head);
  }
  const crownRing = new Mesh(keep(new TorusGeometry(0.88, 0.035, 12, 96)), trim);
  crownRing.rotation.x = Math.PI / 2;
  crownRing.position.y = 1.16;
  sanctum.add(crownRing);
  const heart = new Mesh(keep(brilliantGeometry()), amethystMaterial(kit, { tint: 0xc9a8ff, glow: 0.45 }));
  heart.scale.setScalar(0.22);
  heart.position.y = 0.55;
  const heartGlow = glowSprite(kit, "rgba(200,170,255,0.7)", 1.8);
  heartGlow.position.y = 0.55;
  sanctum.add(heart, heartGlow);
  world.add(sanctum);
  // Deep, dusky fog: thin violet layers rather than a white wall.
  const fogTexture = keep(radialTexture([[0, "rgba(120,110,175,0.34)"], [0.5, "rgba(85,75,140,0.14)"], [1, "rgba(60,50,110,0)"]]));
  fogTexture.colorSpace = SRGBColorSpace;
  const rand = random(64);
  const banks = Array.from({ length: 16 }, () => {
    const sprite = new Sprite(keep(new SpriteMaterial({ map: fogTexture, transparent: true, depthWrite: false, opacity: 0.8 })));
    const size = 2.5 + rand() * 3;
    sprite.scale.set(size * 1.8, size * 0.6, 1);
    const bank = { sprite, x: (rand() * 2 - 1) * 3, y: -0.6 - rand() * 6, z: (rand() * 2 - 1) * 1.5 - 0.5 };
    world.add(sprite);
    return bank;
  });
  const lantern = new Group();
  const lanternStone = new Mesh(keep(brilliantGeometry()), amethystMaterial(kit, { tint: 0x9fd6ff, glow: 0.55 }));
  lanternStone.scale.set(0.17, 0.22, 0.17);
  lantern.add(lanternStone, glowSprite(kit, "rgba(150,200,255,0.75)", 2));
  world.add(lantern);
  const depths = [10, 20, 30, 40, 50, 60].map((m) => {
    const label = textPlane(kit, `−${m} m`, { height: 0.22, color: "#d9e6ff", weight: 600 });
    world.add(label);
    return label;
  });
  const motes = Array.from({ length: 10 }, () => {
    const mote = new Mesh(keep(new SphereGeometry(0.025, 8, 6)), glowColor(kit, 0xcfe8ff));
    world.add(mote);
    return { mote, phase: rand() };
  });

  return {
    group,
    key: new Color(0xdfe6f0),
    rim: new Color(0x8fa0c8),
    place(layout) {
      world.scale.setScalar(layout === "tall" ? 0.85 : 1);
      world.rotation.y = layout === "tall" ? 0 : -0.2;
    },
    update({ t, hold, clock, energy }) {
      // Every point sinks you deeper: the fog scrolls up past the lantern.
      const depth = easeInOut(smooth(0.05, 0.95, hold)) * 6;
      sanctum.position.y = 1.2 + depth;
      sanctum.rotation.y = clock * 0.08;
      lantern.position.set(Math.sin(clock * 0.7) * 0.15 * energy, -0.2 + Math.sin(clock * 1.3) * 0.08 * energy - smooth(0, 0.05, hold) * 0.6, 0.6);
      lantern.rotation.y = clock * 0.9;
      banks.forEach(({ sprite, x, y, z }, i) => {
        const yy = ((y + depth + 7) % 7) - 4.5;
        sprite.position.set(x + Math.sin(clock * 0.1 + i) * 0.3 * energy, yy, z);
        sprite.material.opacity = 0.6 * smooth(-0.8, -0.2, t);
      });
      depths.forEach((label, i) => {
        label.position.set(1.4, -1.2 - i * 1 + depth, 0.6);
        label.material.opacity = smooth(-2.6, -1.4, label.position.y) * (1 - smooth(0.8, 1.6, label.position.y));
      });
      motes.forEach(({ mote, phase }, i) => {
        const k = (phase + clock * 0.15 + hold) % 1;
        mote.position.set(lantern.position.x + Math.sin(i * 2.1) * 0.25, lantern.position.y + k * 1.4, 0.6 + Math.cos(i * 1.7) * 0.2);
        mote.scale.setScalar(1 - k);
      });
    },
  };
};

/* The Ascent */

export const gameAscent: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const world = new Group();
  group.add(world);
  // A floating island: velvet turf over a faceted rock that tapers away beneath.
  const island = new Group();
  const turf = new Mesh(
    keep(new CylinderGeometry(1.5, 1.55, 0.16, 64)),
    keep(new MeshPhysicalMaterial({ color: 0x3f7a34, roughness: 0.9, sheen: 1, sheenRoughness: 0.5, sheenColor: new Color(0x9ae07a) })),
  );
  const rock = new Mesh(keep(facetGeometry(new ConeGeometry(1.55, 1.5, 9, 3), 17)), amethystMaterial(kit, { tint: 0x3a2d55, glow: 0.05 }));
  rock.rotation.x = Math.PI;
  rock.position.y = -0.83;
  island.add(turf, rock);
  island.position.y = -2.4;
  const cottage = new Group();
  const cottageFace = kit.texture(
    paint(256, 192, (ctx) => {
      ctx.fillStyle = "#f2e2c4";
      ctx.fillRect(0, 0, 256, 192);
      ctx.strokeStyle = "#6a4a30";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 246, 182);
      ctx.beginPath();
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 192);
      ctx.stroke();
      ctx.fillStyle = "#ffd27a";
      ctx.fillRect(40, 60, 50, 46);
      ctx.fillStyle = "#5a3a24";
      ctx.fillRect(160, 80, 52, 112);
    }),
  );
  const walls = new Mesh(keep(slab(0.5, 0.36, 0.38, 0.02, 0.01)), keep(new MeshStandardMaterial({ map: cottageFace, emissiveMap: cottageFace, emissive: 0x332211, roughness: 0.8 })));
  const roof = new Mesh(keep(new ConeGeometry(0.42, 0.32, 4)), keep(new MeshPhysicalMaterial({ color: 0xa8463a, roughness: 0.55, clearcoat: 0.4 })));
  roof.position.y = 0.34;
  roof.rotation.y = Math.PI / 4;
  const chimney = new Mesh(keep(new BoxGeometry(0.07, 0.18, 0.07)), keep(new MeshStandardMaterial({ color: 0x7a5a4a, roughness: 0.8 })));
  chimney.position.set(0.12, 0.42, -0.05);
  cottage.add(walls, roof, chimney);
  cottage.position.set(-0.9, -2.14, 0.2);
  world.add(island, cottage);
  // Two vines twisting round one another, thinning as they climb.
  const vineMaterial = keep(
    new MeshPhysicalMaterial({ color: 0x4fb03e, emissive: 0x123a0c, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.35, sheen: 0.6, sheenColor: new Color(0xc8ff9a) }),
  );
  const spine = (k: number) => new Vector3(Math.sin(k * 7) * 0.45 * (1 - k * 0.3) + 0.2, -2.3 + k * 4.7, Math.cos(k * 7) * 0.35);
  const stalkCurve = new CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => spine(i / 11)));
  const vines = [0, Math.PI].map((phase, v) => {
    const points = Array.from({ length: 40 }, (_, i) => {
      const k = i / 39;
      const twist = k * 22 + phase;
      const r = 0.09 * (1 - k * 0.6);
      return spine(k).add(new Vector3(Math.cos(twist) * r, 0, Math.sin(twist) * r));
    });
    const vine = new Mesh(keep(new TubeGeometry(new CatmullRomCurve3(points), 220, 0.07 - v * 0.012, 10, false)), vineMaterial);
    world.add(vine);
    return vine;
  });
  // Bean leaves: a full blade, cupped along its midrib.
  const leafShape = new Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.1, 0.2, 0.36, 0.17, 0.46, 0);
  leafShape.bezierCurveTo(0.36, -0.17, 0.1, -0.2, 0, 0);
  const leafGeometry = keep(new ShapeGeometry(leafShape, 12));
  const leafPosition = leafGeometry.getAttribute("position");
  for (let i = 0; i < leafPosition.count; i++) {
    const x = leafPosition.getX(i);
    const y = leafPosition.getY(i);
    leafPosition.setZ(i, y * y * 2.2 - x * x * 0.4);
  }
  leafGeometry.computeVertexNormals();
  const leafMaterial = keep(
    new MeshPhysicalMaterial({ color: 0x6cc94e, emissive: 0x1d4a12, roughness: 0.4, clearcoat: 0.5, sheen: 0.8, sheenColor: new Color(0xe0ffb0), side: DoubleSide }),
  );
  const leaves = Array.from({ length: 13 }, (_, i) => {
    const k = 0.06 + (i / 13) * 0.88;
    const leaf = new Mesh(leafGeometry, leafMaterial);
    stalkCurve.getPointAt(k, leaf.position);
    leaf.rotation.set(0, (i % 2 ? Math.PI : 0) + i * 0.7, (i % 2 ? -1 : 1) * 0.4);
    world.add(leaf);
    return { leaf, k };
  });
  // Clouds: many soft puffs with flat undersides, lit lavender.
  const cloudMaterial = keep(
    new MeshPhysicalMaterial({ color: 0xd2c8ee, emissive: 0x1c1636, roughness: 1, sheen: 1, sheenRoughness: 0.8, sheenColor: new Color(0xb8a6ff) }),
  );
  const puff = keep(new SphereGeometry(1, 24, 16));
  const cloud = (x: number, y: number, z: number, size: number, seed: number) => {
    const c = new Group();
    const rand = random(seed);
    for (let p = 0; p < 11; p++) {
      const a = (p / 11) * TAU;
      const ball = new Mesh(puff, cloudMaterial);
      const s = (0.45 + rand() * 0.35) * (1 - Math.abs(Math.cos(a)) * 0.35);
      ball.position.set(Math.cos(a) * 0.85 * size, Math.max(0, Math.sin(a)) * 0.35 * size, (rand() - 0.5) * 0.4 * size);
      ball.scale.set(s * size, s * size * 0.82, s * size);
      c.add(ball);
    }
    c.position.set(x, y, z);
    world.add(c);
    return c;
  };
  const clouds = [cloud(-1.6, 0.9, -0.6, 0.6, 3), cloud(1.7, 1.6, -0.3, 0.5, 5), cloud(0.3, 2.45, -0.2, 0.9, 8)];
  const castle = new Group();
  const castleStone = keep(new MeshPhysicalMaterial({ color: 0xece2ff, roughness: 0.5, metalness: 0.05, clearcoat: 0.3 }));
  const castleRoof = keep(new MeshPhysicalMaterial({ color: 0x7a4ce6, roughness: 0.3, metalness: 0.3, clearcoat: 1 }));
  const castleGold = keep(new MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.25 }));
  const keep2 = new Mesh(keep(slab(0.6, 0.55, 0.4, 0.02, 0.01)), castleStone);
  keep2.position.y = 0.28;
  castle.add(keep2);
  const merlon = keep(new BoxGeometry(0.07, 0.07, 0.07));
  for (let m = 0; m < 5; m++) {
    for (const z of [0.18, -0.18]) {
      const block = new Mesh(merlon, castleStone);
      block.position.set(-0.24 + m * 0.12, 0.59, z);
      castle.add(block);
    }
  }
  const windowMaterial = keep(new MeshBasicMaterial({ color: 0xffd27a }));
  const windowGeometry = keep(new PlaneGeometry(0.06, 0.1));
  for (const [x, y] of [[-0.12, 0.34], [0.12, 0.34], [0, 0.16]]) {
    const pane = new Mesh(windowGeometry, windowMaterial);
    pane.position.set(x, y, 0.215);
    castle.add(pane);
  }
  const finial = keep(new SphereGeometry(0.03, 12, 8));
  for (const x of [-0.38, 0.38]) {
    const tower = new Mesh(keep(new CylinderGeometry(0.12, 0.13, 0.8, 24)), castleStone);
    tower.position.set(x, 0.4, 0);
    const band = new Mesh(keep(new TorusGeometry(0.125, 0.008, 6, 32)), castleGold);
    band.rotation.x = Math.PI / 2;
    band.position.set(x, 0.8, 0);
    const spire = new Mesh(keep(new ConeGeometry(0.16, 0.36, 24)), castleRoof);
    spire.position.set(x, 0.98, 0);
    const tip = new Mesh(finial, castleGold);
    tip.position.set(x, 1.17, 0);
    const pane = new Mesh(windowGeometry, windowMaterial);
    pane.position.set(x, 0.55, 0.131);
    castle.add(tower, band, spire, tip, pane);
  }
  castle.position.set(0.3, 2.85, -0.2);
  world.add(castle);
  const sparkle = glowSprite(kit, "rgba(255,240,180,0.9)", 2);
  sparkle.position.set(0.3, 3.2, 0);
  world.add(sparkle);

  return {
    group,
    key: new Color(0xfff6e0),
    rim: new Color(0x7ad65a),
    frame: {
      wide: { camera: [-0.9, 0.9, 10], look: [-1.7, 0.3, 0] },
      tall: { camera: [0, 0.2, 11.5], look: [0, -1.4, 0] },
    },
    place(layout) {
      world.scale.setScalar(layout === "tall" ? 0.78 : 0.9);
    },
    update({ t, hold, clock, energy }) {
      const grow = easeInOut(smooth(0.04, 0.85, hold));
      for (const vine of vines) revealTube(vine, Math.max(0.02, grow));
      leaves.forEach(({ leaf, k }) => leaf.scale.setScalar(Math.max(0.001, easeBack(smooth(k, k + 0.08, grow)))));
      clouds.forEach((c, i) => {
        c.position.x += Math.sin(clock * 0.2 + i) * 0.002 * energy;
        c.scale.setScalar(Math.max(0.001, easeOut(smooth(-0.6 + i * 0.1, -0.1 + i * 0.1, t))));
      });
      const arrive = easeBack(smooth(0.82, 0.95, hold));
      castle.scale.setScalar(Math.max(0.001, arrive));
      sparkle.material.opacity = arrive * (0.7 + Math.sin(clock * 2) * 0.2 * energy);
      world.rotation.y = Math.sin(clock * 0.2) * 0.15 * energy + hold * 0.4;
    },
  };
};

/* Front Wars */

export const gameFrontWars: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const table = new Group();
  group.add(table);
  const ocean = kit.texture(
    paint(1024, 700, (ctx) => {
      const fill = ctx.createLinearGradient(0, 0, 1024, 700);
      fill.addColorStop(0, "#0a2340");
      fill.addColorStop(1, "#061426");
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, 1024, 700);
      ctx.strokeStyle = "rgba(120,200,255,0.12)";
      ctx.lineWidth = 2;
      for (let x = 0; x < 1024; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 700);
        ctx.stroke();
      }
      for (let y = 0; y < 700; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(1024, y);
        ctx.stroke();
      }
    }),
  );
  table.add(new Mesh(keep(slab(4.6, 3.1, 0.14, 0.18, 0.02)), [keep(new MeshStandardMaterial({ map: ocean, emissiveMap: ocean, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 })), metal(kit, 0x2a2140, 0.4)]));
  const R = 0.15;
  const cols = 15;
  const rows = 10;
  const land = (x: number, y: number) => ((x + 1.05) / 1.05) ** 2 + ((y - 0.1) / 0.95) ** 2 < 1 || ((x - 1.1) / 0.85) ** 2 + ((y + 0.15) / 1.15) ** 2 < 1;
  const hexes: { x: number; y: number }[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * R * 1.75 + (r % 2) * R * 0.875;
      const y = ((rows - 1) / 2 - r) * R * 1.52;
      if (land(x, y)) hexes.push({ x, y });
    }
  const start = hexes.reduce((best, hex) => (Math.hypot(hex.x + 1.2, hex.y - 0.1) < Math.hypot(best.x + 1.2, best.y - 0.1) ? hex : best));
  const owners = [0xc94a4a, 0x3fa0c8, 0xd6a040, 0x8a8a9a];
  const tiles = hexes.map((hex, i) => ({
    ...hex,
    reach: Math.hypot(hex.x - start.x, hex.y - start.y),
    owner: new Color(owners[Math.floor(Math.abs(Math.sin(hex.x * 3.1) + Math.cos(hex.y * 2.3)) * 2) % owners.length]),
    lift: (i * 37) % 5,
  }));
  const maxReach = Math.max(...tiles.map((tile) => tile.reach));
  const hexMesh = new InstancedMesh(keep(new CylinderGeometry(R * 0.95, R * 0.95, 0.08, 6)), keep(new MeshStandardMaterial({ roughness: 0.45, metalness: 0.2 })), tiles.length);
  keep(hexMesh);
  table.add(hexMesh);
  const dummy = new Object3D();
  const player = new Color(AMETHYST);
  const tint = new Color();
  const missile = new Group();
  missile.add(new Mesh(keep(new ConeGeometry(0.05, 0.2, 10)), glowColor(kit, 0xffe2b8)));
  missile.add(glowSprite(kit, "rgba(255,170,90,0.9)", 0.7));
  table.add(missile);
  const target = tiles.reduce((best, tile) => (tile.x > best.x ? tile : best));
  const blast = glowSprite(kit, "rgba(255,150,80,0.95)", 1);
  blast.position.set(target.x, target.y, 0.2);
  table.add(blast);
  const hullShape = new Shape();
  hullShape.moveTo(-0.22, 0);
  hullShape.lineTo(0.22, 0);
  hullShape.lineTo(0.3, 0.05);
  hullShape.lineTo(-0.26, 0.05);
  const ship = new Mesh(keep(new ExtrudeGeometry(hullShape, { depth: 0.08, bevelEnabled: false })), metal(kit, 0x9aa4b8, 0.35));
  ship.rotation.x = Math.PI / 2;
  table.add(ship);
  const barTrack = new Mesh(keep(slab(3.6, 0.1, 0.03, 0.05)), glowColor(kit, 0x2a2140));
  barTrack.position.set(0, -1.75, 0.08);
  const barGeometry = keep(slab(3.6, 0.1, 0.04, 0.05));
  barGeometry.translate(1.8, 0, 0);
  const bar = new Mesh(barGeometry, glowColor(kit, AMETHYST));
  bar.position.set(-1.8, -1.75, 0.09);
  const goal = new Mesh(keep(new BoxGeometry(0.04, 0.3, 0.05)), metal(kit, GOLD, 0.2, 0x5a3800));
  goal.position.set(-1.8 + 3.6 * 0.72, -1.75, 0.1);
  const goalLabel = textPlane(kit, "72%", { height: 0.18, color: "#ffd28a", weight: 700 });
  goalLabel.position.set(goal.position.x, -2, 0.1);
  table.add(barTrack, bar, goal, goalLabel);
  const arc = new Vector3();
  const heading = new Vector3();
  const UP = new Vector3(0, 1, 0);

  return {
    group,
    key: new Color(0xe0f0ff),
    rim: new Color(AMETHYST),
    place(layout) {
      table.rotation.set(layout === "tall" ? -0.45 : -0.55, layout === "tall" ? 0 : -0.25, 0);
      table.scale.setScalar(layout === "tall" ? 0.8 : 1);
    },
    update({ t, hold, clock, energy }) {
      const conquest = smooth(0.05, 0.85, hold) * 0.78;
      let owned = 0;
      tiles.forEach((tile, i) => {
        const at = (tile.reach / maxReach) * 1.02;
        const taken = conquest >= at;
        if (taken) owned++;
        const pop = Math.sin(smooth(at, at + 0.05, conquest) * Math.PI);
        const enter = easeOut(smooth(-0.7 + tile.lift * 0.05, -0.2 + tile.lift * 0.05, t));
        dummy.position.set(tile.x, tile.y, 0.1 + pop * 0.15 + (1 - enter) * 1.5);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.scale.setScalar(Math.max(0.001, enter * (1 + pop * 0.2)));
        dummy.updateMatrix();
        hexMesh.setMatrixAt(i, dummy.matrix);
        hexMesh.setColorAt(i, tint.copy(taken ? player : tile.owner).multiplyScalar(taken ? 1 + pop * 0.6 : 0.8));
      });
      hexMesh.instanceMatrix.needsUpdate = true;
      if (hexMesh.instanceColor) hexMesh.instanceColor.needsUpdate = true;
      bar.scale.x = Math.max(0.001, owned / tiles.length);
      // A missile arcs over to the far coast.
      const fly = smooth(0.35, 0.55, hold);
      missile.visible = fly > 0 && fly < 1;
      arc.set(lerp(start.x, target.x, fly), lerp(start.y, target.y, fly), 0.2 + Math.sin(fly * Math.PI) * 1.4);
      // Nose (+Y) along the arc's tangent.
      heading.set(target.x - start.x, target.y - start.y, Math.cos(fly * Math.PI) * 1.4 * Math.PI).normalize();
      missile.quaternion.setFromUnitVectors(UP, heading);
      missile.position.copy(arc);
      const boom = smooth(0.55, 0.7, hold);
      blast.material.opacity = Math.sin(boom * Math.PI);
      blast.scale.setScalar(0.4 + boom * 1.8);
      const sail = (clock * 0.04 * energy + hold * 0.3) % 1;
      ship.position.set(lerp(-1.8, 1.8, sail), -1.28, 0.08);
    },
  };
};

/* Space Blaster */

export const gameSpaceBlaster: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const field = new Group();
  group.add(field);
  const rand = random(77);
  const starCount = 260;
  const stars = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) stars.set([(rand() * 2 - 1) * 4, (rand() * 2 - 1) * 3, -1.5 - rand() * 3], i * 3);
  const starGeometry = keep(new BufferGeometry());
  starGeometry.setAttribute("position", new Float32BufferAttribute(stars, 3));
  const starTexture = keep(radialTexture([[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]));
  const starField = new Points(starGeometry, keep(new PointsMaterial({ size: 0.06, map: starTexture, transparent: true, depthWrite: false, blending: AdditiveBlending })));
  field.add(starField);
  const shipShape = new Shape();
  shipShape.moveTo(0, 0.45);
  shipShape.lineTo(0.32, -0.3);
  shipShape.lineTo(0.12, -0.18);
  shipShape.lineTo(0, -0.28);
  shipShape.lineTo(-0.12, -0.18);
  shipShape.lineTo(-0.32, -0.3);
  shipShape.closePath();
  // A soft nebula so the field is a place, not a void.
  for (const [x, y, size, color] of [[-1.6, 0.9, 5, "rgba(165,124,255,0.13)"], [1.8, -0.4, 4.2, "rgba(244,114,168,0.08)"], [0.4, 1.8, 3.4, "rgba(79,214,236,0.08)"]] as const) {
    const haze = glowSprite(kit, color, size);
    haze.position.set(x, y, -3);
    field.add(haze);
  }
  const ship = new Group();
  const hullMetal = keep(new MeshPhysicalMaterial({ color: 0xdfe6ff, metalness: 0.85, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15, emissive: 0x101a3a }));
  const hull = new Mesh(keep(new ExtrudeGeometry(shipShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.04, bevelSegments: 3 })), hullMetal);
  hull.position.z = -0.05;
  const canopy = new Mesh(keep(new SphereGeometry(0.08, 24, 16)), keep(new MeshPhysicalMaterial({ color: 0x4fd6ec, emissive: 0x0a3a4a, metalness: 0.2, roughness: 0.05, clearcoat: 1, iridescence: 0.6 })));
  canopy.scale.set(0.8, 1.6, 0.8);
  canopy.position.set(0, 0.08, 0.1);
  const nacelle = keep(new CylinderGeometry(0.05, 0.06, 0.28, 20));
  const flameGeometry = keep(new ConeGeometry(0.045, 0.32, 16, 1, true));
  flameGeometry.rotateX(Math.PI);
  const flameMaterial = keep(new MeshBasicMaterial({ color: new Color(0x7fe8ff).multiplyScalar(2.4), transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }));
  const flames = [-0.15, 0.15].map((x) => {
    const pod = new Mesh(nacelle, hullMetal);
    pod.position.set(x, -0.16, 0.02);
    const flame = new Mesh(flameGeometry, flameMaterial);
    flame.position.set(x, -0.46, 0.02);
    ship.add(pod, flame);
    return flame;
  });
  const tipLight = keep(new SphereGeometry(0.022, 10, 8));
  for (const [x, color] of [[-0.31, ROSE], [0.31, MINT]] as const) {
    const lamp = new Mesh(tipLight, glowColor(kit, color));
    lamp.position.set(x, -0.29, 0.05);
    ship.add(lamp);
  }
  const engine = glowSprite(kit, "rgba(90,220,255,0.9)", 0.9);
  engine.position.set(0, -0.42, 0.05);
  ship.add(hull, canopy, engine);
  ship.scale.setScalar(1.45);
  field.add(ship);
  const enemyGeometry = keep(brilliantGeometry());
  const shieldGeometry = keep(new TorusGeometry(0.24, 0.006, 6, 64));
  const enemies = Array.from({ length: 10 }, (_, i) => {
    const material = amethystMaterial(kit, { tint: i < 5 ? ROSE : AMETHYST, glow: 0.3 });
    const mesh = new Mesh(enemyGeometry, material);
    mesh.scale.set(0.15, 0.19, 0.15);
    const shield = new Mesh(shieldGeometry, keep(new MeshBasicMaterial({ color: i < 5 ? 0xffb0d0 : 0xd0b8ff, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false })));
    shield.scale.setScalar(1 / 0.15);
    shield.rotation.x = 1.2;
    mesh.add(shield);
    const home = new Vector3((i % 5 - 2) * 0.62, 1.1 - Math.floor(i / 5) * 0.55, 0);
    mesh.position.copy(home);
    field.add(mesh);
    const pop = glowSprite(kit, "rgba(255,180,120,0.95)", 0.9);
    pop.position.copy(home);
    field.add(pop);
    return { mesh, home, pop, hitAt: 0.08 + ((i * 3) % 10) * 0.045 };
  });
  // Bright enough (over the bloom threshold) to streak with light.
  const boltGeometry = keep(new CylinderGeometry(0.016, 0.016, 0.44, 8));
  const boltMaterial = keep(new MeshBasicMaterial({ color: new Color(0x9ff0ff).multiplyScalar(3), transparent: true, blending: AdditiveBlending, depthWrite: false }));
  const bolts = enemies.map(() => {
    const bolt = new Mesh(boltGeometry, boltMaterial);
    field.add(bolt);
    return bolt;
  });
  const mother = new Group();
  const saucer = new Mesh(
    keep(new LatheGeometry([[0.001, -0.18], [0.9, -0.05], [1.2, 0], [0.9, 0.08], [0.45, 0.22], [0.001, 0.32]].map(([x, y]) => new Vector2(x, y)), 48)),
    metal(kit, 0x5a4a7a, 0.3, 0x1a0830),
  );
  const ringLights = new Mesh(keep(new TorusGeometry(1.05, 0.03, 8, 64)), glowColor(kit, ROSE));
  ringLights.rotation.x = Math.PI / 2;
  mother.add(saucer, ringLights, glowSprite(kit, "rgba(244,114,168,0.5)", 3.4));
  mother.rotation.x = 0.35;
  field.add(mother);
  const upgrades = [CYAN, GOLD, MINT].map((color, i) => {
    const card = new Group();
    card.add(new Mesh(keep(slab(0.62, 0.84, 0.04, 0.08)), darkGlass(kit)));
    const icon = new Mesh(keep(new OctahedronGeometry(0.14, 0)), glowColor(kit, color));
    icon.position.set(0, 0.1, 0.05);
    const line = new Mesh(keep(slab(0.4, 0.05, 0.01, 0.025)), glowColor(kit, 0xb7a9d6));
    line.position.set(0, -0.22, 0.04);
    card.add(icon, line);
    field.add(card);
    return { card, icon, i };
  });

  return {
    group,
    key: new Color(0xd6eaff),
    rim: new Color(ROSE),
    place(layout) {
      field.scale.setScalar(layout === "tall" ? 0.85 : 1);
      field.rotation.y = layout === "tall" ? 0 : -0.25;
    },
    update({ t, hold, clock, energy }) {
      starField.rotation.z = clock * 0.01;
      const shipX = Math.sin(hold * 9) * 1.1;
      ship.position.set(shipX, -1.55, 0.2);
      ship.rotation.y = Math.cos(hold * 9) * 0.4;
      engine.scale.setScalar(0.8 + Math.sin(clock * 20) * 0.15 * energy);
      flames.forEach((flame, i) => flame.scale.set(1, 0.85 + Math.sin(clock * 31 + i * 2) * 0.15 * energy, 1));
      enemies.forEach(({ mesh, home, pop, hitAt }, i) => {
        const enter = easeOut(smooth(-0.7 + i * 0.03, -0.2 + i * 0.03, t));
        const dead = hold >= hitAt + 0.04;
        mesh.visible = !dead;
        mesh.position.set(home.x + Math.sin(clock * 0.9) * 0.15 * energy, home.y + (1 - enter) * 2 + Math.sin(clock * 1.7 + i) * 0.05 * energy, 0);
        mesh.rotation.set(0.35, clock * 1.2 + i, 0);
        const burst = smooth(hitAt + 0.04, hitAt + 0.1, hold);
        pop.position.copy(mesh.position);
        pop.material.opacity = Math.sin(burst * Math.PI);
        pop.scale.setScalar(0.5 + burst * 1.4);
        const shot = smooth(hitAt, hitAt + 0.04, hold);
        bolts[i].visible = shot > 0 && shot < 1;
        bolts[i].position.set(lerp(mesh.position.x, mesh.position.x, shot), lerp(-1.2, mesh.position.y, shot), 0.1);
      });
      const descend = easeOut(smooth(0.55, 0.72, hold));
      mother.position.set(0, lerp(3.6, 1.05, descend), -0.3);
      mother.visible = descend > 0.001;
      ringLights.rotation.z = clock * 1.5;
      upgrades.forEach(({ card, icon, i }) => {
        const k = easeBack(smooth(0.76 + i * 0.04, 0.88 + i * 0.04, hold));
        const chosen = i === 1 ? smooth(0.94, 0.99, hold) : 0;
        card.position.set((i - 1) * 0.78, -0.35 + chosen * 0.15, 0.6 + chosen * 0.2);
        card.rotation.set(0, 0, (1 - i) * 0.08 * (1 - chosen));
        card.scale.setScalar(Math.max(0.001, k * (1 + chosen * 0.12)));
        icon.rotation.y = clock * 1.4;
      });
    },
  };
};
