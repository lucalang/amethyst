import type { MotionLevel } from "@/lib/preferences";

/**
 * Finishing touches: what a board does when a row, column or box is complete, and when the whole puzzle is.
 * Everything is drawn from things that happen on paper, stays inside the cells it is about and is over in about a second.
 */
type Unit = { kind: "row" | "col" | "box"; cells: number[] };
type Spot = { x: number; y: number; w: number; h: number; digit: number; text: string; el: HTMLElement | null };

const NS = "http://www.w3.org/2000/svg";
const EASE = "cubic-bezier(0.3, 0.7, 0.3, 1)";

/** Rows, columns and boxes that `cell` completed: full, without a repeat. */
export function finishedUnits(cell: number, side: number, region: number, digitAt: (cell: number) => number): Unit[] {
  const row = Math.floor(cell / side);
  const col = cell % side;
  const top = Math.floor(row / region) * region;
  const left = Math.floor(col / region) * region;
  const run = Array.from({ length: side }, (_, i) => i);
  const units: Unit[] = [
    { kind: "row", cells: run.map((i) => row * side + i) },
    { kind: "col", cells: run.map((i) => i * side + col) },
    { kind: "box", cells: run.map((i) => (top + Math.floor(i / region)) * side + left + (i % region)) },
  ];
  return units.filter((unit) => new Set(unit.cells.map(digitAt).filter(Boolean)).size === side);
}

const boxesOf = (side: number, region: number): Unit[] =>
  Array.from({ length: side }, (_, box) => ({
    kind: "box" as const,
    cells: Array.from({ length: side }, (_, i) => (Math.floor(box / region) * region + Math.floor(i / region)) * side + (box % region) * region + (i % region)),
  }));

/** How long the solved board takes, before the result covers it. */
export const SOLVED_MS = 1900;

export class SudokuFinish {
  private stop: (() => void)[] = [];

  private board!: HTMLElement;
  private layer!: SVGSVGElement;
  private side = 9;
  private region = 3;
  private digitAt: (cell: number) => number = () => 0;

  /** Points at the board as it is now. `layer` covers it exactly; 100 units are the board's width. */
  attach(board: HTMLElement, layer: SVGSVGElement, side: number, region: number, digitAt: (cell: number) => number) {
    Object.assign(this, { board, layer, side, region, digitAt });
    layer.setAttribute("viewBox", "0 0 100 100");
  }

  clear() {
    for (const stop of this.stop.splice(0)) stop();
    this.layer?.replaceChildren();
  }

  /** A unit was completed by the number in `cell`. */
  unit(units: Unit[], cell: number, look: string | undefined, level: MotionLevel) {
    if (level === "off" || !units.length) return;
    const spots = this.spots();
    // A quieter setting gets the plain answer, whatever is equipped.
    const kind = level === "subtle" ? undefined : look;
    units.forEach((unit, i) => this.play(kind, unit, spots, cell, i * 160, level));
  }

  solved(look: string | undefined, level: MotionLevel) {
    if (level === "off") return;
    this.clear();
    const spots = this.spots();
    const boxes = boxesOf(this.side, this.region);
    const pace = 700 / this.side;
    if (level === "subtle" || !look) {
      // Every 1, then every 2, up to the last number.
      spots.forEach((spot) => this.nod(spot, (spot.digit - 1) * ((SOLVED_MS - 500) / this.side), 1.26));
    } else if (look === "red-pen") this.grade();
    else if (look === "tea-ring") {
      this.ring(35, 40, 23, 0, 1);
      this.ring(66, 57, 23, 260, 0.85);
      this.ring(44, 72, 23, 520, 0.7);
    } else if (look === "abacus") Array.from({ length: this.side }, (_, r) => this.play(look, { kind: "row", cells: Array.from({ length: this.side }, (_, i) => r * this.side + i) }, spots, 0, r * pace, level));
    else if (look === "carriage") Array.from({ length: this.side }, (_, r) => this.carriage(Array.from({ length: this.side }, (_, i) => spots[r * this.side + i]), "row", r * pace * 1.3, 0.35));
    else boxes.forEach((unit, i) => this.play(look, unit, spots, unit.cells[0], i * pace, level));
  }

