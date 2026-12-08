import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  Points,
  PointsMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from "three";
import { radialTexture } from "@/components/showcase/three-kit";
import { coverCards, glowSprite } from "./core";
import { amethystMaterial, brilliantGeometry } from "./gem";
import { AMETHYST, clamp01, easeBack, easeInOut, easeOut, GOLD, lerp, paint, type PieceBuilder, random, ROSE, slab, smooth } from "./kit";
import { darkGlass, gearShape, glowColor, metal, painted, TAU, textPlane } from "./shared";

const CYAN = 0x4fd6ec;
const MINT = 0x4dd6a0;
const RARITY_COLORS = [0x9ca3af, 0x4ade80, 0xa855f7, 0xf59e0b, 0xf43f5e, 0x22d3ee, 0xf0abfc, 0xfde68a, 0x9d4edd];

/* Power tools: the command palette, quick capture keys and undo. */

export const powerTools: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const palette = new Group();
  group.add(palette);
  palette.add(new Mesh(keep(slab(3.6, 2.6, 0.08, 0.22, 0.02)), darkGlass(kit)));
  const rim = new Mesh(keep(slab(3.7, 2.7, 0.03, 0.26)), glowColor(kit, AMETHYST, 0.35));
  rim.position.z = -0.06;
  palette.add(rim);
  const field = new Mesh(keep(slab(3.2, 0.42, 0.04, 0.12)), keep(new MeshStandardMaterial({ color: 0x271a40, roughness: 0.4, metalness: 0.2 })));
  field.position.set(0, 0.92, 0.07);
  const lens = new Mesh(keep(new TorusGeometry(0.07, 0.018, 8, 24)), glowColor(kit, 0xcbb8ff));
  lens.position.set(-1.38, 0.94, 0.11);
  const query = textPlane(kit, "time mach", { height: 0.22, align: "left", weight: 600 });
  query.position.set(-1.22, 0.92, 0.11);
  const queryWidth = (query.geometry as PlaneGeometry).parameters.width;
  const caret = new Mesh(keep(new PlaneGeometry(0.016, 0.2)), glowColor(kit, 0xf3eeff));
  caret.position.set(-1.22, 0.92, 0.11);
  const shortcut = textPlane(kit, "Ctrl K", { height: 0.15, color: "#9d90b8", weight: 600 });
  shortcut.position.set(1.22, 0.92, 0.11);
  palette.add(field, lens, query, caret, shortcut);

  const dot = keep(new CircleGeometry(0.06, 20));
  const rows = [
    ["Time Machine", AMETHYST],
    ["My Day", GOLD],
    ["Recently deleted", ROSE],
    ["Settings · Shortcuts", CYAN],
  ].map(([label, color], k) => {
    const row = new Group();
    row.position.set(0, 0.32 - k * 0.44, 0.07);
    const mark = new Mesh(dot, glowColor(kit, color as number));
    mark.position.set(-1.38, 0, 0.03);
    const text = textPlane(kit, label as string, { height: 0.18, align: "left", weight: 500, color: "#e6dcff" });
    text.position.set(-1.2, 0, 0.03);
    row.add(mark, text);
    palette.add(row);
    return row;
  });
  const highlight = new Mesh(keep(slab(3.3, 0.38, 0.02, 0.12)), keep(new MeshBasicMaterial({ color: AMETHYST, transparent: true, opacity: 0 })));
  highlight.position.set(0, rows[0].position.y, 0.08);
  palette.add(highlight);

  // Alt + Q: quick capture from anywhere.
  const keys = new Group();
  const keySide = keep(new MeshStandardMaterial({ color: 0x2a1d44, roughness: 0.4, metalness: 0.35 }));
  const keycap = (label: string, width: number) => {
    const map = kit.texture(
      paint(Math.round(160 * (width / 0.56)), 160, (ctx) => {
        const w = ctx.canvas.width;
        const fill = ctx.createLinearGradient(0, 0, 0, 160);
        fill.addColorStop(0, "#3d2b63");
        fill.addColorStop(1, "#1d1433");
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, w, 160);
        ctx.font = "700 64px system-ui, sans-serif";
        ctx.fillStyle = "#f3eeff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, w / 2, 84);
      }),
    );
    const key = new Mesh(keep(slab(width, 0.56, 0.24, 0.1, 0.03)), [keep(new MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.35 })), keySide]);
    keys.add(key);
    return key;
  };
  const alt = keycap("Alt", 0.82);
  const q = keycap("Q", 0.56);
  alt.position.x = -0.42;
  q.position.x = 0.38;
  group.add(keys);
  const note = new Group();
  note.add(new Mesh(keep(slab(1.2, 0.8, 0.04, 0.1)), keep(new MeshStandardMaterial({ color: 0xf3eeff, roughness: 0.6 }))));
  for (let i = 0; i < 3; i++) {
    const line = new Mesh(keep(slab(0.8 - i * 0.18, 0.05, 0.01, 0.025)), glowColor(kit, i ? 0xb7a9d6 : AMETHYST));
    line.position.set(-0.1 - i * 0.09, 0.18 - i * 0.16, 0.03);
    note.add(line);
  }
  group.add(note);

  // Undo: a curling arrow.
  const undo = new Group();
  const curl = new Mesh(keep(new TorusGeometry(0.3, 0.05, 10, 48, Math.PI * 1.5)), glowColor(kit, ROSE));
  const head = new Mesh(keep(new ConeGeometry(0.11, 0.22, 16)), glowColor(kit, ROSE));
  head.position.set(0.3, -0.02, 0);
  head.rotation.z = Math.PI;
  undo.add(curl, head, glowSprite(kit, "rgba(244,114,168,0.5)", 1.6));
  group.add(undo);

  return {
    group,
    key: new Color(0xe9ddff),
    rim: new Color(ROSE),
    place(layout) {
      const tall = layout === "tall";
      palette.rotation.set(0, tall ? 0 : -0.22, 0);
      palette.scale.setScalar(tall ? 0.88 : 1);
      keys.position.set(tall ? -0.9 : -1.7, tall ? -1.7 : -1.55, 0.9);
      keys.rotation.set(-0.55, tall ? 0.1 : 0.35, 0);
      note.position.set(tall ? 1.1 : 0.4, tall ? -1.75 : -1.65, 1.1);
      undo.position.set(tall ? 1.6 : 1.95, tall ? 1.6 : 1.4, 0.8);
    },
    update({ t, hold, clock, energy }) {
      const typed = smooth(0.04, 0.34, hold);
      query.scale.x = Math.max(0.001, typed);
      query.material.map!.repeat.x = Math.max(0.001, typed);
      caret.position.x = -1.2 + queryWidth * typed;
      caret.visible = typed < 1 || Math.sin(clock * 7) > 0;
      rows.forEach((row, k) => {
        const show = easeOut(smooth(0.2 + k * 0.05, 0.36 + k * 0.05, hold) * smooth(-0.6, -0.1, t));
        row.visible = show > 0.01;
        row.position.x = (1 - show) * 0.5;
        row.scale.y = Math.max(0.001, show);
      });
      const pick = smooth(0.42, 0.48, hold);
      highlight.material.opacity = smooth(0.32, 0.4, hold) * 0.28 + Math.sin(pick * Math.PI) * 0.4;
      // Alt+Q goes down, a captured note pops up beside the keys.
      const press = Math.sin(smooth(0.52, 0.64, hold) * Math.PI);
      alt.position.z = -press * 0.12;
      q.position.z = -press * 0.12;
      const pop = easeBack(smooth(0.6, 0.74, hold));
      note.scale.setScalar(Math.max(0.001, pop));
      note.rotation.set(-0.3, -0.25, Math.sin(clock * 0.8) * 0.04 * energy);
      const spin = easeInOut(smooth(0.8, 0.98, hold));
      undo.rotation.z = spin * TAU + Math.sin(clock * 0.9) * 0.08 * energy;
      undo.scale.setScalar(Math.max(0.001, easeBack(smooth(0.74, 0.84, hold))));
    },
  };
};

