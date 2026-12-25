import type { Direction } from "./logic-2048";

/**
 * How the 2048 board feels: pieces thrown by a merge, the lift of a new biggest tile, the 2048 finale and tiles
 * that follow the finger. Only looks: the game's rules and state never depend on it. Colors are read from the
 * tile itself (`--tile`), so every tile set gets fitting ones.
 */

type Shape = "square" | "ring" | "star" | "drop" | "wave" | "beam" | "paper" | "streak" | "ember" | "puff" | "bubble" | "slice";
type Piece = {
  shape: Shape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Pull downwards (up when negative), in pixels per second squared. */
  fall: number;
  /** How quickly the air slows it. */
  drag: number;
  turn: number;
  spin: number;
  size: number;
  color: string;
  /** Below 0 it still waits. */
  age: number;
  life: number;
  /** Rings and waves: how far they grow. Others: a personal number from 0 to 1. */
  grow: number;
};
type Rays = { x: number; y: number; start: number };

/** The finale lasts this long before its result may appear. */
export const FINALE_MS = 2650;
/** All tiles have locked (see `g2048-lock`) by then. */
export const LOCK_MS = 1250;
const RAYS_MS = 2300;
/** The canvas reaches this far past the board on every side, as a share of its width. */
const BLEED = 0.25;

/** 0 for a 4 up to 1 for 2048 and beyond. */
export const powerOf = (value: number) => Math.min(1, Math.max(0, (Math.log2(value) - 2) / 9));

const faceOf = (tile: Element) => tile.querySelector<HTMLElement>(".g2048-face");

export class Feel2048 {
  private pieces: Piece[] = [];
  private rays: Rays | null = null;
  private raf = 0;
  private last = 0;
  private timers: number[] = [];
  private lifted: HTMLElement | null = null;

  constructor(
    private board: HTMLElement,
    private canvas: HTMLCanvasElement,
  ) {}

