import { extras, type FlutterTheme } from "./flutter-base";

/**
 * Flutter's flyers. All face right and are drawn round the middle of the same hitbox, lit softly from above with a warm
 * shadow below. `wing` runs from -1 (raised) to 1 (pushed down).
 */

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** What the flyer feels: how fast it falls, how close the next pillar is (0 to 1), and whether its eyes are shut. */
export type FlyerMood = { vy: number; panic: number; blink: boolean; /** No halo: whoever draws it brings its own light. */ plain?: boolean };
const CALM: FlyerMood = { vy: 0, panic: 0, blink: false };
type Bird = FlyerMood & { wing: number; dead: boolean; now: number; pen: boolean };

function shade(c: Ctx, x0: number, y0: number, x1: number, y1: number, stops: string[]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((stop, i) => g.addColorStop(i / (stops.length - 1), stop));
  return g;
}
function dot(c: Ctx, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}
function oval(c: Ctx, x: number, y: number, rx: number, ry: number, turn = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  c.fill();
}
/** Runs `draw` moved to `x`, `y` and turned. */
function placed(c: Ctx, x: number, y: number, turn: number, draw: () => void) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  draw();
  c.restore();
}

/** One feather from its root pointing back (to the left); `bend` curves its tip down. */
function feather(c: Ctx, length: number, wide: number, bend = 0) {
  c.beginPath();
  c.moveTo(3, 0);
  c.bezierCurveTo(-length * 0.25, -wide * 1.1, -length * 0.75, -wide * 0.9 + bend * 0.4, -length, bend);
  c.bezierCurveTo(-length * 0.7, wide * 0.75 + bend * 0.8, -length * 0.3, wide, 3, 2);
  c.closePath();
}

type WingPaint = { long: string[]; short: string[]; edge: string };
/** Long flight feathers under two rows of short ones; the wing opens on its way down and folds on its way up. */
function wing(c: Ctx, w: number, size: number, paint: WingPaint, count = 7, point = 1) {
  const open = 0.72 + 0.28 * Math.abs(w);
  c.save();
  c.rotate(0.42 - w * 0.85);
  c.strokeStyle = paint.edge;
  for (let i = 0; i < count; i += 1) {
    const k = i / (count - 1);
    placed(c, 4 - k, k * 5 - 1, 0.12 - k * 0.98 * open, () => {
      feather(c, size * (1 - k * 0.5 * point), size * 0.15, size * 0.06);
      c.fillStyle = shade(c, 0, 0, -size, 0, paint.long);
      c.fill();
      c.lineWidth = 0.7;
      c.stroke();
    });
  }
  for (let row = 0; row < 2; row += 1)
    for (let i = 0; i < 5 - row; i += 1) {
      const k = i / 4;
      placed(c, 4, k * 6 - 2 + row, 0.12 - k * 0.8 * open, () => {
        feather(c, size * (0.56 - row * 0.2) * (1 - k * 0.3), size * 0.15, 1);
        c.fillStyle = shade(c, 0, 0, -size * 0.55, 0, row ? [paint.short[0], paint.short[0]] : paint.short);
        c.fill();
        c.lineWidth = 0.6;
        c.stroke();
      });
    }
  c.restore();
}

function eye(c: Ctx, b: Bird, x: number, y: number, r: number, dark: string, lid: string, iris = "rgba(255, 190, 110, 0.75)") {
  if (b.dead || b.blink) {
    c.strokeStyle = dark;
    c.lineWidth = 1.8;
    c.lineCap = "round";
    c.beginPath();
    if (b.dead) {
      c.moveTo(x - r * 0.7, y - r * 0.7);
      c.lineTo(x + r * 0.7, y + r * 0.7);
      c.moveTo(x + r * 0.7, y - r * 0.7);
      c.lineTo(x - r * 0.7, y + r * 0.7);
    } else c.arc(x, y - r * 0.3, r * 0.9, 0.3, Math.PI - 0.3);
    c.stroke();
    return;
  }
  const big = r * (1 + b.panic * 0.28);
  const look = Math.max(-1, Math.min(1.2, b.vy * 0.14));
  c.fillStyle = lid;
  dot(c, x, y, big + 1.4);
  c.fillStyle = dark;
  dot(c, x, y, big);
  c.fillStyle = iris;
  c.beginPath();
  c.arc(x, y + look * 0.4, big * 0.78, 0.35, 2.5);
  c.arc(x, y + look * 0.4 - big * 0.25, big * 0.72, 2.3, 0.6, true);
  c.fill();
  c.fillStyle = "#ffffff";
  dot(c, x + big * 0.3, y - big * 0.38 + look * 0.5, big * 0.34);
  dot(c, x - big * 0.34, y + big * 0.3 + look * 0.5, big * 0.15);
}