/* Time Machine: a spiral of memories you rewind through. */

export const timeMachine: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const tunnel = new Group();
  group.add(tunnel);
  const card = coverCards(kit);
  const COUNT = 18;
  const cards = Array.from({ length: COUNT }, (_, i) => {
    const mesh = card(i + 2);
    tunnel.add(mesh);
    return mesh;
  });
  const dial = new Group();
  group.add(dial);
  dial.add(new Mesh(keep(new TorusGeometry(2.35, 0.04, 10, 180)), metal(kit, 0xd9c6ff, 0.2, 0x2b0d66)));
  dial.add(new Mesh(keep(new TorusGeometry(2.6, 0.012, 6, 180)), glowColor(kit, AMETHYST, 0.5)));
  const tick = keep(new BoxGeometry(0.025, 0.12, 0.02));
  const bigTick = keep(new BoxGeometry(0.05, 0.26, 0.03));
  const tickMaterial = glowColor(kit, 0xcbb8ff);
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0;
    const mark = new Mesh(big ? bigTick : tick, big ? glowColor(kit, ROSE) : tickMaterial);
    const a = (i / 60) * TAU;
    mark.position.set(Math.sin(a) * 2.18, Math.cos(a) * 2.18, 0);
    mark.rotation.z = -a;
    dial.add(mark);
  }
  const hand = new Group();
  const blade = new Mesh(keep(slab(0.07, 1.7, 0.04, 0.03)), glowColor(kit, 0xf3eeff));
  blade.position.y = 0.85;
  hand.add(blade);
  dial.add(hand);
  const labels = ["Today", "Last month", "Spring", "Last year"].map((text, i) => {
    const label = textPlane(kit, text, { height: 0.22, color: i ? "#cbb8ff" : "#ffffff", weight: i ? 500 : 700, glow: "rgba(165,124,255,0.9)" });
    tunnel.add(label);
    return label;
  });
  const core = glowSprite(kit, "rgba(165,124,255,0.8)", 9);
  core.position.z = -11;
  group.add(core);

  return {
    group,
    key: new Color(0xd9c6ff),
    rim: new Color(ROSE),
    place(layout) {
      group.scale.setScalar(layout === "tall" ? 0.8 : 1);
    },
    update({ t, hold, clock, energy }) {
      const enter = easeOut(smooth(-0.8, -0.1, t));
      // Rewinding: the past streams towards the camera along the spiral.
      const phase = hold * 0.55 + clock * 0.012 * energy;
      cards.forEach((mesh, i) => {
        const u = (((i / COUNT - phase) % 1) + 1) % 1;
        const a = u * TAU * 1.6 + 0.6;
        const r = 1.55 + u * 0.4;
        mesh.position.set(Math.cos(a) * r * 1.2, Math.sin(a) * r * 0.85, 1.6 - u * 15 + (1 - enter) * -8);
        mesh.rotation.set(0, -Math.cos(a) * 0.35, Math.sin(a) * 0.1);
        mesh.scale.setScalar(Math.max(0.001, 0.6 * smooth(0, 0.08, u) * (1 - smooth(0.88, 1, u)) * enter));
      });
      labels.forEach((label, i) => {
        const u = (((i / labels.length + 0.05 - phase * 0.9) % 1) + 1) % 1;
        label.position.set(0, -0.1, 1.2 - u * 14);
        label.material.opacity = smooth(0, 0.1, u) * (1 - smooth(0.6, 0.95, u)) * enter;
      });
      hand.rotation.z = hold * TAU * 2 + clock * 0.15 * energy;
      dial.rotation.z = -hold * 0.6;
      dial.scale.setScalar(Math.max(0.001, enter));
      core.material.opacity = 0.6 + Math.sin(clock * 1.3) * 0.15 * energy + hold * 0.3;
    },
  };
};

/* Home & Stats: the cover fan, widgets and a chart that grows. */

export const homeStats: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const fan = new Group();
  group.add(fan);
  const card = coverCards(kit);
  const fanCards = Array.from({ length: 5 }, (_, i) => {
    const holder = new Group();
    const mesh = card(i + 7);
    mesh.position.y = 0.85;
    holder.add(mesh);
    fan.add(holder);
    return { holder, mesh, o: i - 2 };
  });
  const stage = glowSprite(kit, "rgba(165,124,255,0.55)", 4);
  stage.position.set(0, -0.2, -0.4);
  fan.add(stage);

  const chart = new Group();
  group.add(chart);
  chart.add(new Mesh(keep(slab(2.5, 1.9, 0.06, 0.16, 0.01)), darkGlass(kit)));
  const bars = [0.35, 0.55, 0.45, 0.8, 0.7, 1.05, 1.25].map((height, i) => {
    const geometry = keep(new BoxGeometry(0.2, 1, 0.1));
    geometry.translate(0, 0.5, 0);
    const color = new Color(AMETHYST).lerp(new Color(ROSE), i / 6);
    const bar = new Mesh(geometry, keep(new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.2 })));
    bar.position.set(-0.9 + i * 0.3, -0.72, 0.08);
    chart.add(bar);
    return { bar, height };
  });
  const axis = new Mesh(keep(slab(2.1, 0.02, 0.01, 0.01)), glowColor(kit, 0x9d90b8));
  axis.position.set(0, -0.73, 0.06);
  chart.add(axis);

  const widgets = new Group();
  group.add(widgets);
  const gauge = new Group();
  gauge.add(new Mesh(keep(slab(1.2, 1.2, 0.06, 0.16, 0.01)), darkGlass(kit)));
  const segment = keep(new BoxGeometry(0.06, 0.16, 0.03));
  const segments = Array.from({ length: 24 }, (_, i) => {
    const material = keep(new MeshBasicMaterial({ color: GOLD }));
    const mesh = new Mesh(segment, material);
    const a = (i / 24) * TAU;
    mesh.position.set(Math.sin(a) * 0.38, Math.cos(a) * 0.38, 0.06);
    mesh.rotation.z = -a;
    gauge.add(mesh);
    return material;
  });
  const flame = new Mesh(keep(new OctahedronGeometry(0.13, 0)), glowColor(kit, GOLD));
  flame.scale.set(0.8, 1.4, 0.8);
  flame.position.z = 0.08;
  gauge.add(flame);
  const notes = new Group();
  notes.add(new Mesh(keep(slab(1.2, 0.95, 0.06, 0.14, 0.01)), darkGlass(kit)));
  for (let i = 0; i < 3; i++) {
    const line = new Mesh(keep(slab(0.85 - i * 0.2, 0.06, 0.01, 0.03)), glowColor(kit, i ? 0x9d90b8 : 0xf3eeff));
    line.position.set(-0.08 - i * 0.1, 0.22 - i * 0.2, 0.05);
    notes.add(line);
  }
  widgets.add(gauge, notes);
  const dim = new Color(0x2a2140);
  const lit = new Color(GOLD);

  return {
    group,
    key: new Color(0xffe2f0),
    rim: new Color(AMETHYST),
    place(layout) {
      const tall = layout === "tall";
      fan.position.set(tall ? 0 : -0.2, tall ? 0.2 : -0.55, 0);
      chart.position.set(tall ? 0.95 : 2.2, tall ? -1.9 : 0.55, tall ? 0.4 : -0.9);
      chart.rotation.y = tall ? -0.15 : -0.45;
      chart.scale.setScalar(tall ? 0.8 : 1);
      widgets.position.set(tall ? -1.3 : -2.5, tall ? -1.9 : 0.45, tall ? 0.4 : -0.6);
      widgets.rotation.y = tall ? 0.15 : 0.45;
      widgets.scale.setScalar(tall ? 0.8 : 1);
      gauge.position.set(0, 0.35, 0);
      notes.position.set(0, -0.85, 0);
    },
    update({ t, hold, clock, energy }) {
      const open = easeOut(smooth(-0.7, -0.1, t));
      // The showcase lifts each cover in turn.
      const spotlight = (hold * 4 + clock * 0.25 * energy) % 5;
      fanCards.forEach(({ holder, mesh, o }, i) => {
        holder.rotation.z = -o * 0.2 * open;
        const lift = Math.max(0, 1 - Math.abs(spotlight - i) * 1.4);
        mesh.position.set(0, 0.85 + lift * 0.25, Math.abs(o) * -0.08 + lift * 0.3);
        mesh.scale.setScalar(1 + lift * 0.08);
      });
      bars.forEach(({ bar, height }, i) => {
        const grow = easeOut(smooth(0.05 + i * 0.07, 0.3 + i * 0.07, hold));
        bar.scale.y = Math.max(0.001, height * grow * (1 + Math.sin(clock * 1.2 + i) * 0.03 * energy));
      });
      const fill = smooth(0.15, 0.75, hold) * 0.75;
      segments.forEach((material, i) => material.color.copy(dim).lerp(lit, i / 24 < fill ? 1 : 0));
      flame.rotation.y = clock * 1.5;
      flame.scale.y = 1.4 + Math.sin(clock * 6) * 0.12 * energy;
    },
  };
};