  /** Stops everything at once: a new round, another board or leaving. */
  clear() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.pieces = [];
    this.rays = null;
    this.drop();
    this.canvas.getContext("2d")?.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const animation of this.board.querySelector(".g2048-dim")?.getAnimations() ?? []) animation.cancel();
  }

  private later(run: () => void, ms: number) {
    this.timers.push(window.setTimeout(run, ms));
  }

  private lift(tile: HTMLElement) {
    this.drop();
    tile.style.zIndex = "5";
    this.lifted = tile;
  }

  private drop() {
    if (this.lifted) this.lifted.style.zIndex = "";
    this.lifted = null;
  }

  tile(id: number) {
    return this.board.querySelector<HTMLElement>(`[data-id="${id}"]`);
  }

  /** Tile centre and half its width, in canvas pixels. */
  private place(tile: HTMLElement) {
    const width = this.board.clientWidth;
    const n = Number(getComputedStyle(this.board).getPropertyValue("--n")) || 4;
    const gap = (0.12 * width) / (n + 1);
    const cell = (0.88 * width) / n;
    const at = (name: string) => gap + Number(tile.style.getPropertyValue(name)) * (cell + gap) + cell / 2 + width * BLEED;
    return { x: at("--c"), y: at("--r"), half: cell / 2 };
  }

  /**
   * What a merge throws: more and further for bigger numbers. `effect` is the equipped merge effect; the standard one
   * is flat squares in the tile's color. The tile's own movement (jelly, spin, stamp, glitch) is CSS.
   */
  burst(tile: HTMLElement, power: number, merges = 1, effect?: string) {
    const { x, y, half } = this.place(tile);
    const color = getComputedStyle(tile).getPropertyValue("--tile").trim() || "#fff";
    const crowd = merges > 3 ? 0.5 : 1;
    const many = (small: number, big: number) => Math.max(1, Math.round((small + (big - small) * power) * crowd));
    const any = (from: number, to: number) => from + Math.random() * (to - from);
    const put = (shape: Shape, more: Partial<Piece>) => {
      this.pieces.push({ shape, x, y, vx: 0, vy: 0, fall: 0, drag: 3.2, turn: 0, spin: 0, size: half * 0.1, color, age: 0, life: 0.5, grow: Math.random(), ...more });
    };
    /** Starts a piece on the tile's edge, flying outward. */
    const outward = (shape: Shape, index: number, count: number, speed: number, more: Partial<Piece>) => {
      const angle = ((index + Math.random() * 0.8) / count) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const edge = half / Math.max(Math.abs(cos), Math.abs(sin));
      put(shape, { x: x + cos * edge, y: y + sin * edge, vx: cos * speed * half, vy: sin * speed * half, turn: angle, ...more });
    };
    const each = (count: number, make: (index: number, count: number) => void) => {
      for (let i = 0; i < count; i += 1) make(i, count);
    };

    switch (effect) {
      case "sparkle":
        each(many(6, 20), (i, n) => outward("star", i, n, any(0.6, 2.6 + power * 1.6), { size: half * any(0.16, 0.42) * (0.8 + power * 0.5), color: i % 3 ? "#fff6cf" : "#ffd35c", age: -Math.random() * 0.16, life: any(0.45, 0.85), turn: 0 }));
        break;
      case "jelly":
        each(many(4, 12), (i, n) => outward("drop", i, n, any(1.6, 3.4) + power, { size: half * any(0.08, 0.17), fall: half * 16, drag: 1.2, life: any(0.45, 0.75) }));
        break;
      case "shockwave":
        each(power > 0.5 ? 3 : 2, (i) => put("wave", { size: half, grow: 0.9 + power * 1.3, age: -i * 0.09, life: 0.42 + power * 0.2, color: i ? color : "#fff" }));
        this.push(tile, 0.05 + power * 0.09);
        break;
      case "flash":
        each(many(7, 14), (i, n) => put("beam", { turn: (i / n) * Math.PI * 2 + 0.3, spin: 0.7, size: half * (2.1 + power * 1.8), grow: half, color: `hsl(${Math.round((i / n) * 360)} 95% 62%)`, life: 0.6 + power * 0.2 }));
        break;
      case "confetti":
        each(many(12, 46), (i, n) => {
          const colors = ["#ff4d6d", "#ffd23f", "#23c9a9", "#5e60ce", "#ff9f1c", "#f7f3ff"];
          outward(i % 4 ? "paper" : "streak", i, n, any(2, 4.6) + power * 1.6, { size: half * any(0.09, 0.17), color: colors[i % colors.length], fall: half * 9, drag: 2.6, spin: any(-9, 9), life: any(0.8, 1.25) });
        });
        break;
      case "spin":
        each(many(5, 9), (i, n) => put("streak", { size: half * (1.12 + (i / n) * 0.42), turn: (i / n) * Math.PI * 2 + Math.random(), spin: 11, life: any(0.38, 0.6), color: i % 2 ? "#ffffff" : color, grow: -1 }));
        break;
      case "embers":
        // They leave from the upper rim, so the number stays free.
        put("puff", { y: y - half * 1.05, size: half * 0.9, color: "255 120 30", life: 0.6, vy: -half * 0.5 });
        each(many(12, 40), () => put("ember", { x: x + any(-1, 1) * half, y: y - any(0.55, 1.1) * half, vx: any(-0.7, 0.7) * half, vy: -any(1.2, 3.6) * half, fall: -half * 1.5, drag: 0.7, size: half * any(0.03, 0.085), age: -Math.random() * 0.2, life: any(0.6, 1.25) }));
        break;
      case "stamp":
        // The tile lands about 280 ms in (see g2048-stamp).
        each(many(12, 26), (i, n) => outward("puff", i, n, any(1.6, 2.8) + power, { size: half * any(0.24, 0.5), color: "222 210 192", age: -0.28, life: any(0.4, 0.7), drag: 4.5 }));
        put("wave", { size: half, grow: 0.3 + power * 0.4, age: -0.28, life: 0.25, color: "#efe4d0" });
        break;
      case "bubble":
        put("bubble", { size: half * 1.42, life: 0.44, grow: 1 });
        each(many(10, 24), (i, n) => outward("bubble", i, n, any(1.2, 3.2) + power, { size: half * any(0.05, 0.15), age: -0.42, life: any(0.35, 0.7), fall: half * 2, grow: 0 }));
        break;
      case "glitch":
        each(many(9, 20), (i) => put("slice", { y: y + any(-1, 1) * half, x: x + any(-0.35, 0.35) * half, size: half * any(0.5, 1.15), color: ["#ff2a5f", "#1fe0ff", "#f4f4ff"][i % 3], age: -Math.random() * 0.22, life: any(0.07, 0.2), spin: any(0.03, 0.14) }));
        break;
      default:
        if (power > 0) put("ring", { size: half, life: 0.28 + power * 0.22, grow: 0.25 + power * 0.9 });
        each(Math.round((3 + power * power * 26) * crowd), (i, n) =>
          outward("square", i, n, any(2.2, 6.2) * (0.55 + power), { turn: Math.random() * 6, spin: any(-7, 7), size: half * any(0.08, 0.25) * (0.8 + power * 0.6), life: any(0.32, 0.67) + power * 0.25 }),
        );
    }
    this.start();
  }

  /** The shockwave shoves the tiles around it; they swing straight back. */
  private push(tile: HTMLElement, strength: number) {
    const at = (el: HTMLElement, name: string) => Number(el.style.getPropertyValue(name));
    for (const other of this.board.querySelectorAll<HTMLElement>(".g2048-tile:not(.is-consumed)")) {
      if (other === tile) continue;
      const dx = at(other, "--c") - at(tile, "--c");
      const dy = at(other, "--r") - at(tile, "--r");
      const away = Math.hypot(dx, dy);
      if (!away || away > 2.3) continue;
      const by = (strength / away ** 1.5) * 100;
      faceOf(other)?.animate([{ translate: "0 0" }, { translate: `${((dx / away) * by).toFixed(1)}% ${((dy / away) * by).toFixed(1)}%`, easing: "ease-in-out" }, { translate: "0 0" }], { duration: 300, delay: away * 45, easing: "ease-out" });
    }
  }

  /** The first tile of a new highest value rises out of the board for a moment. Play goes on underneath. */
  moment(tile: HTMLElement, step: number) {
    this.lift(tile);
    this.board.querySelector(".g2048-dim")?.animate([{ opacity: 0 }, { opacity: 0.42, offset: 0.25 }, { opacity: 0.42, offset: 0.6 }, { opacity: 0 }], { duration: 720, delay: 90 });
    faceOf(tile)?.animate(
      [
        { scale: "1", translate: "0 0" },
        { scale: "1.26", translate: "0 -4%", offset: 0.3, easing: "ease-in-out" },
        { scale: "1.26", translate: "0 -4%", offset: 0.6, easing: "cubic-bezier(.6,0,.9,.5)" },
        { scale: "0.97", translate: "0 0", offset: 0.86 },
        { scale: "1", translate: "0 0" },
      ],
      { duration: 760, delay: 90, easing: "ease-out" },
    );
    this.later(() => {
      const mark = this.board.parentElement?.querySelector(`.g2048-row [data-reach="${step}"] .g2048-face`);
      mark?.animate([{ scale: "1" }, { scale: "1.3" }, { scale: "1" }], { duration: 450, easing: "ease-out" });
    }, 300);
    this.later(() => this.drop(), 880);
  }

  /** 2048: the tile rises in turning rays while the others hop outward from it, then it lands. */
  finale(tile: HTMLElement, onLand: () => void) {
    this.lift(tile);
    const { x, y } = this.place(tile);
    this.rays = { x, y, start: performance.now() };
    this.board.querySelector(".g2048-dim")?.animate([{ opacity: 0 }, { opacity: 0.6, offset: 0.15 }, { opacity: 0.6, offset: 0.85 }, { opacity: 0 }], { duration: 2400 });
    faceOf(tile)?.animate(
      [
        { scale: "1", translate: "0 0" },
        { scale: "1.5", translate: "0 -5%", offset: 0.22, easing: "ease-in-out" },
        { scale: "1.56", translate: "0 -7%", offset: 0.78, easing: "cubic-bezier(.6,0,.9,.4)" },
        { scale: "0.96", translate: "0 0", offset: 0.93 },
        { scale: "1", translate: "0 0" },
      ],
      { duration: RAYS_MS, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
    const at = (el: HTMLElement, name: string) => Number(el.style.getPropertyValue(name));
    for (const other of this.board.querySelectorAll<HTMLElement>(".g2048-tile:not(.is-consumed)")) {
      if (other === tile) continue;
      const away = Math.hypot(at(other, "--r") - at(tile, "--r"), at(other, "--c") - at(tile, "--c"));
      faceOf(other)?.animate(
        [{ translate: "0 0", filter: "brightness(1)" }, { translate: "0 -14%", filter: "brightness(1.5)" }, { translate: "0 0", filter: "brightness(1)" }],
        { duration: 420, delay: 180 + away * 130, easing: "ease-in-out" },
      );
    }
    for (let i = 0; i < 4; i += 1) this.later(() => this.burst(tile, 1), 250 + i * 380);
    this.later(() => {
      this.burst(tile, 1);
      onLand();
    }, 2140);
    this.later(() => this.drop(), 2420);
    this.start();
  }

  private start() {
    if (this.raf) return;
    const size = this.canvas.clientWidth;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(size * dpr)) this.canvas.width = this.canvas.height = Math.round(size * dpr);
    this.canvas.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    const size = this.canvas.clientWidth;
    const dt = Math.min(0.033, Math.max(0, now - this.last) / 1000);
    this.last = now;
    ctx.clearRect(0, 0, size, size);
    if (this.rays) this.drawRays(ctx, size, now, this.rays);
    this.pieces = this.pieces.filter((piece) => (piece.age += dt) < piece.life);
    for (const piece of this.pieces) {
      if (piece.age < 0) continue;
      const slow = Math.exp(-piece.drag * dt);
      piece.vx *= slow;
      piece.vy = piece.vy * slow + piece.fall * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.turn += piece.spin * dt;
      drawPiece(ctx, piece);
    }
    ctx.globalAlpha = 1;
    if (this.pieces.length || this.rays) this.raf = requestAnimationFrame(this.frame);
  };

  private drawRays(ctx: CanvasRenderingContext2D, size: number, now: number, rays: Rays) {
    const t = Math.max(0, (now - rays.start) / RAYS_MS);
    if (t >= 1) {
      this.rays = null;
      return;
    }
    const strength = Math.sin(t * Math.PI) ** 0.6;
    const reach = size * 0.5;
    const glow = ctx.createRadialGradient(rays.x, rays.y, size * 0.04, rays.x, rays.y, reach);
    glow.addColorStop(0, `rgb(255 227 122 / ${(0.5 * strength).toFixed(3)})`);
    glow.addColorStop(1, "rgb(255 227 122 / 0)");
    ctx.fillStyle = glow;
    for (let i = 0; i < 9; i += 1) {
      const middle = (i / 9) * Math.PI * 2 + t * 0.7;
      const half = 0.1 + 0.07 * Math.sin(i * 2.4);
      ctx.beginPath();
      ctx.moveTo(rays.x, rays.y);
      ctx.arc(rays.x, rays.y, reach, middle - half, middle + half);
      ctx.fill();
    }
  }
}