  private play(look: string | undefined, unit: Unit, spots: Spot[], cell: number, delay: number, level: MotionLevel) {
    const own = unit.cells.map((c) => spots[c]);
    const inOrder = [...own].sort((a, b) => a.digit - b.digit);
    if (look === "red-pen") this.redPen(own, unit.kind, delay);
    else if (look === "dots") this.dots(inOrder, delay);
    else if (look === "abacus") this.abacus(own, unit.kind, delay);
    else if (look === "carriage") this.carriage(own, unit.kind, delay, 1);
    else if (look === "carbon") this.carbon(own, delay);
    else if (look === "tea-ring") {
      const at = unit.kind === "box" ? this.middle(own) : spots[cell];
      this.ring(at.x, at.y, unit.kind === "box" ? 12.5 : 7.5, delay, 1);
    } else inOrder.forEach((spot, i) => this.nod(spot, delay + i * (620 / this.side), level === "subtle" ? 1.12 : 1.3));
  }

  /** Where every cell sits, in layer units. */
  private spots(): Spot[] {
    const area = this.layer.getBoundingClientRect();
    const k = 100 / (area.width || 1);
    return Array.from(this.board.querySelectorAll<HTMLElement>(".sdk-cell"), (cell, i) => {
      const r = cell.getBoundingClientRect();
      const el = cell.querySelector<HTMLElement>(".sdk-digit");
      return { x: (r.left + r.width / 2 - area.left) * k, y: (r.top + r.height / 2 - area.top) * k, w: r.width * k, h: r.height * k, digit: this.digitAt(i), text: el?.textContent ?? "", el };
    });
  }

  private middle(spots: Spot[]) {
    const n = spots.length;
    return { x: spots.reduce((sum, s) => sum + s.x, 0) / n, y: spots.reduce((sum, s) => sum + s.y, 0) / n };
  }

  private bounds(spots: Spot[]) {
    const left = Math.min(...spots.map((s) => s.x - s.w / 2));
    const top = Math.min(...spots.map((s) => s.y - s.h / 2));
    return { left, top, width: Math.max(...spots.map((s) => s.x + s.w / 2)) - left, height: Math.max(...spots.map((s) => s.y + s.h / 2)) - top };
  }