/* Tournaments & Wagers: a best-of-five under a golden cup. */

export const tournaments: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const gold = metal(kit, GOLD, 0.2, 0x3a2200);
  const cup = new Group();
  const profile = [
    [0.001, -0.95], [0.5, -0.95], [0.52, -0.86], [0.16, -0.78], [0.1, -0.45], [0.14, -0.3], [0.46, -0.05], [0.62, 0.4], [0.66, 0.8], [0.6, 0.8], [0.001, 0.2],
  ].map(([x, y]) => new Vector2(x, y));
  cup.add(new Mesh(keep(new LatheGeometry(profile, 48)), gold));
  for (const side of [-1, 1]) {
    const handle = new Mesh(keep(new TorusGeometry(0.24, 0.045, 10, 32, Math.PI)), gold);
    handle.position.set(side * 0.62, 0.42, 0);
    handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    cup.add(handle);
  }
  const cupGlow = glowSprite(kit, "rgba(255,195,90,0.55)", 3.6);
  cupGlow.position.z = -0.4;
  cup.add(cupGlow);
  group.add(cup);
  // A stepped plinth of dark stone with a gold inlay ring.
  const podium = new Group();
  const stone = keep(new MeshStandardMaterial({ color: 0x17102a, metalness: 0.35, roughness: 0.42, envMapIntensity: 1.1 }));
  const lower = new Mesh(keep(new CylinderGeometry(1.08, 1.14, 0.18, 72)), stone);
  lower.position.y = -0.1;
  const upper = new Mesh(keep(new CylinderGeometry(0.82, 0.88, 0.2, 72)), stone);
  upper.position.y = 0.09;
  const inlay = new Mesh(keep(new TorusGeometry(1.0, 0.012, 8, 120)), gold);
  inlay.rotation.x = Math.PI / 2;
  inlay.position.y = 0.005;
  podium.add(lower, upper, inlay);
  group.add(podium);

  // The two players: cut stones in Amethyst and Rose.
  const cut = keep(brilliantGeometry());
  const players = [0xa57cff, 0xf472a8].map((tint, i) => {
    const player = new Group();
    const stoneMesh = new Mesh(cut, amethystMaterial(kit, { tint }));
    stoneMesh.scale.set(0.42, 0.52, 0.42);
    stoneMesh.rotation.x = 0.3;
    player.add(stoneMesh);
    const halo = glowSprite(kit, i ? "rgba(244,114,168,0.45)" : "rgba(165,124,255,0.45)", 2);
    halo.position.z = -0.3;
    player.add(halo);
    group.add(player);
    return { player, material: stoneMesh.material as MeshPhysicalMaterial, halo, glow: (stoneMesh.material as MeshPhysicalMaterial).emissiveIntensity };
  });
  // Best of five: discs set into a slim dark rail, lighting in the colour of whoever took the point.
  const rail = new Mesh(keep(slab(2.05, 0.36, 0.06, 0.18, 0.01)), stone);
  group.add(rail);
  const pip = keep(new CylinderGeometry(0.11, 0.11, 0.04, 40));
  pip.rotateX(Math.PI / 2);
  const pipRim = keep(new TorusGeometry(0.115, 0.012, 8, 40));
  const results = [0, 1, 0, 0];
  const pips = Array.from({ length: 5 }, () => {
    const material = keep(new MeshStandardMaterial({ color: 0x2a2140, emissive: 0x000000, roughness: 0.3, metalness: 0.4 }));
    const mesh = new Mesh(pip, material);
    mesh.add(new Mesh(pipRim, gold));
    group.add(mesh);
    return { mesh, material };
  });
  const coin = keep(new CylinderGeometry(0.2, 0.2, 0.05, 32));
  const coins = Array.from({ length: 7 }, (_, i) => {
    const mesh = new Mesh(coin, gold);
    group.add(mesh);
    return { mesh, i };
  });
  const colors = [new Color(AMETHYST), new Color(ROSE)];

  return {
    group,
    key: new Color(0xffe8c7),
    rim: new Color(AMETHYST),
    place(layout) {
      const tall = layout === "tall";
      group.scale.setScalar(tall ? 0.82 : 1);
      cup.position.set(0, 0.55, -0.6);
      podium.position.set(0, -0.5, -0.6);
      players[0].player.position.set(-2, -0.1, 0.3);
      players[1].player.position.set(2, -0.1, 0.3);
      rail.position.set(0, -1.25, 0.76);
      pips.forEach(({ mesh }, i) => mesh.position.set((i - 2) * 0.36, -1.25, 0.8));
    },
    update({ hold, clock, energy }) {
      cup.rotation.y = clock * 0.35 + hold * 2;
      cup.position.y = 0.55 + Math.sin(clock * 0.9) * 0.05 * energy;
      results.forEach((winner, i) => {
        const on = smooth(0.1 + i * 0.13, 0.16 + i * 0.13, hold);
        const { mesh, material } = pips[i];
        material.emissive.copy(colors[winner]).multiplyScalar(on * 1.2);
        material.color.set(0x2a2140).lerp(colors[winner], on);
        mesh.scale.setScalar(1 + Math.sin(on * Math.PI) * 0.35);
        // Each point jolts the player who took it.
        const hit = Math.sin(smooth(0.1 + i * 0.13, 0.22 + i * 0.13, hold) * Math.PI);
        players[winner].player.position.y = -0.1 + hit * 0.25;
      });
      const win = smooth(0.7, 0.85, hold);
      players.forEach(({ player, material, halo, glow: base }, i) => {
        player.rotation.y = clock * (i ? -0.35 : 0.35) + hold * 3;
        const glow = i ? 1 - win * 0.6 : 1 + win;
        material.emissiveIntensity = base * glow;
        halo.material.opacity = (i ? 1 - win * 0.7 : 0.7 + win * 0.3) * (0.85 + Math.sin(clock * 2 + i) * 0.15 * energy);
        player.scale.setScalar(i ? 1 - win * 0.2 : 1 + win * 0.25);
      });
      // The pot slides over to the winner.
      const pay = easeInOut(smooth(0.78, 0.96, hold));
      coins.forEach(({ mesh, i }) => {
        const delay = i * 0.04;
        const k = clamp01((pay - delay) / (1 - delay * 1.5));
        const fromY = -0.85 + i * 0.06;
        mesh.position.set(lerp(0, -2, k), fromY + Math.sin(k * Math.PI) * 1.1 - k * 0.6, lerp(0.9, 0.4, k));
        // Flat in a neat stack at rest; tumbling once paid out.
        mesh.rotation.set(k * 6.3, 0, 0);
        mesh.scale.setScalar(Math.max(0.001, 1 - smooth(0.85, 1, k)));
      });
    },
  };
};