/** Draws one piece at its present age. */
function drawPiece(ctx: CanvasRenderingContext2D, piece: Piece) {
  const t = piece.age / piece.life;
  const { x, y, size } = piece;
  ctx.fillStyle = piece.color;
  ctx.strokeStyle = piece.color;
  ctx.lineCap = "round";
  ctx.globalAlpha = Math.min(1, (1 - t) * 2);
  switch (piece.shape) {
    case "ring":
    case "wave": {
      const wave = piece.shape === "wave";
      const half = size * (1 + piece.grow * (1 - (1 - t) ** 3));
      ctx.globalAlpha = (wave ? 0.95 : 0.75) * (1 - t);
      ctx.lineWidth = size * (wave ? 0.13 : 0.16) * (1 - t * 0.7);
      ctx.beginPath();
      ctx.roundRect(x - half, y - half, half * 2, half * 2, half * 0.2);
      ctx.stroke();
      if (!wave) return;
      // A soft edge just inside the front makes it read as pressure, not as a frame.
      ctx.globalAlpha *= 0.25;
      ctx.lineWidth *= 3.4;
      ctx.stroke();
      return;
    }
    case "star": {
      // Twinkles in and out: a long thin cross with a hot middle.
      const reach = size * Math.sin(Math.min(1, t * 1.05) * Math.PI);
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const far = i % 2 ? reach * 0.14 : reach * (i % 4 ? 0.72 : 1);
        ctx.lineTo(x + Math.sin((i * Math.PI) / 4) * far, y - Math.cos((i * Math.PI) / 4) * far);
      }
      ctx.fill();
      return;
    }
    case "drop": {
      // Stretched along its flight, with a wet highlight.
      const angle = Math.atan2(piece.vy, piece.vx);
      const long = 1 + Math.min(0.7, Math.hypot(piece.vx, piece.vy) / (size * 60));
      const r = size * (1 - t * 0.4);
      ctx.beginPath();
      ctx.ellipse(x, y, r * long, r / long, angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgb(255 255 255 / 0.6)";
      ctx.beginPath();
      ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case "beam": {
      // Light leaves from the tile's edge (`grow` is half its width), never across the number.
      const cos = Math.cos(piece.turn);
      const sin = Math.sin(piece.turn);
      const edge = piece.grow / Math.max(Math.abs(cos), Math.abs(sin));
      const reach = edge + (size - piece.grow) * (0.2 + 0.8 * (1 - (1 - t) ** 3));
      const half = 0.13 * (1 - t * 0.6);
      const light = ctx.createRadialGradient(x, y, edge * 0.96, x, y, reach);
      light.addColorStop(0, "rgb(255 255 255 / 0.9)");
      light.addColorStop(0.32, piece.color);
      light.addColorStop(1, "rgb(255 255 255 / 0)");
      ctx.globalAlpha = 0.8 * Math.sin(Math.min(1, t * 1.1 + 0.12) * Math.PI) ** 0.8 || 0;
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(x, y, edge, piece.turn + half, piece.turn - half, true);
      ctx.arc(x, y, reach, piece.turn - half, piece.turn + half);
      ctx.fill();
      return;
    }
    case "streak": {
      if (piece.grow < 0) {
        // Speed lines circling the flipping tile.
        ctx.globalAlpha = 0.85 * (1 - t);
        ctx.lineWidth = size * 0.045;
        ctx.beginPath();
        ctx.ellipse(x, y, size, size * 0.86, 0, piece.turn, piece.turn + 0.75 * (1 - t) + 0.1);
        ctx.stroke();
        return;
      }
      // A curl of streamer.
      ctx.lineWidth = size * 0.42;
      ctx.beginPath();
      for (let i = 0; i <= 8; i += 1) {
        const along = (i / 8 - 0.5) * size * 5;
        const wave = Math.sin(i * 1.1 + piece.age * 14) * size * 0.8;
        ctx.lineTo(x + Math.cos(piece.turn) * along - Math.sin(piece.turn) * wave, y + Math.sin(piece.turn) * along + Math.cos(piece.turn) * wave);
      }
      ctx.stroke();
      return;
    }
    case "paper": {
      // Tumbles: its width narrows as it turns away, and its back is darker.
      const face = Math.cos(piece.age * (9 + piece.grow * 9) + piece.grow * 6);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(piece.turn);
      ctx.fillRect(-size * Math.abs(face), -size * 0.62, size * 2 * Math.abs(face), size * 1.24);
      if (face < 0) {
        ctx.fillStyle = "rgb(0 0 0 / 0.25)";
        ctx.fillRect(size * face, -size * 0.62, -size * 2 * face, size * 1.24);
      }
      ctx.restore();
      return;
    }
    case "ember": {
      // Cools from yellow to dark red as it rises and sways.
      const sway = Math.sin(piece.age * 9 + piece.grow * 6) * size * 1.6;
      const heat = t < 0.35 ? "#ffe08a" : t < 0.7 ? "#ff8a2b" : "#c5341a";
      ctx.globalAlpha *= 0.25;
      ctx.fillStyle = "#ff7a1f";
      ctx.beginPath();
      ctx.arc(x + sway, y, size * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(1, (1 - t) * 2);
      ctx.fillStyle = heat;
      ctx.beginPath();
      ctx.arc(x + sway, y, size * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case "puff": {
      // `color` holds plain channels here, so the cloud can fade to nothing at its rim.
      const r = size * (0.6 + 0.9 * (1 - (1 - t) ** 2));
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, `rgb(${piece.color} / 0.75)`);
      cloud.addColorStop(0.55, `rgb(${piece.color} / 0.42)`);
      cloud.addColorStop(1, `rgb(${piece.color} / 0)`);
      ctx.globalAlpha = (1 - t) ** 1.3;
      ctx.fillStyle = cloud;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case "bubble": {
      // The big one (`grow` 1) swells until it pops; small ones are its droplets.
      const r = piece.grow ? size * (0.62 + 0.38 * Math.sin((Math.min(1, t * 1.15) * Math.PI) / 2)) : size * (1 - t * 0.4);
      ctx.globalAlpha = piece.grow ? Math.min(1, t * 5) : Math.min(1, (1 - t) * 2);
      const film = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.2, x, y, r);
      film.addColorStop(0, "rgb(255 255 255 / 0.04)");
      film.addColorStop(0.72, "rgb(190 225 255 / 0.14)");
      film.addColorStop(0.86, "rgb(255 170 235 / 0.42)");
      film.addColorStop(0.94, "rgb(150 240 255 / 0.6)");
      film.addColorStop(1, "rgb(255 255 255 / 0.85)");
      ctx.fillStyle = film;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgb(255 255 255 / 0.9)";
      ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.8, Math.PI * 1.08, Math.PI * 1.42);
      ctx.stroke();
      return;
    }
    case "slice": {
      // A torn line of picture; `spin` is its height as a share of its width.
      const high = size * piece.spin * 1.6;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x - size, y - high / 2, size * 2, high);
      return;
    }
    default: {
      const half = size * (1 - t);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(piece.turn);
      ctx.fillRect(-half, -half, half * 2, half * 2);
      ctx.restore();
    }
  }
}

/** Where every tile would slide to, written on the tiles so `--pull` (0 to 1) can move them all along the way. */
export type Pull = { direction: Direction; most: number };

export function aimTiles(board: HTMLElement, targets: Iterable<{ id: number; row: number; col: number }>) {
  for (const target of targets) {
    const tile = board.querySelector<HTMLElement>(`[data-id="${target.id}"]:not(.is-consumed)`);
    if (!tile) continue;
    tile.style.setProperty("--mr", String(target.row - Number(tile.style.getPropertyValue("--r"))));
    tile.style.setProperty("--mc", String(target.col - Number(tile.style.getPropertyValue("--c"))));
  }
}

/** Lets go of the tiles: they glide from where they are to wherever the board now puts them. */
export function releaseTiles(board: HTMLElement) {
  delete board.dataset.dragging;
  board.style.removeProperty("--pull");
  for (const tile of board.querySelectorAll<HTMLElement>(".g2048-tile")) {
    tile.style.removeProperty("--mr");
    tile.style.removeProperty("--mc");
  }
}