  private add<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>, parent: SVGElement = this.layer) {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    parent.append(node);
    return node;
  }

  /** Runs an animation; `last` removes the mark when it ends. */
  private run(el: Element, frames: Keyframe[], duration: number, delay = 0, last = false, easing = EASE) {
    const animation = el.animate(frames, { duration, delay, easing, fill: last || el.namespaceURI === NS ? "both" : "none" });
    const stop = () => animation.cancel();
    this.stop.push(stop);
    animation.onfinish = () => {
      if (!last) return;
      this.stop = this.stop.filter((other) => other !== stop);
      el.remove();
    };
  }

  /** Draws a line along its length. */
  private draw(path: SVGPathElement, duration: number, delay: number, easing = "ease-in-out") {
    const length = path.getTotalLength() + 0.5;
    path.style.strokeDasharray = `${length} ${length}`;
    this.run(path, [{ strokeDashoffset: length }, { strokeDashoffset: 0 }], duration, delay, false, easing);
  }

  private group(delay: number, hold: number, fade = 420) {
    const group = this.add("g", { "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" });
    this.run(group, [{ opacity: 1 }, { opacity: 1, offset: hold / (hold + fade) }, { opacity: 0 }], hold + fade, delay, true, "linear");
    return group;
  }

  /** In Order: the numbers answer one after another, 1 first. */
  private nod({ el }: Spot, delay: number, size: number) {
    if (!el) return;
    this.run(el, [{ transform: "none" }, { transform: `translateY(-7%) scale(${size})`, offset: 0.35 }, { transform: "none" }], 380, delay);
  }

  /** Red Pen: a teacher ticks the row off, or circles the box. */
  private redPen(spots: Spot[], kind: Unit["kind"], delay: number) {
    const b = this.bounds(spots);
    const pen = this.group(delay, 900);
    pen.setAttribute("stroke", "#d3222a");
    const wob = (n: number) => (Math.random() - 0.5) * n;
    let d = "";
    let tick: [number, number, number];
    if (kind === "box") {
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      const turn = 18;
      for (let i = 0; i <= 26; i += 1) {
        const t = -2.2 + (i / turn) * Math.PI * 2;
        const grow = 0.47 + i * 0.0016;
        d += `${i ? "L" : "M"}${(cx + Math.cos(t) * b.width * grow + wob(0.4)).toFixed(2)} ${(cy + Math.sin(t) * b.height * grow + wob(0.4)).toFixed(2)}`;
      }
      tick = [b.left + b.width - 3.4, b.top + b.height - 2.4, 1];
    } else if (kind === "row") {
      const y = b.top + b.height - 1.1;
      d = `M${b.left + 1.5} ${y + wob(0.6)}C${b.left + b.width * 0.3} ${y - 1.3} ${b.left + b.width * 0.65} ${y + 0.9} ${b.left + b.width - 5.5} ${y - 0.5}`;
      tick = [b.left + b.width - 3, y - 1, 0.9];
    } else {
      const x = b.left + b.width - 1;
      d = `M${x + wob(0.6)} ${b.top + 1.5}C${x - 1.3} ${b.top + b.height * 0.3} ${x + 0.9} ${b.top + b.height * 0.65} ${x - 0.5} ${b.top + b.height - 6}`;
      tick = [x - 0.6, b.top + b.height - 2.6, 0.9];
    }
    this.draw(this.add("path", { d: smooth(d), "stroke-width": 0.62, opacity: 0.9 }, pen), 430, delay);
    const [x, y, k] = tick;
    this.draw(this.add("path", { d: `M${x - 2.4 * k} ${y - 1.6 * k}Q${x - 1.4 * k} ${y - 0.6 * k} ${x - 0.9 * k} ${y + 0.7 * k}Q${x + 0.6 * k} ${y - 3 * k} ${x + 3 * k} ${y - 5 * k}`, "stroke-width": 0.85 }, pen), 200, delay + 460, "ease-out");
  }

  /** The solved sheet comes back with its mark. */
  private grade() {
    const pen = this.group(0, SOLVED_MS - 420, 420);
    pen.setAttribute("stroke", "#d3222a");
    pen.setAttribute("transform", "rotate(-7 50 50)");
    const loop = this.add("path", { d: "M22 38C32 16 78 14 84 42C90 72 62 86 40 80C16 73 12 50 27 32", "stroke-width": 1.1, opacity: 0.92 }, pen);
    this.draw(loop, 560, 0);
    const strokes: [string, number, number][] = [
      ["M31 67Q38 48 44 31Q50 48 56 66", 260, 520],
      ["M36 54Q44 51 52 52", 130, 790],
      ["M61 45Q67 44 73 44", 120, 930],
      ["M67 38Q67 44 67 51", 120, 1050],
    ];
    for (const [d, time, delay] of strokes) this.draw(this.add("path", { d, "stroke-width": 1.9 }, pen), time, delay);
  }

  /** Join the Dots: a pencil line runs from 1 to 2 to 3, the way the numbers lie. */
  private dots(spots: Spot[], delay: number) {
    const pencil = this.group(delay, 1150, 480);
    pencil.style.color = "var(--sdk-ring)";
    pencil.setAttribute("stroke", "currentColor");
    const straight = new Set(spots.map((s) => Math.round(s.y))).size === 1 ? "row" : new Set(spots.map((s) => Math.round(s.x))).size === 1 ? "col" : "box";
    const points = spots.map((s) => ({ x: s.x + (straight === "col" ? s.w * 0.36 : 0), y: s.y + (straight === "row" ? s.h * 0.38 : straight === "box" ? s.h * 0.36 : 0) }));
    let d = `M${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1];
      const b = points[i];
      // Along a line the hops arch over each other instead of running back and forth on one stroke.
      const lift = straight === "box" ? 0 : Math.min(6.5, 2 + Math.hypot(b.x - a.x, b.y - a.y) * 0.12) * (i % 2 ? 1 : 0.6);
      d += `Q${(a.x + b.x) / 2 + (straight === "col" ? -lift : 0)} ${(a.y + b.y) / 2 - (straight === "row" ? lift : 0)} ${b.x} ${b.y}`;
    }
    const time = 860;
    this.draw(this.add("path", { d, "stroke-width": 0.42, opacity: 0.9 }, pencil), time, delay + 60, "linear");
    points.forEach((p, i) => {
      const dot = this.add("circle", { cx: p.x, cy: p.y, r: i ? 0.72 : 1, fill: "currentColor", stroke: "none" }, pencil);
      dot.style.transformBox = "fill-box";
      dot.style.transformOrigin = "center";
      this.run(dot, [{ transform: "scale(0)" }, { transform: "scale(1.5)", offset: 0.6 }, { transform: "scale(1)" }], 200, delay + 60 + (time * i) / (points.length - 1));
    });
  }

  /** Abacus: a rod across each line, and a bead for every number slides home. */
  private abacus(spots: Spot[], kind: Unit["kind"], delay: number) {
    const lines = new Map<number, Spot[]>();
    for (const spot of spots) {
      const key = Math.round(kind === "col" ? spot.x : spot.y);
      lines.set(key, [...(lines.get(key) ?? []), spot]);
    }
    const down = kind === "col";
    let index = 0;
    for (const line of lines.values()) {
      const b = this.bounds(line);
      const start = delay + index * 110;
      const frame = this.group(start, 1050, 360);
      const at = down ? b.left + b.width - 1.1 : b.top + b.height - 1.1;
      const from = down ? b.top : b.left;
      const length = down ? b.height : b.width;
      const place = (along: number, across: number) => (down ? [across, along] : [along, across]);
      const [x1, y1] = place(from + 0.5, at);
      const [x2, y2] = place(from + length - 0.5, at);
      this.add("line", { x1, y1: y1 + 0.18, x2, y2: y2 + 0.18, stroke: "#5b3a12", "stroke-width": 0.42 }, frame);
      this.add("line", { x1, y1, x2, y2, stroke: "#e2b65a", "stroke-width": 0.3 }, frame);
      const r = Math.min(1.35, line[0].w * 0.15);
      [...line].reverse().forEach((spot, i) => {
        const [cx, cy] = down ? [at, spot.y] : [spot.x, at];
        const bead = this.add("g", {}, frame);
        const own = index % 2 ? ["#7c2d18", "#b5532e"] : ["#8f3f1c", "#c7683a"];
        this.add("ellipse", { cx, cy, rx: down ? r * 1.25 : r * 0.86, ry: down ? r * 0.86 : r * 1.25, fill: own[0] }, bead);
        this.add("ellipse", { cx: cx - 0.1, cy: cy - 0.14, rx: (down ? r * 1.25 : r * 0.86) * 0.8, ry: (down ? r * 0.86 : r * 1.25) * 0.76, fill: own[1] }, bead);
        this.add("ellipse", { cx: cx - r * 0.24, cy: cy - r * 0.5, rx: r * 0.26, ry: r * 0.2, fill: "#ffe2c0", opacity: 0.85 }, bead);
        const away = -((down ? spot.y : spot.x) - from + r);
        const move = (n: number) => (down ? `translateY(${n}px)` : `translateX(${n}px)`);
        this.run(bead, [{ transform: move(away), opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: move(0.5), offset: 0.8 }, { transform: move(0), opacity: 1 }], 380, start + i * (420 / line.length), false, "cubic-bezier(0.5, 0, 0.7, 1)");
      });
      index += 1;
    }
  }

  /** Carriage Return: the line is typed over once more, pushed aside, and returns with a knock. */
  private carriage(spots: Spot[], kind: Unit["kind"], delay: number, amount: number) {
    const step = 42 * (9 / this.side);
    const typed = spots.length * step;
    const total = typed + 420;
    const axis = kind === "col" ? "Y" : "X";
    spots.forEach(({ el }, i) => {
      if (!el) return;
      const hit = (i * step) / total;
      const at = (n: number) => `translate${axis}(${-n * 46 * amount}%)`;
      this.run(
        el,
        [
          { transform: at(0), offset: 0 },
          { transform: at(hit * 0.8), offset: hit },
          { transform: `${at(hit)} translateY(9%) scale(0.86)`, offset: hit + 0.03 },
          { transform: at(hit + 0.08), offset: Math.min(hit + 0.1, typed / total) },
          { transform: at(1), offset: typed / total },
          { transform: at(-0.28), offset: typed / total + 0.17 },
          { transform: at(0.08), offset: typed / total + 0.24 },
          { transform: at(0), offset: 1 },
        ],
        total,
        delay,
        false,
        "linear",
      );
    });
  }

  /** Carbon Copy: the sheet underneath is pulled away, and a blue copy goes with it. */
  private carbon(spots: Spot[], delay: number) {
    const b = this.bounds(spots);
    const sheet = this.add("g", {});
    this.add("rect", { x: b.left, y: b.top, width: b.width, height: b.height, rx: 0.5, fill: "#2b3f9e", opacity: 0.17 }, sheet);
    for (const spot of spots) {
      if (!spot.el) continue;
      const style = getComputedStyle(spot.el);
      const size = (parseFloat(style.fontSize) * 100) / (this.layer.getBoundingClientRect().width || 1);
      const copy = this.add("text", { x: spot.x, y: spot.y, "text-anchor": "middle", "dominant-baseline": "central", fill: "#2b46c4", "font-size": size }, sheet);
      copy.style.fontFamily = style.fontFamily;
      copy.style.fontWeight = style.fontWeight;
      copy.textContent = spot.text;
    }
    sheet.style.transformBox = "fill-box";
    sheet.style.transformOrigin = "0 100%";
    this.run(
      sheet,
      [
        { transform: "none", opacity: 0 },
        { transform: "translate(0.35px, 0.4px)", opacity: 0.85, offset: 0.16 },
        { transform: "translate(1.1px, 1.2px)", opacity: 0.8, offset: 0.5 },
        { transform: "translate(3.4px, 4.2px) rotate(1.6deg)", opacity: 0 },
      ],
      1150,
      delay,
      true,
      "ease-in-out",
    );
  }

  /** Tea Break: somebody put a cup down here. The ring dries and is gone. */
  private ring(x: number, y: number, r: number, delay: number, strength: number) {
    const stain = this.add("g", { fill: "none", stroke: "#8a4b16" });
    const wave = Math.random() * 6;
    const loop = (radius: number, wobble: number) => {
      let d = "";
      for (let i = 0; i <= 60; i += 1) {
        const t = (i / 60) * Math.PI * 2;
        const q = radius + (Math.sin(t * 3 + wave) * 0.2 + Math.sin(t * 7 + wave * 2) * 0.16) * wobble;
        d += `${i ? "L" : "M"}${(x + Math.cos(t) * q).toFixed(2)} ${(y + Math.sin(t) * q).toFixed(2)}`;
      }
      return `${d}Z`;
    };
    const k = r / 12.5;
    this.add("path", { d: loop(r, 0.35 * k), "stroke-width": 1.5 * k, opacity: 0.2 * strength }, stain);
    this.add("path", { d: loop(r + 0.72 * k, 0.4 * k), "stroke-width": 0.32 * k, opacity: 0.55 * strength }, stain);
    this.add("path", { d: loop(r - 0.7 * k, 0.5 * k), "stroke-width": 0.2 * k, opacity: 0.4 * strength }, stain);
    // The heavy side, where the cup was tipped, and a few drops.
    const lean = wave;
    this.add("path", { d: `M${x + Math.cos(lean) * r} ${y + Math.sin(lean) * r}A${r} ${r} 0 0 1 ${x + Math.cos(lean + 1.5) * r} ${y + Math.sin(lean + 1.5) * r}`, "stroke-width": 1.7 * k, "stroke-linecap": "round", opacity: 0.2 * strength }, stain);
    for (let i = 0; i < 3; i += 1) {
      const t = lean + 0.5 + i * 0.35;
      this.add("circle", { cx: x + Math.cos(t) * (r + (2.2 + i * 0.9) * k), cy: y + Math.sin(t) * (r + (2.2 + i * 0.9) * k), r: (0.6 - i * 0.14) * k, fill: "#8a4b16", stroke: "#6d3609", "stroke-width": 0.14 * k, opacity: 0.35 * strength }, stain);
    }
    stain.style.transformOrigin = `${x}px ${y}px`;
    this.run(stain, [{ opacity: 0, transform: "scale(1.05)" }, { opacity: 1, transform: "none", offset: 0.14 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], 1400, delay, true, "ease-out");
  }
}

/** Rounds a path of straight steps into one stroke. */
function smooth(d: string) {
  if (d.includes("C")) return d;
  const p = d.split(/[ML]/).filter(Boolean).map((pair) => pair.split(" ").map(Number));
  let out = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i += 1) out += `Q${p[i][0]} ${p[i][1]} ${(p[i][0] + p[i + 1][0]) / 2} ${(p[i][1] + p[i + 1][1]) / 2}`;
  return out;
}