/* Spin Wheel: your own choices, one spin. */

const WHEEL_CHOICES = ["Pizza", "Movie", "Walk", "Read", "Game", "Bake", "Call", "Nap"];
const WHEEL_COLORS = ["#8a5cff", "#f472a8", "#4fd6ec", "#ffc35a", "#a57cff", "#ff8a5c", "#4dd6a0", "#e2508c"];

export const spinWheel: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const stand = new Group();
  group.add(stand);
  const wheel = new Group();
  stand.add(wheel);
  const seg = TAU / WHEEL_CHOICES.length;
  const face = painted(kit, 1024, (ctx, s) => {
    const c = s / 2;
    WHEEL_CHOICES.forEach((label, i) => {
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.arc(c, c, c, i * seg, (i + 1) * seg);
      ctx.closePath();
      const fill = ctx.createRadialGradient(c, c, c * 0.1, c, c, c);
      fill.addColorStop(0, "#1a1033");
      fill.addColorStop(1, WHEEL_COLORS[i]);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,240,220,0.7)";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((i + 0.5) * seg);
      ctx.font = "800 64px system-ui, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(label, c - 60, 0);
      ctx.restore();
    });
  });
  const disk = new Mesh(keep(new CircleGeometry(1.8, 96)), keep(new MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.35 })));
  wheel.add(disk);
  const gold = metal(kit, GOLD, 0.22, 0x3a2200);
  wheel.add(new Mesh(keep(new TorusGeometry(1.84, 0.08, 14, 120)), gold));
  const peg = keep(new SphereGeometry(0.06, 14, 10));
  for (let i = 0; i < WHEEL_CHOICES.length; i++) {
    const mesh = new Mesh(peg, gold);
    mesh.position.set(Math.cos(i * seg) * 1.84, Math.sin(i * seg) * 1.84, 0.09);
    wheel.add(mesh);
  }
  const hub = new Mesh(keep(new CylinderGeometry(0.28, 0.28, 0.16, 40)), gold);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.06;
  const hubGem = new Mesh(keep(new OctahedronGeometry(0.16, 0)), keep(new MeshPhysicalMaterial({ color: AMETHYST, emissive: 0x2b0d66, roughness: 0.1, clearcoat: 1, flatShading: true })));
  hubGem.position.z = 0.2;
  wheel.add(hub, hubGem);
  const winner = 2;
  const flash = new Mesh(
    keep(new CircleGeometry(1.78, 24, -(winner + 1) * seg, seg)),
    keep(new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false })),
  );
  flash.position.z = 0.02;
  wheel.add(flash);
  const pointer = new Mesh(keep(new ConeGeometry(0.17, 0.42, 4)), keep(new MeshStandardMaterial({ color: ROSE, emissive: 0x5a0d2c, metalness: 0.4, roughness: 0.25 })));
  pointer.rotation.z = Math.PI;
  pointer.position.set(0, 2.02, 0.22);
  stand.add(pointer);
  const post = new Mesh(keep(new CylinderGeometry(0.08, 0.12, 1.6, 20)), gold);
  post.position.set(0, -2.3, -0.2);
  const foot = new Mesh(keep(new CylinderGeometry(0.7, 0.8, 0.14, 40)), keep(new MeshStandardMaterial({ color: 0x1d1433, metalness: 0.6, roughness: 0.35 })));
  foot.position.set(0, -3.1, -0.2);
  const back = glowSprite(kit, "rgba(165,124,255,0.5)", 6);
  back.position.z = -0.6;
  stand.add(post, foot, back);
  const target = Math.PI / 2 + (winner + 0.5) * seg + TAU * 5;

  return {
    group,
    key: new Color(0xfff0d8),
    rim: new Color(AMETHYST),
    place(layout) {
      stand.scale.setScalar(layout === "tall" ? 0.78 : 0.95);
      stand.position.y = layout === "tall" ? 0.4 : 0.35;
      stand.rotation.y = layout === "tall" ? 0 : -0.2;
    },
    update({ hold, clock, energy }) {
      const spin = smooth(0.05, 0.82, hold);
      // Decelerates like a real wheel: fast at first, settling on the winner.
      const turn = 1 - (1 - spin) ** 3.2;
      wheel.rotation.z = turn * target + (spin === 0 ? Math.sin(clock * 0.8) * 0.05 * energy : 0);
      // The pointer clicks over each peg.
      const pegPhase = ((wheel.rotation.z / seg) % 1 + 1) % 1;
      pointer.rotation.z = Math.PI + (spin > 0 && spin < 1 ? Math.max(0, 0.25 - pegPhase) * 1.6 : 0);
      flash.material.opacity = smooth(0.82, 0.86, hold) * (0.35 + Math.sin(clock * 5) * 0.15 * energy);
      hubGem.rotation.y = clock * 1.2;
    },
  };
};

/* Shop & Cases: the lid opens, the rarities roll, an Amethyst rises. */