/** Soft light round a flyer, so it stands out from every sky. Art styles outline it instead. */
function glow(c: Ctx, b: Bird, rgb: string, r = 52, strength = 0.42) {
  if (b.pen || b.plain) return;
  const g = c.createRadialGradient(0, 0, 8, 0, 0, r);
  g.addColorStop(0, `rgba(${rgb}, ${strength})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  c.fillStyle = g;
  c.fillRect(-r, -r, r * 2, r * 2);
}

function beak(c: Ctx, b: Bird, x: number, y: number, length: number, upper: string[], lower: string) {
  const open = b.panic * 3.2 + (b.dead ? 2 : 0);
  c.fillStyle = lower;
  c.beginPath();
  c.moveTo(x - 1, y + 1);
  c.lineTo(x + length * 0.78, y + 1.6 + open);
  c.quadraticCurveTo(x + length * 0.3, y + 4.6 + open * 0.6, x - 2, y + 4);
  c.closePath();
  c.fill();
  c.fillStyle = shade(c, x, y - 4, x, y + 3, upper);
  c.beginPath();
  c.moveTo(x - 1.5, y - 4);
  c.quadraticCurveTo(x + length * 0.6, y - 3.4, x + length, y + 1.4);
  c.quadraticCurveTo(x + length * 0.4, y + 1.8, x - 2, y + 2);
  c.closePath();
  c.fill();
}

/** A body: its own colors, `inside` drawn within it, and light along its back. */
function body(c: Ctx, outline: () => void, fill: string | CanvasGradient, inside: () => void, rim: string, length = 42) {
  outline();
  c.fillStyle = fill;
  c.fill();
  c.save();
  c.clip();
  inside();
  c.strokeStyle = rim;
  c.lineWidth = 2.3;
  outline();
  c.setLineDash([length, 400]);
  c.stroke();
  c.setLineDash([]);
  c.restore();
}

const wave = (b: Bird, i: number, pace = 170) => Math.sin(b.now / pace + i * 1.3);

const BIRDS: Record<string, (c: Ctx, b: Bird) => void> = {
  // Robin, the standard flyer: a plump little songbird with an ember back and a cream breast.
  ""(c, b) {
    glow(c, b, "255, 176, 96");
    placed(c, 1, -5, 0, () => {
      c.scale(0.86, 0.86);
      wing(c, b.wing * 0.92 - 0.08, 31, { long: ["#a93a3e", "#6d2140"], short: ["#c7503f", "#a93a3e"], edge: "rgba(60, 10, 40, 0.3)" });
    });
    for (const [turn, length] of [[0.2, 23], [-0.02, 26], [-0.24, 23]])
      placed(c, -16, 4, turn + b.vy * 0.018, () => {
        feather(c, length, 4.4);
        c.fillStyle = shade(c, 0, 0, -length, 0, ["#e0603c", "#74233f"]);
        c.fill();
        c.strokeStyle = "rgba(255, 200, 140, 0.4)";
        c.lineWidth = 0.6;
        c.stroke();
      });
    c.fillStyle = "#ef7a42";
    for (const [x, y, turn, length] of [[1, -16, 1.15 + b.panic * 0.3, 10], [4, -17, 0.8 + b.panic * 0.3, 12]])
      placed(c, x, y, turn, () => {
        feather(c, length, 2.4, 1);
        c.fill();
      });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(20.5, -6);
        c.bezierCurveTo(20, -17, 10, -21, 1, -18.5);
        c.bezierCurveTo(-8, -16, -13, -8, -22, 0);
        c.bezierCurveTo(-22, 9, -10, 17.5, 3, 16.5);
        c.bezierCurveTo(15, 15.5, 21, 5, 20.5, -6);
        c.closePath();
      },
      shade(c, -4, -20, 4, 18, ["#ffb765", "#f5793f", "#cf4a3e"]),
      () => {
        c.fillStyle = shade(c, 14, -8, 0, 17, ["#fff3d2", "#ffd9a0", "#e89a72"]);
        oval(c, 11, 7, 17, 12.5, -0.5);
        c.fillStyle = "#ffcf94";
        oval(c, 14, -7, 9, 7.5, 0.2);
        c.fillStyle = "rgba(120, 30, 60, 0.3)";
        oval(c, -4, 19, 24, 7, -0.1);
      },
      "rgba(255, 244, 205, 0.85)",
    );
    c.fillStyle = "rgba(255, 120, 90, 0.4)";
    dot(c, 7, -0.5, 3);
    beak(c, b, 19, -5, 9.5, ["#ffdc7c", "#f0a03c"], "#c96f34");
    eye(c, b, 10.5, -8, 4.3, "#2c1024", "rgba(255, 238, 205, 0.8)");
    placed(c, -3, 0, 0, () => wing(c, b.wing, 33, { long: ["#e0603c", "#a8323f", "#74233f"], short: ["#ffb266", "#ee7440"], edge: "rgba(90, 20, 45, 0.35)" }));
  },

  swallow(c, b) {
    glow(c, b, "190, 215, 255", 52, 0.4);
    placed(c, 3, -4, 0, () => {
      c.scale(0.88, 0.88);
      wing(c, b.wing * 0.92 - 0.08, 42, { long: ["#3a5290", "#1d2a5c"], short: ["#4a66ab", "#33488a"], edge: "rgba(14, 20, 60, 0.4)" }, 8, 1.3);
    });
    for (const [turn, length, wide] of [[0.16, 40, 2.6], [-0.2, 38, 2.6], [0.03, 20, 4], [-0.09, 20, 4]])
      placed(c, -15, 1, turn + b.vy * 0.022, () => {
        feather(c, length, wide, length > 30 ? turn * -22 : 0);
        c.fillStyle = shade(c, 0, 0, -length, 0, ["#4967b4", "#1c2858"]);
        c.fill();
      });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(22, -5);
        c.bezierCurveTo(20, -14, 11, -16.5, 3, -14);
        c.bezierCurveTo(-7, -11, -13, -4, -22, 0);
        c.bezierCurveTo(-16, 7, -6, 13, 5, 12);
        c.bezierCurveTo(16, 11, 22.5, 3, 22, -5);
        c.closePath();
      },
      shade(c, 0, -16, 2, 13, ["#8fb2f2", "#4a6cc0", "#2b3f86"]),
      () => {
        c.fillStyle = shade(c, 10, -2, -4, 14, ["#fff7e6", "#ffe3bd", "#d8a99a"]);
        oval(c, 4, 11, 22, 10, -0.28);
        c.fillStyle = shade(c, 18, -8, 12, 6, ["#ff9a58", "#d9543c"]);
        oval(c, 18, 1, 9, 7.5, -0.5);
      },
      "rgba(226, 240, 255, 0.9)",
      40,
    );
    beak(c, b, 20.5, -4.5, 7.5, ["#5d6a94", "#2b3157"], "#20264a");
    eye(c, b, 13, -7, 3.7, "#10142e", "rgba(200, 220, 255, 0.55)");
    placed(c, -1, -2, 0, () => wing(c, b.wing, 44, { long: ["#5d80d4", "#33498f", "#1b2554"], short: ["#a3c2fa", "#5b7dd0"], edge: "rgba(14, 20, 60, 0.4)" }, 8, 1.3));
  },

  firebird(c, b) {
    glow(c, b, "255, 170, 70", 62, 0.55);
    const sway = (i: number) => wave(b, i) * 3.2;
    [[0.24, 40, 3.4], [-0.3, 38, 3.4], [0.08, 50, 4.2], [-0.1, 47, 4]].forEach(([turn, length, wide], i) =>
      placed(c, -14, 2, turn + b.vy * 0.024, () => {
        const end = sway(i) - turn * 14;
        feather(c, length, wide, end);
        c.fillStyle = shade(c, 0, 0, -length, 0, ["#ffc04d", "#f2643a", "#b52a4e"]);
        c.fill();
        c.fillStyle = "#ffe08a";
        oval(c, 3 - length, end, 5, 3.4);
        c.fillStyle = "#c8324c";
        dot(c, 3 - length, end, 1.6);
      }),
    );
    placed(c, 1, -5, 0, () => {
      c.scale(0.86, 0.86);
      wing(c, b.wing * 0.92 - 0.08, 36, { long: ["#d8533a", "#8f2348"], short: ["#ee7a3c", "#cf4a3c"], edge: "rgba(80, 10, 40, 0.3)" });
    });
    [[1.2, 13], [0.85, 16], [0.5, 14]].forEach(([turn, length], i) =>
      placed(c, 5 - i * 3, -16 + i * 1.4, turn + b.panic * 0.25, () => {
        c.strokeStyle = "#ffb23e";
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(-length * 0.5, -3, -length, sway(i) * 0.4);
        c.stroke();
        c.fillStyle = "#ffe08a";
        dot(c, -length, sway(i) * 0.4, 2);
      }),
    );
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(21, -8);
        c.bezierCurveTo(19, -18, 8, -19.5, 2, -15);
        c.bezierCurveTo(-3, -10, -10, -7, -20, 1);
        c.bezierCurveTo(-15, 10, -4, 15.5, 6, 13.5);
        c.bezierCurveTo(17, 11, 22, 1, 21, -8);
        c.closePath();
      },
      shade(c, 6, -20, -2, 16, ["#ffe28a", "#ffa63d", "#e2503c"]),
      () => {
        c.fillStyle = shade(c, 16, -4, 2, 14, ["#fff4c4", "#ffcf6e"]);
        oval(c, 13, 5, 12, 10, -0.6);
        c.strokeStyle = "rgba(214, 80, 50, 0.35)";
        c.lineWidth = 1;
        for (let i = 0; i < 6; i += 1) {
          c.beginPath();
          c.arc(5 + (i % 3) * 6, 2 + Math.floor(i / 3) * 5, 3.4, 0.3, 2.8);
          c.stroke();
        }
      },
      "rgba(255, 252, 226, 0.9)",
      34,
    );
    beak(c, b, 19.5, -7, 10, ["#8c3a4a", "#5a1f3c"], "#451a34");
    eye(c, b, 12, -9, 3.9, "#33102a", "rgba(255, 246, 200, 0.9)");
    placed(c, -3, -1, 0, () => wing(c, b.wing, 38, { long: ["#ffb347", "#e4553a", "#9c2549"], short: ["#ffe79a", "#ffb14a"], edge: "rgba(140, 30, 40, 0.35)" }));
  },

  // Bumblebee: thick fur in bands, glassy wings, short legs tucked up.
  bee(c, b) {
    glow(c, b, "255, 214, 110");
    const pane = (size: number, turn: number, near: boolean) =>
      placed(c, -2, -11, turn - b.wing * 0.75, () => {
        c.beginPath();
        c.moveTo(0, 2);
        c.bezierCurveTo(-size * 0.42, -size * 0.2, -size * 0.62, -size * 0.85, -size * 0.2, -size);
        c.bezierCurveTo(size * 0.3, -size * 1.05, size * 0.34, -size * 0.35, 0, 2);
        c.closePath();
        c.fillStyle = shade(c, 0, 0, -size * 0.3, -size, near ? ["#d9f2ff", "#ffffff", "#bfe0f7"] : ["#a9c9e4", "#cfe6f7"]);
        c.fill();
        c.strokeStyle = "rgba(70, 110, 150, 0.75)";
        c.lineWidth = 0.9;
        c.stroke();
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(-size * 0.25, -size * 0.4, -size * 0.16, -size * 0.9);
        c.moveTo(-size * 0.17, -size * 0.45);
        c.lineTo(size * 0.14, -size * 0.72);
        c.stroke();
      });
    pane(23, -0.15, false);
    c.strokeStyle = "#3a2030";
    c.lineCap = "round";
    c.lineWidth = 2;
    c.beginPath();
    for (const x of [-6, 1, 8]) {
      c.moveTo(x, 12);
      c.quadraticCurveTo(x - 2, 17, x - 6, 18);
    }
    c.moveTo(13, -12);
    c.quadraticCurveTo(15, -21, 22, -21);
    c.moveTo(9, -14);
    c.quadraticCurveTo(9, -23, 15, -25);
    c.stroke();
    c.fillStyle = "#3a2030";
    dot(c, 22, -21, 2);
    dot(c, 15, -25, 2);
    // A coat of fur: the outline itself is tufted.
    const coat = () => {
      c.beginPath();
      for (let i = 0; i <= 44; i += 1) {
        const a = (i / 44) * TAU;
        const tuft = i % 2 ? 1.05 : 0.98;
        const [x, y] = [Math.cos(a) * 20.5 * tuft - 1, Math.sin(a) * 15.6 * tuft];
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.closePath();
    };
    c.fillStyle = "#3a2030";
    c.beginPath();
    c.moveTo(-20, -3);
    c.lineTo(-28, 1);
    c.lineTo(-20, 4);
    c.fill();
    body(
      c,
      coat,
      shade(c, -2, -16, 2, 16, ["#ffe58a", "#ffc02e", "#dd8420"]),
      () => {
        for (const [x, w] of [[-13, 7.5], [-1.5, 7.5]]) {
          c.fillStyle = shade(c, 0, -16, 0, 16, ["#6b4450", "#3a2030", "#26121f"]);
          c.beginPath();
          c.moveTo(x - w / 2, -18);
          c.quadraticCurveTo(x - w / 2 - 4, 0, x - w / 2, 18);
          c.lineTo(x + w / 2, 18);
          c.quadraticCurveTo(x + w / 2 - 4, 0, x + w / 2, -18);
          c.fill();
        }
        c.fillStyle = "#fff0c0";
        oval(c, 15, 6, 8, 9, -0.3);
        c.fillStyle = "rgba(90, 30, 40, 0.26)";
        oval(c, -2, 19, 22, 8);
      },
      "rgba(255, 252, 220, 0.75)",
      3,
    );
    c.fillStyle = "rgba(255, 120, 90, 0.45)";
    dot(c, 9, 4, 2.8);
    eye(c, b, 12, -3.5, 4.4, "#2a1220", "rgba(255, 246, 205, 0.9)");
    c.strokeStyle = "#3a2030";
    c.lineWidth = 1.3;
    c.beginPath();
    if (b.panic > 0.5 || b.dead) c.arc(16.5, 5.4, 1.8, 0, TAU);
    else c.arc(15.5, 2.6, 2.6, 0.4, 2.4);
    c.stroke();
    pane(27, -0.5, true);
  },

  // Night Bat: velvet body, big ears, thin skin between long fingers.
  bat(c, b) {
    glow(c, b, "190, 150, 255");
    const skin = (size: number, colors: string[], bone: string) =>
      placed(c, -2, -3, -0.12 - b.wing * 0.62, () => {
        const tips: [number, number][] = [[-size * 0.52, -size * 0.98], [-size * 0.98, -size * 0.52], [-size * 1.02, 0.02 * size], [-size * 0.6, size * 0.34]];
        c.beginPath();
        c.moveTo(5, 2);
        c.quadraticCurveTo(0, -size * 0.66, tips[0][0], tips[0][1]);
        for (let i = 1; i < tips.length; i += 1) {
          const [ax, ay] = tips[i - 1];
          const [bx, by] = tips[i];
          c.quadraticCurveTo(((ax + bx) / 2) * 0.68, ((ay + by) / 2) * 0.68, bx, by);
        }
        c.quadraticCurveTo(-size * 0.24, size * 0.16, 3, 6);
        c.closePath();
        c.fillStyle = shade(c, 0, 0, -size * 0.8, -size * 0.5, colors);
        c.fill();
        c.strokeStyle = bone;
        c.lineWidth = 1.7;
        c.lineCap = "round";
        c.beginPath();
        for (const [x, y] of tips.slice(0, 3)) {
          c.moveTo(1, -2);
          c.quadraticCurveTo(x * 0.4, y * 0.62 - 3, x, y);
        }
        c.stroke();
      });
    placed(c, 4, -2, 0.12, () => skin(31, ["#5b3a80", "#33204f"], "#7a55a6"));
    c.fillStyle = "#4a2d6c";
    for (const [x, y, turn, k] of [[2, -13, -0.32, 1], [11, -13, 0.24, 0.94]])
      placed(c, x, y, turn, () => {
        c.fillStyle = "#573681";
        c.beginPath();
        c.moveTo(-6 * k, 4);
        c.quadraticCurveTo(-6 * k, -10 * k, 0, -17 * k - b.panic * 2);
        c.quadraticCurveTo(6.5 * k, -8 * k, 5.5 * k, 4);
        c.fill();
        c.fillStyle = "#e59ac0";
        c.beginPath();
        c.moveTo(-2.8 * k, 3);
        c.quadraticCurveTo(-2.6 * k, -6 * k, 0.4, -11.5 * k);
        c.quadraticCurveTo(3.4 * k, -5 * k, 2.8 * k, 3);
        c.fill();
      });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(20, -3);
        c.bezierCurveTo(20, -14, 10, -18, 2, -15);
        c.bezierCurveTo(-7, -12, -13, -5, -18, 5);
        c.lineTo(-15, 7);
        c.bezierCurveTo(-13, 15, -3, 17, 5, 15);
        c.bezierCurveTo(15, 13, 20, 6, 20, -3);
        c.closePath();
      },
      shade(c, 0, -16, 0, 16, ["#a678dc", "#7449ac", "#442a72"]),
      () => {
        c.fillStyle = shade(c, 0, 0, 0, 16, ["#e8c8f2", "#b78fd6"]);
        oval(c, 5, 12, 12, 9, -0.35);
        c.fillStyle = "#bd93e6";
        oval(c, 14, -1, 9, 8.5, 0);
      },
      "rgba(240, 220, 255, 0.8)",
      40,
    );
    c.fillStyle = "#3a1c50";
    oval(c, 19, -2, 2.4, 1.8, 0.2);
    c.strokeStyle = "#3a1c50";
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(16, 1.6, 3.4, 0.2, 2.1);
    c.stroke();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.moveTo(16.4, 4.6);
    c.lineTo(17.6, 8);
    c.lineTo(18.8, 4);
    c.fill();
    eye(c, b, 11, -5.4, 4.2, "#1c0c2c", "rgba(255, 240, 255, 0.85)", "rgba(255, 200, 90, 0.9)");
    placed(c, -1, 0, 0, () => skin(36, ["#8a5cc4", "#5b3a92", "#38225f"], "#c49af0"));
  },

  // Little Ghost: a sheet of pale light, thinner toward its tail.
  ghost(c, b) {
    glow(c, b, "200, 215, 255", 56, 0.6);
    const s = (i: number) => wave(b, i, 150) * 2.6;
    const sheet = () => {
      c.beginPath();
      c.moveTo(19, -3);
      c.bezierCurveTo(19, -15, 9, -20, 0, -19);
      c.bezierCurveTo(-13, -18, -17, -7, -22, 3);
      c.bezierCurveTo(-26, 9 + s(0), -33, 7 + s(1), -40, 12 + s(2));
      c.bezierCurveTo(-34, 15 + s(1), -30, 14 + s(0), -27, 18 + s(1));
      c.bezierCurveTo(-21, 14 + s(2), -19, 13, -14, 18 + s(3));
      c.bezierCurveTo(-9, 13, -5, 13, 0, 18 + s(4));
      c.bezierCurveTo(5, 13, 9, 14, 13, 16 + s(5));
      c.bezierCurveTo(18, 10, 19, 4, 19, -3);
      c.closePath();
    };
    body(
      c,
      sheet,
      b.pen ? "#eef2ff" : shade(c, 12, -16, -30, 16, ["#ffffff", "#e6ebff", "rgba(176, 186, 250, 0.72)", "rgba(150, 160, 245, 0.35)"]),
      () => {
        c.fillStyle = "rgba(130, 130, 220, 0.3)";
        oval(c, -4, 17, 24, 7, -0.1);
      },
      "rgba(255, 255, 255, 0.95)",
      46,
    );
    c.fillStyle = "rgba(255, 130, 170, 0.5)";
    oval(c, 3.4, 1.5, 3, 1.9);
    oval(c, 16.4, 1.5, 2.2, 1.9);
    c.fillStyle = "#3a2f66";
    c.strokeStyle = "#3a2f66";
    for (const x of [6, 14]) {
      if (b.dead || b.blink) {
        c.lineWidth = 1.7;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x - 2.3, b.dead ? -8 : -5);
        c.lineTo(x + 2.3, b.dead ? -3 : -5);
        if (b.dead) {
          c.moveTo(x + 2.3, -8);
          c.lineTo(x - 2.3, -3);
        }
        c.stroke();
        continue;
      }
      c.fillStyle = "#3a2f66";
      oval(c, x, -5 + b.vy * 0.08, 2.5 + b.panic * 0.5, 4 + b.panic);
      c.fillStyle = "#ffffff";
      dot(c, x + 0.8, -6.8 + b.vy * 0.08, 1.05);
    }
    c.fillStyle = "#3a2f66";
    oval(c, 10.6, 3.4, 1.5 + b.panic * 1.2, 1.2 + b.panic * 2);
    placed(c, -3, 4, 0.35 - b.wing * 0.75, () => {
      c.beginPath();
      c.moveTo(5, -4.4);
      c.bezierCurveTo(-3, -7, -12, -6, -15, -1);
      c.bezierCurveTo(-11, 5, -2, 6, 5, 4);
      c.closePath();
      c.fillStyle = shade(c, 0, -6, 0, 6, ["#ffffff", "#cdd5fb"]);
      c.fill();
      c.strokeStyle = "rgba(120, 120, 200, 0.55)";
      c.lineWidth = 0.9;
      c.stroke();
    });
  },

  // Paper Plane: one folded sheet of airmail paper, with its folds and a stripe.
  "paper-plane"(c, b) {
    glow(c, b, "255, 240, 220");
    const flex = b.wing * 6;
    const piece = (points: number[], fill: string | CanvasGradient) => {
      c.beginPath();
      for (let i = 0; i < points.length; i += 2) if (i) c.lineTo(points[i], points[i + 1]);
      else c.moveTo(points[i], points[i + 1]);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    c.lineJoin = "round";
    // Far wing, keel, near wing.
    piece([28, -1, -23, -19 + flex * 0.8, -13, 0], shade(c, 0, -14, 0, 2, ["#cfdcf2", "#a9bbdd"]));
    piece([28, -1, -13, 0, -10, 13, -2, 8], shade(c, 0, 0, -4, 14, ["#b4c4e2", "#7c8fbb"]));
    const near = [28, -1, -26, 13 + flex, -14, 1];
    piece(near, shade(c, 0, -4, -8, 10, ["#ffffff", "#f3f6fd", "#d5e0f3"]));
    c.save();
    c.beginPath();
    c.moveTo(28, -1);
    c.lineTo(-26, 13 + flex);
    c.lineTo(-14, 1);
    c.closePath();
    c.clip();
    [["#e2483f", 0], ["#3f7fd0", 5], ["#e2483f", 10]].forEach(([color, x]) => {
      c.fillStyle = color as string;
      c.beginPath();
      c.moveTo(-26 + Number(x), 26);
      c.lineTo(-23 + Number(x), 26);
      c.lineTo(-15 + Number(x), -10);
      c.lineTo(-18 + Number(x), -10);
      c.fill();
    });
    c.restore();
    c.strokeStyle = "rgba(255, 255, 255, 0.95)";
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(28, -1);
    c.lineTo(-23, -19 + flex * 0.8);
    c.moveTo(28, -1);
    c.lineTo(-14, 3);
    c.stroke();
    c.strokeStyle = "rgba(80, 100, 150, 0.6)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(28, -1);
    c.lineTo(-26, 13 + flex);
    c.lineTo(-14, 1);
    c.moveTo(-10, 13);
    c.lineTo(28, -1);
    c.stroke();
  },

  // Flying Fish: silver blue with wide ribbed fins for wings.
  fish(c, b) {
    glow(c, b, "150, 230, 255");
    const fin = (size: number, colors: string[], bone: string) =>
      placed(c, 3, 0, 0.3 - b.wing * 0.8, () => {
        const ribs = Array.from({ length: 7 }, (_, i): [number, number] => {
          const a = Math.PI - 0.05 + i * 0.21;
          const l = size * (1 - i * 0.075);
          return [Math.cos(a) * l, Math.sin(a) * l];
        });
        c.beginPath();
        c.moveTo(4, 3);
        for (const [i, [x, y]] of ribs.entries()) {
          if (!i) c.quadraticCurveTo(x * 0.5, 5, x, y);
          else {
            const [ax, ay] = ribs[i - 1];
            c.quadraticCurveTo(((ax + x) / 2) * 0.93, ((ay + y) / 2) * 0.93, x, y);
          }
        }
        c.quadraticCurveTo(1, -size * 0.3, 5, -3);
        c.closePath();
        c.fillStyle = shade(c, 0, 0, -size * 0.8, -size * 0.4, colors);
        c.fill();
        c.strokeStyle = bone;
        c.lineWidth = 0.9;
        c.beginPath();
        for (const [x, y] of ribs) {
          c.moveTo(2, 0);
          c.lineTo(x, y);
        }
        c.stroke();
      });
    placed(c, 1, -5, 0.14, () => fin(31, ["#2f9ac0", "#1f5f98"], "rgba(190, 240, 255, 0.4)"));
    placed(c, -18, 0, Math.sin(b.now / 160 + b.wing) * 0.12 + b.vy * 0.02, () => {
      c.beginPath();
      c.moveTo(4, -3);
      c.quadraticCurveTo(-8, -5, -17, -15);
      c.quadraticCurveTo(-13, -3, -10, 0);
      c.quadraticCurveTo(-13, 6, -20, 17);
      c.quadraticCurveTo(-7, 7, 4, 4);
      c.closePath();
      c.fillStyle = shade(c, 0, 0, -18, 0, ["#3fb0d4", "#1d4f8c"]);
      c.fill();
    });
    c.fillStyle = shade(c, 0, -22, 0, -10, ["#ffb35c", "#f0703c"]);
    c.beginPath();
    c.moveTo(-8, -9);
    c.quadraticCurveTo(-6, -22, -13, -24);
    c.quadraticCurveTo(4, -23, 9, -11);
    c.fill();
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(25, -1);
        c.bezierCurveTo(19, -12, 6, -15, -5, -11);
        c.quadraticCurveTo(-14, -8, -20, -3);
        c.lineTo(-20, 4);
        c.quadraticCurveTo(-12, 10, -3, 12);
        c.bezierCurveTo(9, 14, 20, 9, 25, -1);
        c.closePath();
      },
      shade(c, 0, -14, 0, 13, ["#7fe0f2", "#2f94cc", "#1d5aa4"]),
      () => {
        c.fillStyle = shade(c, 0, 2, 0, 13, ["#fdfaf0", "#c8e6f2"]);
        oval(c, 4, 12, 25, 9.5, -0.06);
        c.fillStyle = shade(c, 0, -12, 0, 10, ["#ffc774", "#f2813f"]);
        c.beginPath();
        c.moveTo(3, -15);
        c.quadraticCurveTo(-2, 0, 3, 15);
        c.lineTo(7.4, 15);
        c.quadraticCurveTo(2.6, 0, 7.4, -15);
        c.fill();
        c.strokeStyle = "rgba(12, 60, 120, 0.4)";
        c.lineWidth = 1;
        for (let i = 0; i < 9; i += 1) {
          c.beginPath();
          c.arc(-14 + (i % 3) * 5.4 + (i > 5 ? 2 : 0), -5 + Math.floor(i / 3) * 4.6, 2.8, -1.2, 1.2);
          c.stroke();
        }
      },
      "rgba(235, 255, 255, 0.95)",
      40,
    );
    c.strokeStyle = "#123a6c";
    c.lineWidth = 1.3;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(24, 1);
    c.quadraticCurveTo(20, 3.4 + b.panic * 3, 17, 2.6);
    c.stroke();
    eye(c, b, 14.5, -3.4, 4.1, "#0c1c3a", "rgba(255, 255, 255, 0.95)", "rgba(120, 230, 255, 0.85)");
    placed(c, -1, 1, 0, () => fin(36, ["#5fd0ea", "#2f8cc8", "#1f4f94"], "rgba(225, 252, 255, 0.75)"));
  },

  // Pocket Rocket: painted steel, rivets, a round window and a real flame.
  rocket(c, b) {
    glow(c, b, "255, 190, 120");
    if (!b.dead) {
      const push = 17 + Math.max(0, -b.wing) * 13 + wave(b, 0, 40) * 3;
      for (const [length, wide, colors] of [[1.25, 8, ["#ff7a2e", "rgba(255, 70, 60, 0)"]], [0.86, 5.6, ["#ffc23e", "#ff8a2a"]], [0.46, 3.2, ["#ffffff", "#ffe98a"]]] as [number, number, string[]][]) {
        c.beginPath();
        c.moveTo(-19, -wide);
        c.bezierCurveTo(-19 - push * length * 0.4, -wide * 1.35, -19 - push * length * 0.7, -wide * 0.3, -19 - push * length, wave(b, 1, 40) * 1.4);
        c.bezierCurveTo(-19 - push * length * 0.7, wide * 0.3, -19 - push * length * 0.4, wide * 1.35, -19, wide);
        c.closePath();
        c.fillStyle = shade(c, -19, 0, -19 - push * length, 0, b.pen ? [colors[0], colors[0]] : colors);
        c.fill();
      }
    }
    const fin = (up: number) => {
      c.beginPath();
      c.moveTo(-3, up * 9);
      c.quadraticCurveTo(-13, up * 15, -21, up * 21);
      c.quadraticCurveTo(-23, up * 12, -18, up * 6);
      c.closePath();
      c.fill();
    };
    c.fillStyle = shade(c, 0, -21, 0, -6, ["#ff9a7a", "#e8433f"]);
    fin(-1);
    c.fillStyle = "#5a5f7c";
    c.beginPath();
    c.moveTo(-15, -8);
    c.lineTo(-21, -9.6);
    c.lineTo(-21, 9.6);
    c.lineTo(-15, 8);
    c.fill();
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(29, 0);
        c.bezierCurveTo(22, -9, 10, -13.5, -2, -12.5);
        c.quadraticCurveTo(-10, -12, -17, -9);
        c.quadraticCurveTo(-19, 0, -17, 9);
        c.quadraticCurveTo(-10, 12, -2, 12.5);
        c.bezierCurveTo(10, 13.5, 22, 9, 29, 0);
        c.closePath();
      },
      shade(c, 0, -13, 0, 13, ["#ffffff", "#eef0f8", "#a7aecb"]),
      () => {
        c.fillStyle = shade(c, 0, -13, 0, 13, ["#ff8f70", "#ea4742", "#a8263c"]);
        c.beginPath();
        c.moveTo(15, -16);
        c.quadraticCurveTo(11, 0, 15, 16);
        c.lineTo(32, 16);
        c.lineTo(32, -16);
        c.fill();
        c.beginPath();
        c.moveTo(-14, -16);
        c.quadraticCurveTo(-17, 0, -14, 16);
        c.lineTo(-9.4, 16);
        c.quadraticCurveTo(-12.4, 0, -9.4, -16);
        c.fill();
        c.fillStyle = "rgba(70, 80, 120, 0.55)";
        for (let i = 0; i < 5; i += 1) dot(c, 12.6 - Math.sin(((i + 0.5) / 5) * Math.PI) * 3, -9.6 + i * 4.8, 0.8);
      },
      "rgba(255, 255, 255, 0.95)",
      50,
    );
    c.fillStyle = shade(c, 0, -8, 0, 8, ["#d3d9ec", "#6d7698"]);
    dot(c, 1.5, -1, 7.6);
    c.fillStyle = shade(c, -3, -7, 5, 5, ["#d9fbff", "#4fb6ea", "#1f5ea8"]);
    dot(c, 1.5, -1, 5.7);
    // The pilot peeks out.
    c.fillStyle = "#2a1a3a";
    if (b.dead || b.blink) c.fillRect(-1.4, -1.6, 6, 1.4);
    else {
      dot(c, 0.4, -0.8 + b.vy * 0.08, 1.3 + b.panic * 0.5);
      dot(c, 4.2, -0.8 + b.vy * 0.08, 1.3 + b.panic * 0.5);
    }
    c.fillStyle = "rgba(255, 255, 255, 0.85)";
    oval(c, -0.6, -4, 2.4, 1.1, -0.6);
    c.fillStyle = shade(c, 0, 6, 0, 22, ["#ee5648", "#96223a"]);
    fin(1);
    c.fillStyle = "#c93240";
    c.beginPath();
    c.moveTo(-5, 1);
    c.quadraticCurveTo(-15, -1, -24, 2);
    c.quadraticCurveTo(-14, 6, -5, 4);
    c.closePath();
    c.fill();
  },

  // Baby Dragon: jade scales, gold horns and belly, skin wings.
  dragon(c, b) {
    glow(c, b, "150, 255, 190");
    const skin = (size: number, colors: string[], bone: string) =>
      placed(c, -2, -5, 0.05 - b.wing * 0.72, () => {
        const tips: [number, number][] = [[-size * 0.3, -size], [-size * 0.84, -size * 0.68], [-size * 0.98, -size * 0.12]];
        c.beginPath();
        c.moveTo(6, 2);
        c.quadraticCurveTo(6, -size * 0.6, tips[0][0], tips[0][1]);
        c.quadraticCurveTo(-size * 0.42, -size * 0.58, tips[1][0], tips[1][1]);
        c.quadraticCurveTo(-size * 0.58, -size * 0.28, tips[2][0], tips[2][1]);
        c.quadraticCurveTo(-size * 0.4, -size * 0.02, -3, 6);
        c.closePath();
        c.fillStyle = shade(c, 0, 0, -size * 0.6, -size * 0.7, colors);
        c.fill();
        c.strokeStyle = bone;
        c.lineWidth = 2;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(5, 1);
        c.quadraticCurveTo(5, -size * 0.6, tips[0][0], tips[0][1]);
        for (const [x, y] of tips.slice(1)) {
          c.moveTo(3, -4);
          c.quadraticCurveTo(x * 0.4, y * 0.7 - 5, x, y);
        }
        c.stroke();
      });
    placed(c, 4, 0, 0.16, () => skin(29, ["#b8553a", "#7a2c3c"], "#1f7a5a"));
    // Tail with its leaf-shaped tip.
    const swing = wave(b, 0, 190) * 3 + b.vy * 0.4;
    c.fillStyle = shade(c, -12, 0, -42, 0, ["#36b277", "#1b7a5e"]);
    c.beginPath();
    c.moveTo(-10, -5);
    c.quadraticCurveTo(-24, -2, -34, 3 - swing);
    c.lineTo(-33, 6 - swing);
    c.quadraticCurveTo(-22, 8, -9, 10);
    c.fill();
    c.fillStyle = "#ffb84c";
    c.beginPath();
    c.moveTo(-31, 4.5 - swing);
    c.quadraticCurveTo(-36, -5 - swing, -45, 1 - swing);
    c.quadraticCurveTo(-41, 4 - swing, -43, 10 - swing);
    c.quadraticCurveTo(-35, 12 - swing, -31, 4.5 - swing);
    c.fill();
    c.fillStyle = "#ffb84c";
    for (const [x, y, s] of [[-14, -5, 5], [-8, -10, 6], [-1, -14, 6.4]]) {
      c.beginPath();
      c.moveTo(x - s * 0.8, y + 4);
      c.lineTo(x - s * 0.7, y - s);
      c.lineTo(x + s * 0.8, y + 1);
      c.fill();
    }
    for (const [x, y, k] of [[8, -15, 0.9], [13, -15, 1]])
      placed(c, x, y, -0.5, () => {
        c.fillStyle = shade(c, 0, 0, -4, -13, ["#d98a34", "#fff0b0"]);
        c.beginPath();
        c.moveTo(-3 * k, 2);
        c.quadraticCurveTo(-4 * k, -7 * k, -9 * k, -12 * k);
        c.quadraticCurveTo(1 * k, -9 * k, 3.4 * k, 1);
        c.fill();
      });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(29, -2);
        c.bezierCurveTo(28, -8, 22, -9, 19, -11);
        c.bezierCurveTo(14, -18, 4, -18, 0, -11);
        c.bezierCurveTo(-7, -9, -14, -5, -17, 1);
        c.bezierCurveTo(-18, 11, -8, 17, 3, 15.5);
        c.bezierCurveTo(12, 14, 15, 7, 19, 5.5);
        c.bezierCurveTo(25, 5.5, 30, 3, 29, -2);
        c.closePath();
      },
      shade(c, 0, -17, 0, 16, ["#8ff0a4", "#36b277", "#17705c"]),
      () => {
        c.fillStyle = shade(c, 0, 0, 0, 16, ["#fff2b8", "#f0b860"]);
        c.beginPath();
        c.moveTo(14, 4);
        c.quadraticCurveTo(4, 2, -4, 9);
        c.quadraticCurveTo(-10, 14, -16, 13);
        c.lineTo(4, 22);
        c.lineTo(20, 8);
        c.fill();
        c.strokeStyle = "rgba(190, 110, 40, 0.5)";
        c.lineWidth = 1;
        c.beginPath();
        for (let i = 0; i < 4; i += 1) {
          c.moveTo(11 - i * 5.4, 3.6 + i * 2.2);
          c.quadraticCurveTo(12 - i * 5, 11, 7 - i * 5, 17);
        }
        c.stroke();
      },
      "rgba(236, 255, 226, 0.85)",
      36,
    );
    c.fillStyle = "#11483e";
    oval(c, 26.4, -4.4, 1.3, 1, 0.4);
    c.strokeStyle = "#11483e";
    c.lineWidth = 1.2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(27, 1.4);
    c.quadraticCurveTo(21, 3.4 + b.panic * 3, 16.5, 0.6);
    c.stroke();
    c.fillStyle = "rgba(255, 130, 110, 0.4)";
    dot(c, 14, -0.8, 2.6);
    eye(c, b, 13.4, -7.6, 4.2, "#12241e", "rgba(240, 255, 215, 0.9)", "rgba(255, 196, 70, 0.9)");
    placed(c, -2, 1, 0, () => skin(33, ["#ffb45c", "#e8683f", "#a8353f"], "#46c98a"));
  },

  // Moon Jelly: a clear bell with light inside and long frilled arms.
  jellyfish(c, b) {
    glow(c, b, "225, 170, 255", 60, 0.6);
    const pulse = wave(b, 0, 360) * 0.07 + b.wing * 0.09;
    c.lineCap = "round";
    for (let i = 0; i < 7; i += 1) {
      const y = -11 + i * 3.7;
      const frill = i % 2 === 1;
      c.strokeStyle = frill ? "#ffb8e6" : "#b69cff";
      c.lineWidth = frill ? 3.4 : 1.4;
      c.beginPath();
      c.moveTo(-3, y);
      for (let k = 1; k <= 9; k += 1) c.lineTo(-3 - k * (frill ? 3.3 : 4.5), y * (1 + k * 0.03) + Math.sin(b.now / 120 - k * 0.8 + i) * (1 + k * 0.34));
      c.stroke();
    }
    c.save();
    c.scale(1 + pulse, 1 - pulse);
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(-5, -18);
        c.bezierCurveTo(12, -21, 25, -11, 25, 0);
        c.bezierCurveTo(25, 11, 12, 21, -5, 18);
        for (let i = 0; i < 6; i += 1) c.quadraticCurveTo(-11, 15 - i * 6, -5, 12 - i * 6);
        c.closePath();
      },
      b.pen ? "#e6a6ee" : shade(c, 20, -12, -8, 14, ["rgba(255, 246, 255, 0.96)", "rgba(246, 176, 238, 0.92)", "rgba(142, 116, 246, 0.88)"]),
      () => {
        c.fillStyle = "rgba(255, 236, 255, 0.6)";
        for (const a of [-0.95, -0.32, 0.32, 0.95]) oval(c, 2 + Math.cos(a) * 9, Math.sin(a) * 11, 4.4, 2.8, a + 1.57);
        c.strokeStyle = "rgba(255, 255, 255, 0.4)";
        c.lineWidth = 1;
        c.beginPath();
        for (const y of [-14, -7, 0, 7, 14]) {
          c.moveTo(-6, y);
          c.quadraticCurveTo(10, y * 0.9, 24, y * 0.2);
        }
        c.stroke();
      },
      "rgba(255, 255, 255, 0.95)",
      46,
    );
    c.fillStyle = "#ffffff";
    oval(c, 11, -11, 5, 1.8, 0.45);
    c.restore();
    c.fillStyle = "rgba(255, 90, 150, 0.4)";
    dot(c, 9.6, 3.6, 2.4);
    dot(c, 19, 3.2, 1.9);
    for (const x of [12, 18.4]) eye(c, b, x, -1.4, 2.6, "#3b1a5c", "rgba(255, 255, 255, 0)", "rgba(210, 150, 255, 0.8)");
  },

  // Maple Seed: a polished nut and one veined wing whirling behind it.
  "maple-seed"(c, b) {
    glow(c, b, "255, 200, 120");
    const turn = b.now / 70 + b.wing * 2;
    const flat = Math.cos(turn);
    placed(c, 3, -2, -0.22, () => {
      if (!b.pen)
        // Where the wing has just been.
        for (const k of [0.75, 0.4]) {
          c.save();
          c.scale(1, Math.cos(turn - (1 - k) * 1.4) || 0.05);
          c.fillStyle = `rgba(255, 206, 130, ${0.2 * k})`;
          oval(c, -23, -9, 25, 12, 0.3);
          c.restore();
        }
      c.scale(1, Math.abs(flat) < 0.16 ? 0.16 * (flat < 0 ? -1 : 1) : flat);
      c.beginPath();
      c.moveTo(2, -5);
      c.bezierCurveTo(-10, -22, -32, -27, -46, -15);
      c.bezierCurveTo(-49, -8, -40, 0, -26, 2);
      c.bezierCurveTo(-14, 4, -4, 4, 2, 4);
      c.closePath();
      c.fillStyle = shade(c, 0, 0, -46, -12, ["#a8502c", "#ee9a44", "#ffd98a"]);
      c.fill();
      c.strokeStyle = "rgba(130, 56, 26, 0.7)";
      c.lineWidth = 0.9;
      c.beginPath();
      for (let i = 0; i < 8; i += 1) {
        c.moveTo(-2 - i * 2.4, -5 - i * 1.6);
        c.quadraticCurveTo(-14 - i * 3, -8 - i, -20 - i * 3.3, 1.6 - i * 1.5);
      }
      c.stroke();
      c.lineWidth = 2.4;
      c.strokeStyle = "#8c3f24";
      c.beginPath();
      c.moveTo(2, -4);
      c.bezierCurveTo(-10, -20, -31, -25, -45, -15);
      c.stroke();
    });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(24, 1);
        c.bezierCurveTo(23, -11, 13, -15, 4, -13);
        c.bezierCurveTo(-5, -12, -9, -5, -8, 1);
        c.bezierCurveTo(-8, 10, 2, 15, 9, 14);
        c.bezierCurveTo(17, 13, 23, 8, 24, 1);
        c.closePath();
      },
      shade(c, 4, -14, 8, 15, ["#d98a4c", "#a0522c", "#5e2a26"]),
      () => {
        c.strokeStyle = "rgba(70, 24, 24, 0.4)";
        c.lineWidth = 1.2;
        c.beginPath();
        for (const x of [-4, 0, 4]) {
          c.moveTo(x, -16);
          c.quadraticCurveTo(x - 5, 0, x, 16);
        }
        c.stroke();
        c.fillStyle = "rgba(255, 214, 160, 0.55)";
        oval(c, 13, 5, 9, 6.4, -0.3);
      },
      "rgba(255, 236, 200, 0.85)",
      34,
    );
    c.fillStyle = "rgba(255, 110, 80, 0.45)";
    dot(c, 8.6, 3.4, 2.4);
    eye(c, b, 13, -2.6, 4.2, "#2a1016", "rgba(255, 240, 210, 0.9)");
    c.strokeStyle = "#3a1618";
    c.lineWidth = 1.2;
    c.lineCap = "round";
    c.beginPath();
    if (b.panic > 0.5 || b.dead) c.arc(18.4, 5, 1.7, 0, TAU);
    else c.arc(18, 2.6, 2.3, 0.4, 2.3);
    c.stroke();
  },

  // Barn Owl: heart-shaped pale face, golden speckled wings.
  owl(c, b) {
    glow(c, b, "255, 224, 170");
    placed(c, 1, -4, 0, () => {
      c.scale(0.86, 0.86);
      wing(c, b.wing * 0.92 - 0.08, 35, { long: ["#a87444", "#6a4238"], short: ["#b98350", "#8f5f3e"], edge: "rgba(60, 30, 26, 0.35)" });
    });
    for (const [turn, length] of [[0.2, 21], [0, 24], [-0.2, 21]])
      placed(c, -15, 6, turn + b.vy * 0.018, () => {
        feather(c, length, 5);
        c.fillStyle = shade(c, 0, 0, -length, 0, ["#d9a566", "#8a5a3c", "#f3dcb0"]);
        c.fill();
        c.strokeStyle = "rgba(80, 44, 30, 0.4)";
        c.lineWidth = 0.7;
        c.stroke();
      });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(20, -4);
        c.bezierCurveTo(21, -17, 12, -22, 3, -20);
        c.bezierCurveTo(-7, -18, -12, -10, -21, 2);
        c.bezierCurveTo(-20, 12, -8, 18.5, 4, 17);
        c.bezierCurveTo(15, 15, 20, 7, 20, -4);
        c.closePath();
      },
      shade(c, -4, -21, 4, 18, ["#f2c680", "#cf9250", "#8d5a3c"]),
      () => {
        c.fillStyle = shade(c, 8, 0, 0, 18, ["#fffaf0", "#f0d9b8"]);
        oval(c, 7, 13, 16, 10.5, -0.4);
        c.fillStyle = "#a8713f";
        for (const [x, y] of [[-1, 10], [4, 14], [9, 11], [1, 6], [-6, 13], [13, 14]]) dot(c, x, y, 0.95);
        c.fillStyle = "rgba(255, 244, 214, 0.85)";
        for (const [x, y] of [[-5, -11], [-9, -5], [-2, -15], [-12, 1], [-5, -4]]) dot(c, x, y, 1);
      },
      "rgba(255, 246, 214, 0.9)",
      42,
    );
    // The face: a pale heart with a dark edge.
    const heart = (k: number) => {
      c.beginPath();
      c.moveTo(12.5, 6 * k);
      c.bezierCurveTo(12.5 - 14 * k, 0, 12.5 - 14.5 * k, -7 - 9 * k, 12.5 - 7 * k, -7 - 9.4 * k);
      c.bezierCurveTo(12.5 - 3 * k, -7 - 9.6 * k, 12.2, -13, 12.5, -11.6);
      c.bezierCurveTo(12.8, -13, 12.5 + 3 * k, -7 - 9.6 * k, 12.5 + 5.6 * k, -7 - 9 * k);
      c.bezierCurveTo(12.5 + 11 * k, -7 - 7 * k, 12.5 + 10 * k, 1, 12.5, 6 * k);
      c.closePath();
      c.fill();
    };
    c.fillStyle = "#a5693c";
    heart(1.1);
    c.fillStyle = shade(c, 0, -17, 0, 6, ["#ffffff", "#fbeed8"]);
    heart(0.96);
    eye(c, b, 7.6, -6.4, 3.8, "#1f1018", "rgba(214, 170, 120, 0.55)", "rgba(255, 176, 60, 0.95)");
    eye(c, b, 17.4, -6.4, 3.3, "#1f1018", "rgba(214, 170, 120, 0.55)", "rgba(255, 176, 60, 0.95)");
    c.fillStyle = shade(c, 0, -4, 0, 4, ["#ffd6a0", "#d98f5c"]);
    c.beginPath();
    c.moveTo(11.2, -4);
    c.quadraticCurveTo(13, -5.4, 14.6, -4);
    c.quadraticCurveTo(14.6, 1, 12.9, 3.2 + b.panic * 1.6);
    c.quadraticCurveTo(11.2, 1, 11.2, -4);
    c.fill();
    placed(c, -4, 1, 0, () => wing(c, b.wing, 36, { long: ["#d99e5a", "#a06a40", "#6c4236"], short: ["#ffdfa4", "#dba360"], edge: "rgba(80, 40, 30, 0.38)" }));
  },

  // Luna Moth: pale wings that glow, long tails, feathered feelers.
  moth(c, b) {
    glow(c, b, "190, 255, 214", 60, 0.55);
    const wings = (k: number, colors: string[], edge: string, near: boolean) => {
      // The lower wing trails behind with its long tail.
      placed(c, -5, 1, -b.wing * 0.4 + b.vy * 0.01, () => {
        const sway = wave(b, near ? 0 : 1, 210) * 2.4;
        c.scale(k, k);
        c.beginPath();
        c.moveTo(6, -1);
        c.bezierCurveTo(-6, -13, -22, -13, -26, -4);
        c.bezierCurveTo(-29, 4, -33, 9, -44, 15 + sway);
        c.bezierCurveTo(-48, 17 + sway, -49, 22 + sway, -44, 22 + sway);
        c.bezierCurveTo(-33, 21 + sway * 0.6, -25, 14, -20, 10);
        c.bezierCurveTo(-11, 13, 0, 9, 6, 4);
        c.closePath();
        c.fillStyle = shade(c, 4, 0, -42, 18, [colors[0], colors[1], colors[2]]);
        c.fill();
        c.strokeStyle = edge;
        c.lineWidth = 1.1;
        c.stroke();
        c.fillStyle = "#ffe08a";
        oval(c, -17, -1, 3.3, 2.8, 0.3);
        c.fillStyle = "#8a4b86";
        oval(c, -17.4, -0.8, 1.6, 1.4, 0.3);
      });
      placed(c, -1, -3, -0.1 - b.wing * 0.78, () => {
        c.scale(k, k);
        const outline = () => {
          c.beginPath();
          c.moveTo(7, 2);
          c.bezierCurveTo(6, -14, -4, -31, -22, -37);
          c.bezierCurveTo(-29, -39, -34, -36, -32, -31);
          c.bezierCurveTo(-28, -23, -30, -15, -27, -8);
          c.bezierCurveTo(-20, 0, -6, 5, 5, 6);
          c.closePath();
        };
        outline();
        c.fillStyle = shade(c, 4, 0, -30, -26, colors);
        c.fill();
        c.strokeStyle = edge;
        c.lineWidth = 1.2;
        c.stroke();
        // The dark front edge, veins and the eye spot.
        c.strokeStyle = "#a3668f";
        c.lineWidth = 2.6;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(7, 0);
        c.bezierCurveTo(5, -14, -5, -30, -23, -36);
        c.stroke();
        if (near) {
          c.strokeStyle = "rgba(255, 255, 255, 0.6)";
          c.lineWidth = 0.8;
          c.beginPath();
          for (const [x, y] of [[-29, -27], [-28, -17], [-25, -8]]) {
            c.moveTo(3, 0);
            c.quadraticCurveTo(x * 0.5, y * 0.65, x, y);
          }
          c.stroke();
        }
        c.fillStyle = "#ffe08a";
        oval(c, -16, -18, 4, 3.4, 0.6);
        c.fillStyle = "#8a4b86";
        oval(c, -16.4, -17.8, 2.1, 1.8, 0.6);
        c.fillStyle = "#ffffff";
        dot(c, -15.4, -18.8, 0.8);
      });
    };
    placed(c, 5, -2, 0.16, () => wings(0.9, ["#a9e3c6", "#79c4b0", "#4f9a9c"], "rgba(30, 80, 90, 0.4)", false));
    for (const [turn, k] of [[-0.95, 0.9], [-0.6, 1]])
      placed(c, 14, -11, turn + b.panic * 0.2 + wave(b, 2, 260) * 0.04, () => {
        c.strokeStyle = "#e8b765";
        c.lineCap = "round";
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(8 * k, -4, 15 * k, 1);
        c.stroke();
        c.lineWidth = 0.9;
        c.beginPath();
        for (let i = 1; i < 6; i += 1) {
          const x = i * 2.5 * k;
          c.moveTo(x, -2.4 + i * 0.25);
          c.lineTo(x + 2.4, -7.4 + i * 0.9);
          c.moveTo(x, -2.4 + i * 0.25);
          c.lineTo(x + 2.8, 2.6);
        }
        c.stroke();
      });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(21, -4);
        c.bezierCurveTo(21, -14, 12, -16.5, 5, -13);
        c.bezierCurveTo(-3, -11, -12, -4, -19, 7);
        c.bezierCurveTo(-12, 13, 0, 14, 8, 11);
        c.bezierCurveTo(16, 9, 21, 3, 21, -4);
        c.closePath();
      },
      shade(c, 4, -15, 0, 14, ["#fffdf2", "#f2ead6", "#c2b3b8"]),
      () => {
        // Fur: a thick collar and soft rings toward the tail.
        c.fillStyle = "#fff8dc";
        oval(c, 4, -2, 6, 13, 0.35);
        c.strokeStyle = "rgba(150, 110, 140, 0.42)";
        c.lineWidth = 1.4;
        c.beginPath();
        for (let i = 0; i < 4; i += 1) {
          c.moveTo(-3 - i * 4, -10 + i * 3.6);
          c.quadraticCurveTo(-1 - i * 4, 1 + i * 1.6, -5 - i * 3.6, 15);
        }
        c.stroke();
      },
      "rgba(255, 255, 255, 0.95)",
      40,
    );
    c.fillStyle = "rgba(255, 140, 170, 0.45)";
    oval(c, 16.5, 1.5, 2.6, 1.9);
    eye(c, b, 13.4, -4.6, 4.2, "#2a1838", "rgba(255, 255, 255, 0.9)", "rgba(140, 240, 200, 0.85)");
    wings(1, ["#dcffe6", "#9eeec6", "#5fc4b0"], "rgba(40, 110, 110, 0.42)", true);
  },

  // Clockwork Wren: brass plates and rivets, a wheel in its shoulder and a key that never stops turning.
  "clockwork-bird"(c, b) {
    glow(c, b, "255, 214, 140", 54, 0.45);
    const turn = (b.now / 1885) * TAU;
    const metal = { long: ["#ffe3a0", "#c98a3c", "#7d4a26"], short: ["#fff0c2", "#d99c4a"], edge: "rgba(70, 34, 14, 0.6)" };
    placed(c, 2, -5, 0, () => {
      c.scale(0.86, 0.86);
      wing(c, b.wing * 0.92 - 0.08, 33, { long: ["#b9793a", "#6b3f26"], short: ["#c98a42", "#9a5f30"], edge: "rgba(50, 22, 12, 0.6)" }, 5);
    });
    // The key in its back, seen from the side: it narrows and widens as it turns.
    placed(c, -7, -13, -0.5, () => {
      c.fillStyle = "#8a5228";
      c.fillRect(-1.5, -7, 3, 9);
      const wide = 2.2 + 6 * Math.abs(Math.cos(turn));
      c.beginPath();
      c.ellipse(-wide * 0.72, -11, wide, 5, 0, 0, TAU);
      c.ellipse(wide * 0.72, -11, wide, 5, 0, 0, TAU);
      c.fillStyle = shade(c, 0, -16, 0, -6, ["#ffe9ae", "#c07f34"]);
      c.fill();
      c.fillStyle = "#6b3a20";
      oval(c, -wide * 0.78, -11, wide * 0.45, 2.2);
      oval(c, wide * 0.78, -11, wide * 0.45, 2.2);
    });
    for (const [at, length] of [[0.24, 20], [0, 24], [-0.24, 21]])
      placed(c, -15, 3, at + b.vy * 0.018, () => {
        feather(c, length, 4.2);
        c.fillStyle = shade(c, 0, 0, -length, 0, ["#e8b25c", "#8a5228"]);
        c.fill();
        c.strokeStyle = "rgba(60, 28, 12, 0.6)";
        c.lineWidth = 0.9;
        c.stroke();
      });
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(21, -6);
        c.bezierCurveTo(20, -17, 10, -20, 1, -18);
        c.bezierCurveTo(-9, -15, -13, -7, -21, 1);
        c.bezierCurveTo(-20, 10, -9, 17, 3, 16);
        c.bezierCurveTo(15, 15, 21, 5, 21, -6);
        c.closePath();
      },
      shade(c, -4, -20, 5, 17, ["#fff0bf", "#e5ae55", "#a5682f", "#6e4024"]),
      () => {
        c.fillStyle = shade(c, 14, -4, 2, 17, ["#ffd2a0", "#d9834c", "#8f4a34"]);
        oval(c, 11, 8, 16, 11, -0.5);
        // Seams between the plates, each row held by rivets.
        c.strokeStyle = "rgba(76, 36, 16, 0.7)";
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(3, -20);
        c.quadraticCurveTo(7, -6, 0, 18);
        c.moveTo(-10, -14);
        c.quadraticCurveTo(-6, 0, -12, 16);
        c.moveTo(5, -1);
        c.quadraticCurveTo(14, 0, 22, -2);
        c.stroke();
        c.fillStyle = "#fff3cc";
        for (const [x, y] of [[1, -14], [3, -7], [1.6, 7], [-1, 13], [-11, -9], [-10, 8]]) dot(c, x, y, 1.1);
      },
      "rgba(255, 252, 226, 0.95)",
      44,
    );
    beak(c, b, 19, -5, 10, ["#fff0c2", "#b97a38"], "#7d4a26");
    // A round lens for an eye.
    c.fillStyle = shade(c, 6, -14, 15, -2, ["#fff3cc", "#9a5f30"]);
    dot(c, 11, -8, 6.6);
    eye(c, b, 11, -8, 4.3, "#1e1420", "rgba(120, 220, 230, 0.9)", "rgba(120, 236, 240, 0.95)");
    placed(c, -3, 0, 0, () => wing(c, b.wing, 34, metal, 6));
    placed(c, -1, -1, turn / 2, () => {
      c.fillStyle = "#fff0c2";
      c.beginPath();
      for (let i = 0; i < 32; i += 1) {
        const [a, r] = [((i + 0.5) / 32) * TAU, i % 4 < 2 ? 7.4 : 5.6];
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(76, 36, 16, 0.7)";
      c.lineWidth = 0.9;
      c.stroke();
      c.fillStyle = "#a5682f";
      for (let i = 0; i < 4; i += 1) dot(c, Math.cos((i / 4) * TAU) * 3.2, Math.sin((i / 4) * TAU) * 3.2, 1.2);
      c.fillStyle = "#6e4024";
      dot(c, 0, 0, 1.4);
    });
  },

  // Paper Crane: one sheet of patterned paper, every fold its own shade.
  "paper-crane"(c, b) {
    glow(c, b, "255, 220, 228", 54, 0.5);
    const facet = (points: number[], fill: string | CanvasGradient) => {
      c.beginPath();
      for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = "rgba(110, 20, 50, 0.35)";
      c.lineWidth = 0.8;
      c.stroke();
    };
    const tip = -3 + b.wing * 32;
    const nod = b.vy * 0.12;
    facet([6, -3, -10, 0, -24, tip * 0.94 - 5, -9, tip * 0.5 - 5], shade(c, 0, 0, -20, tip, ["#d6476a", "#a02a54"]));
    // Tail and neck, folded up from the same sheet.
    facet([-6, 1, -40, -17 - nod, -3, 9], shade(c, -4, 4, -38, -16, ["#e8557a", "#ff9db4"]));
    facet([-3, 9, -40, -17 - nod, -14, 6], "#b93260");
    facet([4, 8, 9, -4, 23, -22 + nod], shade(c, 6, 4, 22, -20, ["#f2708f", "#ffc0ce"]));
    facet([4, 8, 23, -22 + nod, 14, 0], "#c23c66");
    facet([23, -22 + nod, 17, -14 + nod, 36, -11 + nod], "#fff1f0");
    facet([23, -22 + nod, 36, -11 + nod, 27, -19.5 + nod], "#e8557a");
    // The body: a lit upper and a shaded lower fold.
    facet([-13, 2, 3, -8, 14, 3, 0, 6], shade(c, 0, -8, 0, 6, ["#ffc4d0", "#f27a97"]));
    facet([-13, 2, 0, 6, 14, 3, 1, 17], shade(c, 0, 3, 0, 17, ["#d94a70", "#8f2450"]));
    if (b.dead || b.blink) {
      c.strokeStyle = "#4a1230";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(22.6, -17 + nod);
      c.lineTo(26.6, -15.6 + nod);
      c.stroke();
    } else {
      c.fillStyle = "#4a1230";
      dot(c, 24.8, -16.4 + nod, 1.7 + b.panic * 0.6);
      c.fillStyle = "#ffffff";
      dot(c, 25.3, -17 + nod, 0.6);
    }
    // The near wing carries the pattern: gold waves on red, a white edge.
    const near = [9, 1, -13, 4, -31, tip + 2, -13, tip * 0.42 - 1];
    facet(near, shade(c, 4, 0, -26, tip, ["#ff8ca6", "#ea4d74", "#c22e5e"]));
    c.save();
    c.beginPath();
    for (let i = 0; i < near.length; i += 2) c.lineTo(near[i], near[i + 1]);
    c.closePath();
    c.clip();
    c.strokeStyle = "#ffd98a";
    c.lineWidth = 1;
    c.beginPath();
    for (let row = 0; row < 4; row += 1)
      for (let i = 0; i < 4; i += 1) {
        const [k, x] = [(row + 0.6) / 4, 3 - row * 8.4 + (i - 1.5) * 1.4];
        const y = tip * k + (i - 1.5) * 7.6;
        c.moveTo(x + 4, y);
        c.arc(x, y, 4, 0, Math.PI, true);
        c.moveTo(x + 1.9, y);
        c.arc(x, y, 1.9, 0, Math.PI, true);
      }
    c.stroke();
    c.restore();
    c.strokeStyle = "rgba(255, 255, 255, 0.95)";
    c.lineWidth = 1.5;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(9, 1);
    c.lineTo(-13, tip * 0.42 - 1);
    c.lineTo(-31, tip + 2);
    c.stroke();
  },
  "ink-crane"(c, b) {
    glow(c, b, "255, 248, 226", 54, 0.55);
    const nod = b.vy * 0.1;
    placed(c, 3, -5, 0, () => {
      c.scale(0.86, 0.86);
      wing(c, b.wing * 0.92 - 0.08, 38, { long: ["#6e6660", "#38322f"], short: ["#cfc6b6", "#a89e8e"], edge: "rgba(30, 24, 22, 0.35)" });
    });
    // Legs trail straight behind.
    c.lineCap = "round";
    c.strokeStyle = "#3a3432";
    c.lineWidth = 1.7;
    c.beginPath();
    c.moveTo(-13, 5);
    c.quadraticCurveTo(-26, 7 - nod, -39, 4 - nod * 2);
    c.moveTo(-13, 7);
    c.quadraticCurveTo(-25, 10 - nod, -37, 8 - nod * 2);
    c.stroke();
    // A bustle of dark plumes over the tail.
    for (const [a, long] of [[0.18, 17], [-0.02, 19], [-0.22, 16]])
      placed(c, -9, 2, a, () => {
        feather(c, long, 3.4);
        c.fillStyle = shade(c, 0, 0, -long, 0, ["#6a625c", "#1c1a1a"]);
        c.fill();
      });
    // Neck: black below, white above, in one S.
    c.beginPath();
    c.moveTo(8, -6);
    c.bezierCurveTo(17, -11, 19, -2 + nod * 0.4, 27, -9 + nod);
    c.lineTo(29, -4 + nod);
    c.bezierCurveTo(21, 5, 15, 2, 9, 6);
    c.closePath();
    c.fillStyle = shade(c, 8, -8, 14, 5, ["#ffffff", "#5a524e", "#1c1a1a"]);
    c.fill();
    body(
      c,
      () => {
        c.beginPath();
        c.moveTo(14, -3);
        c.bezierCurveTo(10, -13, -4, -13, -17, 0);
        c.bezierCurveTo(-10, 12, 6, 13, 14, -3);
        c.closePath();
      },
      shade(c, 0, -12, 0, 12, ["#ffffff", "#f6eee0", "#c4b8a8"]),
      () => {
        c.strokeStyle = "rgba(90, 76, 66, 0.3)";
        c.lineWidth = 0.8;
        c.beginPath();
        for (let i = 0; i < 5; i += 1) {
          c.moveTo(6 - i * 4.4, 1 + (i % 2));
          c.quadraticCurveTo(2 - i * 4.4, 6, -3 - i * 4, 5);
        }
        c.stroke();
      },
      "rgba(255, 255, 255, 0.95)",
    );
    // Head, the red crown and a long beak.
    c.beginPath();
    c.moveTo(33, -8 + nod);
    c.lineTo(46, -4.6 + nod);
    c.lineTo(33, -4.4 + nod);
    c.closePath();
    c.fillStyle = shade(c, 33, 0, 46, 0, ["#8a8068", "#4e4a3c"]);
    c.fill();
    c.fillStyle = "#26221f";
    oval(c, 30, -6.6 + nod, 5.6, 4.6, 0.1);
    c.fillStyle = "#fffaf0";
    c.beginPath();
    c.moveTo(25, -9 + nod);
    c.quadraticCurveTo(30, -12 + nod, 32, -7 + nod);
    c.quadraticCurveTo(28, -5 + nod, 24, -6 + nod);
    c.fill();
    c.fillStyle = "#d63a24";
    c.beginPath();
    c.moveTo(26.4, -10 + nod);
    c.quadraticCurveTo(30.4, -14.4 + nod, 34.6, -8.4 + nod);
    c.quadraticCurveTo(31, -9.4 + nod, 26.4, -10 + nod);
    c.fill();
    if (b.dead || b.blink) {
      c.strokeStyle = "#fffaf0";
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(30.4, -6.6 + nod);
      c.lineTo(33.4, -6 + nod);
      c.stroke();
    } else {
      c.fillStyle = "#fffaf0";
      dot(c, 32, -6.6 + nod, 1.7 + b.panic * 0.7);
      c.fillStyle = "#141010";
      dot(c, 32.4, -6.6 + nod, 1);
    }
    placed(c, 3, -4, 0, () => wing(c, b.wing, 38, { long: ["#4a4442", "#171515"], short: ["#ffffff", "#e9dfce"], edge: "rgba(30, 24, 22, 0.45)" }));
  },
};

/** What the particles of a crash are made of: the flyer's own colors. */
const BITS: Record<string, string[]> = {
  "": ["#ffb765", "#f5793f", "#fff3d2"],
  swallow: ["#8fb2f2", "#4a6cc0", "#ff9a58"],
  firebird: ["#ffe28a", "#ffa63d", "#e2503c"],
  bee: ["#ffc02e", "#3a2030", "#fff0c0"],
  bat: ["#a678dc", "#5b3a92", "#e8c8f2"],
  ghost: ["#ffffff", "#cdd5fb", "#a9b2f5"],
  "paper-plane": ["#ffffff", "#d5e0f3", "#e2483f"],
  fish: ["#7fe0f2", "#2f94cc", "#ffc774"],
  rocket: ["#ff8a2a", "#ffe98a", "#eef0f8"],
  dragon: ["#8ff0a4", "#36b277", "#ffb84c"],
  jellyfish: ["#ffb8e6", "#b69cff", "#ffffff"],
  "maple-seed": ["#ffd98a", "#ee9a44", "#a0522c"],
  owl: ["#ffdfa4", "#cf9250", "#fffaf0"],
  moth: ["#eafff0", "#a8f0d0", "#a3668f"],
  "clockwork-bird": ["#ffe3a0", "#c98a3c", "#7d4a26"],
  "paper-crane": ["#ff8ca6", "#d94a70", "#ffd98a"],
  "ink-crane": ["#fffaf0", "#2a2624", "#d63a24"],
};
export const flyerBits = (theme: FlutterTheme) => BITS[theme.character] ?? BITS[""];

/** The equipped flyer round 0,0. */
export function drawCharacter(c: Ctx, theme: FlutterTheme, wingAt: number, dead: boolean, now: number, animate: boolean, mood: FlyerMood = CALM) {
  c.lineJoin = "round";
  (BIRDS[theme.character] ?? BIRDS[""])(c, { ...mood, wing: wingAt, dead, now: animate ? now : 800, pen: Boolean(extras(c).panorama) });
}