export const cases: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const crate = new Group();
  group.add(crate);
  const shell = metal(kit, 0x2a1840, 0.35, 0x12061f);
  const front = painted(kit, 512, (ctx, s) => {
    const fill = ctx.createLinearGradient(0, 0, s, s);
    fill.addColorStop(0, "#3b1785");
    fill.addColorStop(0.55, "#7a2a8c");
    fill.addColorStop(1, "#f472a8");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = "rgba(255,225,240,0.75)";
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, s - 48, s - 48);
    ctx.fillStyle = "#ffe1f0";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 50 : 120;
      const a = -Math.PI / 2 + (i / 10) * TAU;
      ctx.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 30;
    ctx.fill();
  });
  const faceMaterial = keep(new MeshStandardMaterial({ map: front, emissiveMap: front, emissive: 0xffffff, emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.35 }));
  // Bevelled shells rather than sharp boxes: the edges catch a line of light.
  const base = new Group();
  const body = new Mesh(keep(slab(2.2, 1.1, 1.42, 0.06, 0.04)), shell);
  const facePanel = new Mesh(keep(new PlaneGeometry(1.96, 0.9)), faceMaterial);
  facePanel.position.z = 0.755;
  base.add(body, facePanel);
  crate.add(base);
  const hinge = new Group();
  hinge.position.set(0, 0.55, -0.75);
  const lid = new Mesh(keep(slab(2.28, 1.5, 0.2, 0.08, 0.04)), keep(new MeshStandardMaterial({ color: 0x3b1f5c, metalness: 0.85, roughness: 0.3, emissive: 0x1a0830 })));
  lid.rotation.x = -Math.PI / 2;
  lid.position.set(0, 0.13, 0.78);
  hinge.add(lid);
  crate.add(hinge);
  const trim = new Mesh(keep(new BoxGeometry(2.3, 0.06, 1.6)), metal(kit, GOLD, 0.2, 0x3a2200));
  trim.position.y = 0.55;
  crate.add(trim);
  const beam = new Mesh(
    keep(new ConeGeometry(1.1, 4, 40, 1, true)),
    keep(new MeshBasicMaterial({ color: 0xd9c6ff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })),
  );
  beam.rotation.x = Math.PI;
  beam.position.y = 2.5;
  crate.add(beam);

  // The nine rarities as small cut stones strung along a hairline arc.
  const cut = keep(brilliantGeometry());
  const arc = new Mesh(
    keep(new TorusGeometry(2.1, 0.005, 6, 160, Math.PI * 0.86)),
    keep(new MeshBasicMaterial({ color: 0xd9c6ff, transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false })),
  );
  arc.scale.set(2.3 / 2.1, 1.9 / 2.1, 1);
  arc.rotation.z = Math.PI * 0.07;
  arc.position.set(0, 0.4, -0.32);
  group.add(arc);
  const roll = RARITY_COLORS.map((color, i) => {
    const material = amethystMaterial(kit, { tint: color, glow: 0.1 });
    const mesh = new Mesh(cut, material);
    const a = Math.PI * (0.1 + (i / (RARITY_COLORS.length - 1)) * 0.8);
    mesh.position.set(Math.cos(a) * 2.3, 0.4 + Math.sin(a) * 1.9, -0.3);
    group.add(mesh);
    return { mesh, material };
  });
  const reward = new Group();
  const prize = new Mesh(cut, amethystMaterial(kit, { tint: 0xb06ef0, glow: 0.3 }));
  prize.scale.set(0.55, 0.68, 0.55);
  prize.rotation.x = 0.35;
  const prizeGlow = glowSprite(kit, "rgba(190,120,255,0.85)", 3.4);
  reward.add(prize, prizeGlow);
  group.add(reward);
  const sparkCount = 90;
  const rand = random(17);
  const sparkDirs = Array.from({ length: sparkCount }, () => {
    const a = rand() * TAU;
    const b = rand() * Math.PI - Math.PI / 2;
    return [Math.cos(a) * Math.cos(b), Math.sin(b) * 0.8 + 0.3, Math.sin(a) * Math.cos(b)];
  });
  const sparkGeometry = keep(new BufferGeometry());
  const sparkPositions = new Float32Array(sparkCount * 3);
  sparkGeometry.setAttribute("position", new Float32BufferAttribute(sparkPositions, 3));
  const sparkTexture = keep(radialTexture([[0, "rgba(255,255,255,1)"], [0.4, "rgba(240,171,252,0.5)"], [1, "rgba(0,0,0,0)"]]));
  const sparks = new Points(sparkGeometry, keep(new PointsMaterial({ size: 0.14, map: sparkTexture, transparent: true, depthWrite: false, blending: AdditiveBlending, color: 0xf0abfc })));
  reward.add(sparks);

  return {
    group,
    key: new Color(0xf0d6ff),
    rim: new Color(ROSE),
    place(layout) {
      const tall = layout === "tall";
      group.scale.setScalar(tall ? 0.82 : 1);
      crate.position.set(0, -1.1, 0);
      crate.rotation.set(0.12, tall ? 0 : -0.35, 0);
    },
    update({ t, hold, clock, energy }) {
      const shake = smooth(0.05, 0.2, hold) * (1 - smooth(0.2, 0.24, hold));
      crate.position.x = Math.sin(clock * 40 + hold * 200) * 0.04 * shake;
      const open = easeOut(smooth(0.22, 0.4, hold));
      hinge.rotation.x = -open * 1.9;
      beam.material.opacity = open * (0.22 + Math.sin(clock * 3) * 0.04 * energy);
      beam.scale.set(1, Math.max(0.001, open), 1);
      // The roll races along the rarities and slows to a stop on the last one.
      const run = smooth(0.3, 0.66, hold);
      const steps = 2 * RARITY_COLORS.length + RARITY_COLORS.length - 1;
      const at = Math.floor((1 - (1 - run) ** 2.2) * steps) % RARITY_COLORS.length;
      const landed = hold >= 0.66;
      roll.forEach(({ mesh, material }, i) => {
        const appear = easeOut(smooth(-0.6 + i * 0.03, -0.15 + i * 0.03, t));
        const on = run > 0 && (landed ? i === RARITY_COLORS.length - 1 : i === at);
        material.emissiveIntensity = on ? 6 : 1;
        mesh.scale.setScalar(Math.max(0.001, appear * (on ? 0.24 : 0.16)));
        mesh.rotation.set(0.35, clock * 0.5 + i, 0);
      });
      const rise = easeBack(smooth(0.66, 0.84, hold));
      reward.position.set(crate.position.x, -0.8 + rise * 2.1, 0.1);
      reward.scale.setScalar(Math.max(0.001, rise));
      prize.rotation.y = clock * 1.4 + hold * 4;
      prizeGlow.material.opacity = rise * (0.85 + Math.sin(clock * 2.2) * 0.15 * energy);
      const burst = smooth(0.7, 1, hold);
      sparkDirs.forEach(([x, y, z], i) => {
        const r = easeOut(burst) * (1.2 + (i % 7) * 0.25);
        sparkPositions.set([x * r, y * r, z * r], i * 3);
      });
      sparkGeometry.attributes.position.needsUpdate = true;
      sparks.material.opacity = Math.sin(burst * Math.PI);
    },
  };
};

/* Inventory & Index: a wall of slots, silhouettes filling in. */

export const inventory: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const wall = new Group();
  group.add(wall);
  const COLS = 4;
  const ROWS = 3;
  const pitch = 0.95;
  wall.add(new Mesh(keep(slab(COLS * pitch + 0.4, ROWS * pitch + 1, 0.08, 0.22, 0.02)), darkGlass(kit, 0x110a1d)));
  const slotGeometry = keep(slab(0.8, 0.8, 0.06, 0.14, 0.01));
  const slotMaterial = keep(new MeshStandardMaterial({ color: 0x241838, roughness: 0.5, metalness: 0.2 }));
  const silhouette = keep(new MeshBasicMaterial({ color: 0x3a2d55 }));
  const card = coverCards(kit);
  const shapes: (() => Mesh)[] = [
    () => new Mesh(keep(new OctahedronGeometry(0.22, 0)), keep(new MeshPhysicalMaterial({ color: AMETHYST, emissive: 0x2b0d66, roughness: 0.1, clearcoat: 1, flatShading: true }))),
    () => {
      const coin = new Mesh(keep(new CylinderGeometry(0.22, 0.22, 0.05, 32)), metal(kit, GOLD, 0.22, 0x3a2200));
      coin.rotation.x = Math.PI / 2;
      return coin;
    },
    () => new Mesh(keep(new TorusGeometry(0.22, 0.05, 8, 4)), metal(kit, 0xd9c6ff, 0.2, 0x2b0d66)),
    () => {
      const badge = new Mesh(keep(new CylinderGeometry(0.22, 0.22, 0.06, 6)), keep(new MeshStandardMaterial({ color: ROSE, emissive: 0x5a0d2c, roughness: 0.3, metalness: 0.5 })));
      badge.rotation.x = Math.PI / 2;
      return badge;
    },
    () => {
      const mini = card(5);
      mini.scale.setScalar(0.38);
      return mini;
    },
    () => new Mesh(keep(new SphereGeometry(0.2, 24, 16)), keep(new MeshStandardMaterial({ color: CYAN, emissive: 0x0b3b55, roughness: 0.15, metalness: 0.3 }))),
  ];
  const missing = [1, 4, 6, 9, 11];
  const slots = Array.from({ length: COLS * ROWS }, (_, i) => {
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    const holder = new Group();
    holder.position.set((c - (COLS - 1) / 2) * pitch, ((ROWS - 1) / 2 - r) * pitch + 0.2, 0.07);
    holder.add(new Mesh(slotGeometry, slotMaterial));
    const item = shapes[(i * 5 + 2) % shapes.length]();
    item.position.z = 0.15;
    holder.add(item);
    const sparkle = glowSprite(kit, "rgba(255,226,160,0.95)", 1.2);
    sparkle.position.z = 0.25;
    holder.add(sparkle);
    wall.add(holder);
    const own = item.material;
    const order = missing.indexOf(i);
    if (order >= 0) item.material = silhouette;
    return { holder, item, own, order, sparkle, size: item.scale.x };
  });
  const track = new Mesh(keep(slab(COLS * pitch - 0.1, 0.1, 0.03, 0.05)), glowColor(kit, 0x2a2140));
  track.position.set(0, -ROWS * pitch / 2 - 0.25, 0.08);
  const fillGeometry = keep(slab(COLS * pitch - 0.1, 0.1, 0.03, 0.05));
  fillGeometry.translate((COLS * pitch - 0.1) / 2, 0, 0);
  const fill = new Mesh(fillGeometry, glowColor(kit, AMETHYST));
  fill.position.set(-(COLS * pitch - 0.1) / 2, track.position.y, 0.1);
  const title = textPlane(kit, "INDEX", { height: 0.2, align: "left", color: "#cbb8ff", weight: 800, glow: "rgba(165,124,255,0.8)" });
  title.position.set(-(COLS * pitch) / 2, ROWS * pitch / 2 + 0.42, 0.08);
  wall.add(track, fill, title);
  const total = COLS * ROWS;

  return {
    group,
    key: new Color(0xe9ddff),
    rim: new Color(GOLD),
    place(layout) {
      wall.rotation.y = layout === "tall" ? 0 : -0.28;
      // Wide: smaller and nudged left so the chapter rail stays clear.
      wall.scale.setScalar(layout === "tall" ? 0.9 : 0.78);
      wall.position.x = layout === "tall" ? 0 : -0.35;
    },
    update({ t, hold, clock, energy }) {
      let owned = total - missing.length;
      slots.forEach(({ holder, item, own, order, sparkle, size }, i) => {
        const enter = easeOut(smooth(-0.7 + i * 0.03, -0.25 + i * 0.03, t));
        holder.scale.setScalar(Math.max(0.001, enter));
        item.rotation.y = clock * 0.6 + i;
        item.position.z = 0.15 + Math.sin(clock * 1.1 + i) * 0.03 * energy;
        if (order < 0) {
          sparkle.material.opacity = 0;
          return;
        }
        const at = 0.12 + order * 0.15;
        const got = hold >= at;
        if (got) owned++;
        item.material = got ? own : silhouette;
        const pop = smooth(at, at + 0.1, hold);
        item.scale.setScalar(size * (1 + Math.sin(pop * Math.PI) * 0.5));
        sparkle.material.opacity = Math.sin(pop * Math.PI);
        sparkle.scale.setScalar(0.6 + pop * 1.4);
      });
      fill.scale.x = Math.max(0.001, owned / total);
    },
  };
};

/* Season Pass: quests feed XP, XP climbs the tiers. */

export const season: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const track = new Group();
  group.add(track);
  const TIERS = 9;
  const span = 5.2;
  const x0 = -span / 2;
  const step = span / (TIERS - 1);
  const rail = new Mesh(keep(slab(span, 0.08, 0.05, 0.04)), glowColor(kit, 0x2a2140));
  rail.position.y = -0.5;
  const fillGeometry = keep(slab(span, 0.09, 0.06, 0.045));
  fillGeometry.translate(span / 2, 0, 0);
  const fill = new Mesh(fillGeometry, glowColor(kit, AMETHYST));
  fill.position.set(x0, -0.5, 0.01);
  const goldRail = new Mesh(keep(slab(span, 0.04, 0.04, 0.02)), metal(kit, GOLD, 0.25, 0x3a2200));
  goldRail.position.y = 0.6;
  track.add(rail, fill, goldRail);
  const node = keep(new CylinderGeometry(0.2, 0.2, 0.1, 36));
  const premiumNode = keep(new TorusGeometry(0.2, 0.05, 10, 36));
  const tokenShapes = [keep(new OctahedronGeometry(0.17, 0)), keep(new CylinderGeometry(0.16, 0.16, 0.05, 28)), keep(slab(0.26, 0.36, 0.03, 0.04))];
  const tokenColors = [AMETHYST, GOLD, ROSE, CYAN, MINT];
  const tiers = Array.from({ length: TIERS }, (_, i) => {
    const x = x0 + i * step;
    const material = keep(new MeshStandardMaterial({ color: 0x2a2140, emissive: 0x000000, metalness: 0.4, roughness: 0.3 }));
    const disc = new Mesh(node, material);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(x, -0.5, 0.02);
    const label = textPlane(kit, String(i + 1), { height: 0.17, color: "#9d90b8", weight: 700 });
    label.position.set(x, -0.82, 0.05);
    const token = new Mesh(tokenShapes[i % 3], keep(new MeshStandardMaterial({ color: tokenColors[i % 5], emissive: tokenColors[i % 5], emissiveIntensity: 0.3, metalness: 0.5, roughness: 0.25, flatShading: true })));
    if (i % 3 === 1) token.rotation.x = Math.PI / 2;
    token.position.set(x, -0.02, 0.05);
    const premium = new Mesh(premiumNode, metal(kit, GOLD, 0.2, 0x3a2200));
    premium.position.set(x, 0.6, 0.02);
    const gift = new Mesh(tokenShapes[(i + 1) % 3], metal(kit, GOLD, 0.18, 0x5a3800));
    gift.position.set(x, 1.08, 0.05);
    gift.scale.setScalar(1.15);
    track.add(disc, label, token, premium, gift);
    return { material, token, gift, x };
  });
  const quests = new Group();
  const questCards = [0, 1, 2].map((k) => {
    const cardGroup = new Group();
    cardGroup.add(new Mesh(keep(slab(1.5, 0.42, 0.05, 0.12)), darkGlass(kit)));
    const bar = new Mesh(keep(slab(0.8, 0.07, 0.01, 0.035)), glowColor(kit, 0xb7a9d6));
    bar.position.set(-0.1, 0, 0.04);
    const check = new Mesh(keep(new CircleGeometry(0.1, 24)), glowColor(kit, MINT));
    check.position.set(0.52, 0, 0.04);
    cardGroup.add(bar, check);
    cardGroup.position.set(0, 0.55 - k * 0.55, 0);
    quests.add(cardGroup);
    return check;
  });
  group.add(quests);
  const head = glowSprite(kit, "rgba(200,170,255,0.9)", 1.1);
  track.add(head);
  const dim = new Color(0x2a2140);
  const lit = new Color(AMETHYST);

  return {
    group,
    key: new Color(0xfff0d8),
    rim: new Color(AMETHYST),
    place(layout) {
      const tall = layout === "tall";
      track.position.set(tall ? 0 : 1.05, tall ? -0.6 : -0.2, 0);
      track.rotation.y = tall ? 0 : -0.3;
      track.scale.setScalar(tall ? 0.7 : 0.82);
      quests.position.set(tall ? 0 : -1.75, tall ? 1.4 : 0.15, tall ? -0.4 : 0.6);
      quests.rotation.y = tall ? 0 : 0.35;
      quests.scale.setScalar(tall ? 0.8 : 0.85);
    },
    update({ t, hold, clock, energy }) {
      questCards.forEach((check, k) => {
        check.scale.setScalar(Math.max(0.001, easeBack(smooth(0.05 + k * 0.1, 0.13 + k * 0.1, hold))));
      });
      const progress = easeInOut(smooth(0.1, 0.9, hold)) * 0.82 * smooth(-0.5, 0, t);
      fill.scale.x = Math.max(0.001, progress);
      head.position.set(x0 + span * progress, -0.5, 0.15);
      head.material.opacity = progress > 0.01 ? 0.8 + Math.sin(clock * 3) * 0.2 * energy : 0;
      tiers.forEach(({ material, token, gift, x }, i) => {
        const reached = clamp01(((x0 + span * progress - x) / step) * 3 + 1);
        material.color.copy(dim).lerp(lit, reached);
        material.emissive.copy(lit).multiplyScalar(reached * 0.6);
        const pop = Math.sin(clamp01(reached) * Math.PI);
        token.position.y = -0.02 + pop * 0.25 + Math.sin(clock + i) * 0.03 * energy;
        token.rotation.y = clock * 0.8 + reached * 4;
        token.scale.setScalar(0.85 + reached * 0.3);
        gift.rotation.y = -clock * 0.6 + i;
        gift.position.y = 1.08 + Math.sin(clock * 0.9 + i) * 0.04 * energy;
      });
    },
  };
};

/* Profiles: a framed display case with badges and a showcase shelf. */

export const profiles: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const caseGroup = new Group();
  group.add(caseGroup);
  const W = 3.6;
  const H = 2.6;
  const banner = painted(kit, 1024, (ctx, s) => {
    const sky = ctx.createLinearGradient(0, 0, s, s);
    sky.addColorStop(0, "#1b0b3a");
    sky.addColorStop(0.5, "#4a1c7c");
    sky.addColorStop(1, "#c2457e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, s, s);
    const rand = random(3);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + rand() * 0.6})`;
      ctx.beginPath();
      ctx.arc(rand() * s, rand() * s, rand() * 2.2, 0, TAU);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(s * 0.7, s * 0.3, 0, s * 0.7, s * 0.3, s * 0.5);
    glow.addColorStop(0, "rgba(255,200,240,0.55)");
    glow.addColorStop(1, "rgba(255,200,240,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, s, s);
  });
  const backdrop = new Mesh(keep(new PlaneGeometry(W, H)), keep(new MeshBasicMaterial({ map: banner })));
  caseGroup.add(backdrop);
  const gold = metal(kit, GOLD, 0.2, 0x3a2200);
  for (const [w, h, x, y] of [
    [W + 0.3, 0.16, 0, H / 2 + 0.07],
    [W + 0.3, 0.16, 0, -H / 2 - 0.07],
    [0.16, H + 0.3, W / 2 + 0.07, 0],
    [0.16, H + 0.3, -W / 2 - 0.07, 0],
  ]) {
    const bar = new Mesh(keep(slab(w, h, 0.14, 0.05, 0.02)), gold);
    bar.position.set(x, y, 0.05);
    caseGroup.add(bar);
  }
  const knob = keep(new SphereGeometry(0.13, 20, 14));
  for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const corner = new Mesh(knob, gold);
    corner.position.set((x * (W + 0.14)) / 2, (y * (H + 0.14)) / 2, 0.12);
    caseGroup.add(corner);
  }
  const avatarMap = painted(kit, 256, (ctx, s) => {
    const fill = ctx.createRadialGradient(s * 0.4, s * 0.35, 10, s / 2, s / 2, s / 2);
    fill.addColorStop(0, "#efe6ff");
    fill.addColorStop(1, "#8a5cff");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#2a0f5c";
    ctx.beginPath();
    ctx.arc(s / 2, s * 0.4, s * 0.16, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s / 2, s * 0.92, s * 0.32, s * 0.3, 0, 0, TAU);
    ctx.fill();
  });
  const avatar = new Mesh(keep(new CircleGeometry(0.5, 48)), keep(new MeshBasicMaterial({ map: avatarMap })));
  avatar.position.set(-1.05, 0.45, 0.06);
  const avatarRing = new Mesh(keep(new TorusGeometry(0.52, 0.05, 12, 64)), gold);
  avatarRing.position.copy(avatar.position);
  const title = textPlane(kit, "Grand Collector", { height: 0.26, align: "left", weight: 800, glow: "rgba(255,195,90,0.9)", color: "#fff1dc" });
  title.position.set(-0.4, 0.62, 0.06);
  const nameBar = new Mesh(keep(slab(1.1, 0.1, 0.01, 0.05)), glowColor(kit, 0xe6dcff));
  nameBar.position.set(0.15, 0.3, 0.06);
  caseGroup.add(avatar, avatarRing, title, nameBar);
  const badgeGeometry = keep(new CylinderGeometry(0.17, 0.17, 0.06, 6));
  const badgeColors = [AMETHYST, ROSE, GOLD, CYAN, MINT];
  const rand = random(12);
  const badges = badgeColors.map((color, i) => {
    const badge = new Mesh(badgeGeometry, keep(new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, metalness: 0.6, roughness: 0.25 })));
    caseGroup.add(badge);
    return { badge, end: new Vector2(-0.35 + i * 0.42, -0.08), start: new Vector2((rand() * 2 - 1) * 3, (rand() * 2 - 1) * 2.5) };
  });
  const shelf = new Mesh(keep(slab(3, 0.06, 0.4, 0.02)), gold);
  shelf.rotation.x = Math.PI / 2;
  shelf.position.set(0, -1.05, 0.2);
  caseGroup.add(shelf);
  const card = coverCards(kit);
  const showcase = [0, 1, 2].map((i) => {
    const mesh = card(i + 10);
    mesh.scale.setScalar(0.42);
    mesh.position.set(-0.8 + i * 0.8, -0.74, 0.2);
    caseGroup.add(mesh);
    return mesh;
  });
  const pane = new Mesh(
    keep(new PlaneGeometry(W, H)),
    keep(new MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.02, clearcoat: 1, depthWrite: false })),
  );
  pane.position.z = 0.45;
  const sheen = new Mesh(keep(new PlaneGeometry(0.5, H * 1.4)), keep(new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false })));
  sheen.rotation.z = -0.5;
  sheen.position.z = 0.46;
  caseGroup.add(pane, sheen);

  return {
    group,
    key: new Color(0xfff0d8),
    rim: new Color(ROSE),
    place(layout) {
      caseGroup.rotation.y = layout === "tall" ? 0 : -0.25;
      caseGroup.scale.setScalar(layout === "tall" ? 0.82 : 1);
    },
    update({ hold, clock, energy }) {
      badges.forEach(({ badge, start, end }, i) => {
        const k = easeOut(smooth(0.08 + i * 0.07, 0.3 + i * 0.07, hold));
        badge.position.set(lerp(start.x, end.x, k), lerp(start.y, end.y, k), 0.12 + (1 - k) * 1.5);
        badge.rotation.set(Math.PI / 2, (1 - k) * 6 + Math.sin(clock + i) * 0.2 * energy, 0);
        badge.scale.setScalar(Math.max(0.001, k));
      });
      showcase.forEach((mesh, i) => {
        const k = easeBack(smooth(0.5 + i * 0.07, 0.66 + i * 0.07, hold));
        mesh.scale.setScalar(Math.max(0.001, 0.42 * k));
        mesh.rotation.y = Math.sin(clock * 0.7 + i) * 0.12 * energy;
      });
      title.material.opacity = smooth(0.0, 0.12, hold) * 0.6 + 0.4;
      const sweep = smooth(0.82, 1, hold);
      sheen.position.x = lerp(-2.6, 2.6, sweep);
      sheen.material.opacity = Math.sin(sweep * Math.PI) * 0.18;
      avatarRing.rotation.z = clock * 0.4;
    },
  };
};

/* Version History: the chronometer turns back through every commit. */

export const versionHistory: PieceBuilder = (kit) => {
  const { keep } = kit;
  const group = new Group();
  const clock3 = new Group();
  group.add(clock3);
  const brass = metal(kit, 0xc89b5a, 0.3, 0x2a1500);
  const copper = metal(kit, 0xb8693d, 0.35, 0x200a00);
  const dialMap = painted(kit, 1024, (ctx, s) => {
    const c = s / 2;
    const fill = ctx.createRadialGradient(c, c, c * 0.1, c, c, c);
    fill.addColorStop(0, "#2a1d12");
    fill.addColorStop(1, "#120b06");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = "rgba(230,190,120,0.55)";
    ctx.lineWidth = 4;
    for (const r of [0.92, 0.7, 0.3]) {
      ctx.beginPath();
      ctx.arc(c, c, c * r, 0, TAU);
      ctx.stroke();
    }
    const numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
    ctx.fillStyle = "#e6be78";
    ctx.font = "600 70px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    numerals.forEach((numeral, i) => {
      const a = (i / 12) * TAU - Math.PI / 2;
      ctx.fillText(numeral, c + Math.cos(a) * c * 0.8, c + Math.sin(a) * c * 0.8);
    });
  });
  const dial = new Mesh(keep(new CircleGeometry(1.7, 96)), keep(new MeshStandardMaterial({ map: dialMap, emissiveMap: dialMap, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.5 })));
  clock3.add(dial);
  clock3.add(new Mesh(keep(new TorusGeometry(1.75, 0.1, 16, 120)), brass));
  const hand = (length: number, width: number) => {
    const pivot = new Group();
    const blade = new Mesh(keep(slab(width, length, 0.03, width / 2)), brass);
    blade.position.set(0, length / 2 - 0.1, 0.06);
    pivot.add(blade);
    clock3.add(pivot);
    return pivot;
  };
  const minute = hand(1.45, 0.08);
  const hour = hand(1, 0.12);
  const cap = new Mesh(keep(new CylinderGeometry(0.12, 0.12, 0.08, 24)), copper);
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 0.1;
  clock3.add(cap);
  const gears = [
    { r: 0.9, teeth: 16, x: -1.7, y: 1.2, mat: brass, speed: 1 },
    { r: 0.6, teeth: 11, x: -0.55, y: 1.85, mat: copper, speed: -1.5 },
    { r: 1.1, teeth: 20, x: 1.5, y: -1.3, mat: copper, speed: -0.8 },
  ].map(({ r, teeth, x, y, mat, speed }) => {
    const gear = new Mesh(keep(new ExtrudeGeometry(gearShape(r, teeth, 0.12), { depth: 0.08, bevelEnabled: false })), mat);
    gear.position.set(x, y, -0.35);
    clock3.add(gear);
    return { gear, speed };
  });
  const dot = keep(new SphereGeometry(0.04, 10, 8));
  const COMMITS = 64;
  const commits = Array.from({ length: COMMITS }, (_, i) => {
    const material = keep(new MeshBasicMaterial({ color: 0x5a4a3a }));
    const mesh = new Mesh(dot, material);
    const a = Math.PI / 2 - (i / COMMITS) * TAU;
    mesh.position.set(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0);
    clock3.add(mesh);
    return material;
  });
  const demo = new Group();
  demo.add(new Mesh(keep(slab(1.7, 1.2, 0.05, 0.1)), darkGlass(kit, 0x1a120c)));
  const bar = new Mesh(keep(slab(1.7, 0.16, 0.02, 0.06)), keep(new MeshBasicMaterial({ color: 0x3a2a1a })));
  bar.position.set(0, 0.52, 0.04);
  demo.add(bar);
  [0xff6b6b, 0xffc35a, 0x4dd67a].forEach((color, i) => {
    const light = new Mesh(keep(new CircleGeometry(0.035, 12)), glowColor(kit, color));
    light.position.set(-0.7 + i * 0.1, 0.52, 0.06);
    demo.add(light);
  });
  const card = coverCards(kit);
  for (let i = 0; i < 3; i++) {
    const mini = card(i + 4);
    mini.scale.setScalar(0.42);
    mini.position.set(-0.48 + i * 0.48, -0.08, 0.05);
    demo.add(mini);
  }
  group.add(demo);
  const old = new Color(0x5a4a3a);
  const shine = new Color(0xffd28a);

  return {
    group,
    key: new Color(0xffe2b8),
    rim: new Color(0xc89b5a),
    place(layout) {
      const tall = layout === "tall";
      clock3.scale.setScalar(tall ? 0.85 : 1);
      clock3.rotation.y = tall ? 0 : -0.2;
      demo.position.set(tall ? 0.6 : 1.9, tall ? -1.6 : 0.9, 1.1);
    },
    update({ t, hold, clock, energy }) {
      // Hands run backwards: time travel.
      const back = easeInOut(smooth(0.05, 0.75, hold));
      minute.rotation.z = back * TAU * 3 + clock * 0.05 * energy;
      hour.rotation.z = 0.9 + back * TAU * 0.25;
      gears.forEach(({ gear, speed }) => {
        gear.rotation.z = (back * 4 + clock * 0.08 * energy) * speed;
      });
      const reach = back * COMMITS;
      commits.forEach((material, i) => material.color.copy(old).lerp(shine, clamp01(reach - i)));
      const pop = easeBack(smooth(0.72, 0.88, hold)) * smooth(-0.3, 0, t);
      demo.scale.setScalar(Math.max(0.001, pop));
      demo.rotation.set(-0.08, -0.35 + Math.sin(clock * 0.6) * 0.05 * energy, 0.04);
    },
  };
};
