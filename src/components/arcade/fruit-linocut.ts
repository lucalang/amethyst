import { mix } from "./engine";
import { BOMB_RADIUS, blank, blend, boardGrain, clipRound, css, fleshColor, fleshMarks, forms, leafColor, light, livePen, outerMarks, paintMarks, pictures, rnd, skinColor, skinMarks, SPARK, steps, TAU, type Ctx, type Mark, type Rgb, type Technique } from "./fruit-kit";
import { blotPath } from "./fruit-juice";
import { drawBackdropMotion, drawBlade, drawJuice, drawSplats, paintBackdrop, type FruitKind, type FruitTheme } from "./fruit-look";

/**
 * Fruit Slice's Linocut Print. Two plates per picture: a flat color, set down slightly beside its place, and black ink
 * over it. Shadow is solid ink with light carved back out of it, in strokes that swell and taper like a gouge.
 */

const INK = "#231a2e";
const INK_RGB: Rgb = [35, 26, 46];
const PAPER: Rgb = [241, 230, 204];
const picture = pictures(160);
const plain = (theme: FruitTheme): FruitTheme => ({ ...theme, style: "smooth" });
/** Printing colors are few and a little earthy. */
const printed = (color: string) => mix(color, "#c9a26a", 0.14);

function plate(key: string, half: number, scale: number, paint: (c: Ctx) => void) {
  const k = steps(scale);
  return picture(`${key}@${k}`, () => {
    const [canvas, c] = blank(half * 2 * k, half * 2 * k);
    c.setTransform(k, 0, 0, k, half * k, half * k);
    c.lineCap = c.lineJoin = "round";
    paint(c);
    worn(c, half, half * 0.8);
    return canvas;
  });
}
const put = (c: Ctx, canvas: HTMLCanvasElement, half: number) => c.drawImage(canvas, -half, -half, half * 2, half * 2);

/** Specks where the ink did not take. */
function worn(c: Ctx, half: number, count: number) {
  c.save();
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < count; i += 1) {
    c.globalAlpha = 0.35 + rnd(i, 4) * 0.5;
    c.beginPath();
    c.arc((rnd(i, 1) * 2 - 1) * half, (rnd(i, 2) * 2 - 1) * half, 0.3 + rnd(i, 3) ** 3 * 1.1, 0, TAU);
    c.fill();
  }
  c.restore();
}

/** One cut of the gouge along an arc: starts as a point, swells, ends as a point. */
function gouge(c: Ctx, x: number, y: number, r: number, from: number, to: number, wide: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i <= 12; i += 1) c.lineTo(x + Math.cos(from + ((to - from) * i) / 12) * (r + wide * Math.sin((i / 12) * Math.PI)), y + Math.sin(from + ((to - from) * i) / 12) * (r + wide * Math.sin((i / 12) * Math.PI)));
  for (let i = 12; i >= 0; i -= 1) c.lineTo(x + Math.cos(from + ((to - from) * i) / 12) * (r - wide * 0.6 * Math.sin((i / 12) * Math.PI)), y + Math.sin(from + ((to - from) * i) / 12) * (r - wide * 0.6 * Math.sin((i / 12) * Math.PI)));
  c.fill();
}

const wobbly = (c: Ctx, r: number, seed: number, to = TAU) => {
  c.beginPath();
  for (let i = 0; i <= 60; i += 1) {
    const a = (i / 60) * to;
    const d = r * (1 + Math.sin(a * 3 + seed) * 0.012 + Math.sin(a * 7 + seed * 2) * 0.009);
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
};

/** The key block of a ball: a heavy shadow with light cut out of it, and strokes across the lit side. */
function carved(c: Ctx, r: number, color: string, seed: number) {
  c.save();
  clipRound(c, r);
  c.fillStyle = INK;
  c.beginPath();
  c.rect(-r * 2, -r * 2, r * 4, r * 4);
  c.ellipse(-r * 0.3, -r * 0.34, r * 1.06, r * 1.02, 0.7, 0, TAU, true);
  c.fill();
  // Cuts along the edge of the shadow, longer and shorter by turns.
  for (let i = 0; i < 15; i += 1) {
    const a = -0.62 + i * 0.2;
    const [d, long] = [r * (0.74 + rnd(i, seed) * 0.05), r * (0.2 + (i % 2) * 0.11)];
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    c.fillStyle = i % 2 ? color : INK;
    c.beginPath();
    c.moveTo(ux * (d - (i % 2 ? 0 : long * 0.8)), uy * (d - (i % 2 ? 0 : long * 0.8)));
    c.lineTo(ux * d + -uy * r * 0.04, uy * d + ux * r * 0.04);
    c.lineTo(ux * (d + (i % 2 ? long : 0)), uy * (d + (i % 2 ? long : 0)));
    c.lineTo(ux * d + uy * r * 0.04, uy * d - ux * r * 0.04);
    c.fill();
  }
  for (let i = 0; i < 3; i += 1) gouge(c, r * 0.18, r * 0.2, r * (0.78 + i * 0.13), Math.PI * (1.08 + i * 0.03), Math.PI * (1.42 - i * 0.05), r * 0.032, css(PAPER));
  c.restore();
  c.strokeStyle = INK;
  c.lineWidth = r * 0.13;
  wobbly(c, r * 0.97, seed);
  c.stroke();
}

const flat = (marks: Mark[]): Mark[] => marks.map((mark) => ({ ...mark, fill: mark.fill && printed(mark.fill), line: mark.line && printed(mark.line) }));

function fruit(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const half = r * 1.45;
  put(
    c,
    plate(`f|${kind.skin}|${theme.skin}`, half, scale, (g) => {
      const color = printed(skinColor(kind, theme.skin));
      for (const mark of outerMarks(kind)) {
        g.save();
        g.scale(r, r);
        paintMarks(g, [{ path: mark.path, line: INK, width: 0.12 }, ...flat([mark])]);
        g.restore();
      }
      if (kind.leaf) {
        const { leaf, vein, stem } = forms();
        g.save();
        g.scale(r, r);
        paintMarks(g, [{ path: stem, line: INK, width: 0.17 }, { path: leaf, line: INK, width: 0.14 }, { path: leaf, fill: printed(leafColor(theme.skin)) }, { path: vein, line: INK, width: 0.06 }]);
        g.restore();
      }
      // The color plate slipped a little; bare paper shows at the upper left.
      g.fillStyle = css(PAPER);
      wobbly(g, r * 0.98, 2);
      g.fill();
      g.save();
      clipRound(g, r);
      g.translate(r * 0.045, r * 0.06);
      g.fillStyle = color;
      wobbly(g, r, 5);
      g.fill();
      g.clip();
      g.scale(r, r);
      paintMarks(g, flat(skinMarks(kind, theme.skin)));
      g.restore();
      carved(g, r, color, r + kind.skin.charCodeAt(2));
    }),
    half,
  );
}

function half(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const size = r * 1.25;
  put(
    c,
    plate(`h|${kind.skin}|${theme.skin}`, size, scale, (g) => {
      const bowl = (d: number) => {
        g.beginPath();
        g.arc(0, 0, d, 0, Math.PI);
        g.closePath();
      };
      g.save();
      bowl(r);
      g.clip();
      g.fillStyle = printed(skinColor(kind, theme.skin));
      g.fillRect(-r, 0, r * 2, r);
      g.scale(r, r);
      const marks = flat(fleshMarks(kind, theme.skin));
      paintMarks(g, marks);
      // Everything inside the rind gets a cut line of ink around it.
      g.strokeStyle = INK;
      g.lineWidth = 0.028;
      for (const mark of marks.slice(1)) if (!mark.faint && mark.fill) g.stroke(mark.path);
      g.restore();
      for (let i = 0; i < 3; i += 1) gouge(g, 0, 0, r * (0.93 - i * 0.03), 0.3 + i * 0.12, 1.25 - i * 0.1, r * 0.022, INK);
      const wet = printed(mix(fleshColor(kind, theme.skin), "#ffffff", 0.6));
      g.fillStyle = wet;
      g.fillRect(-r * 0.8, r * 0.05, r * 1.1, r * 0.035);
      g.strokeStyle = INK;
      g.lineWidth = r * 0.12;
      bowl(r * 0.98);
      g.stroke();
    }),
    size,
  );
}

function bomb(c: Ctx, _theme: FruitTheme, now: number, animate: boolean, scale: number) {
  const r = BOMB_RADIUS;
  const size = r * 1.9;
  c.save();
  // Red rays, printed around it, turn slowly.
  c.rotate(animate ? now / 2600 : 0);
  c.fillStyle = "#d8392c";
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU;
    const long = r * (i % 2 ? 1.42 : 1.6);
    c.beginPath();
    c.moveTo(Math.cos(a - 0.1) * r * 1.13, Math.sin(a - 0.1) * r * 1.13);
    c.lineTo(Math.cos(a) * long, Math.sin(a) * long);
    c.lineTo(Math.cos(a + 0.1) * r * 1.13, Math.sin(a + 0.1) * r * 1.13);
    c.fill();
  }
  c.restore();
  put(
    c,
    plate("bomb", size, scale, (g) => {
      const { cap, fuse, cross } = forms();
      g.save();
      g.scale(r, r);
      paintMarks(g, [{ path: fuse, line: INK, width: 0.2 }, { path: fuse, line: css(PAPER), width: 0.07 }, { path: cap, fill: INK }]);
      g.restore();
      g.fillStyle = INK;
      wobbly(g, r * 1.02, 4);
      g.fill();
      for (let i = 0; i < 4; i += 1) gouge(g, 0, 0, r * (0.84 - i * 0.13), Math.PI * (1.08 + i * 0.04), Math.PI * (1.46 - i * 0.05), r * 0.032, css(PAPER));
      for (let i = 0; i < 3; i += 1) gouge(g, 0, 0, r * (0.86 - i * 0.12), 0.2 + i * 0.1, 1.2 - i * 0.1, r * 0.022, "#8a7f94");
      g.save();
      g.scale(r, r);
      paintMarks(g, [{ path: cross, line: INK, width: 0.44 }, { path: cross, line: "#e2402f", width: 0.24 }]);
      g.restore();
    }),
    size,
  );
  const beat = animate ? Math.floor(now / 110) % 2 : 0;
  c.save();
  c.translate(SPARK[0] * r, SPARK[1] * r);
  c.rotate(beat * 0.4);
  for (const [d, color] of [[11, INK], [8.4, "#f0a52c"], [4, css(PAPER)]] as const) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 12; i += 1) c.lineTo(Math.cos((i / 12) * TAU) * (i % 2 ? d * 0.45 : d), Math.sin((i / 12) * TAU) * (i % 2 ? d * 0.45 : d));
    c.fill();
  }
  c.restore();
}

/** Things that move: solid printing color with an ink line. Faint colors are left off, a press has none. */
const printPen = (c: Ctx, line: number, least = 0.3) =>
  livePen(c, {
    fill(g, color) {
      if (color.alpha < least) return;
      g.strokeStyle = INK;
      g.lineJoin = "round";
      g.lineWidth = line * 2;
      g.stroke();
      g.fillStyle = css(blend(color.rgb, [201, 162, 106], light(color.rgb) > 0.9 ? 0.06 : 0.12));
      g.fill();
    },
    stroke(g, color) {
      if (color.alpha < least) return;
      const width = g.lineWidth;
      g.strokeStyle = INK;
      g.lineWidth = width + line * 2;
      g.stroke();
      g.strokeStyle = css(color.rgb);
      g.lineWidth = width;
      g.stroke();
    },
  });

function backdrop(theme: FruitTheme, w: number, h: number, scale: number) {
  const [canvas, c] = blank(Math.round(w * scale), Math.round(h * scale));
  c.scale(canvas.width / w, canvas.height / h);
  c.lineCap = c.lineJoin = "round";
  if (theme.background === "default") {
    c.fillStyle = "#b9844e";
    c.fillRect(0, 0, w, h);
    const { lines, knots } = boardGrain(w, h);
    // The grain is what the gouge left standing.
    for (const { path, at } of lines) {
      for (const [color, wide, on, off] of [["#cb9a60", 6, 150, 120], ["#7a4a34", 2.4, 230, 40], ["#4e2c2c", 3.8, 60, 210]] as const) {
        c.strokeStyle = color;
        c.lineWidth = wide * (0.7 + rnd(at, wide) * 0.6);
        c.setLineDash([on * (0.5 + rnd(at, on)), off]);
        c.lineDashOffset = rnd(at, off) * 300;
        c.stroke(path);
      }
    }
    c.setLineDash([]);
    for (const { x, y, r } of knots)
      for (const [d, color] of [[1, "#4e2c2c"], [0.74, "#b9844e"], [0.52, "#4e2c2c"], [0.26, "#b9844e"]] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.ellipse(x, y, r * d * 1.3, r * d * 0.72, 0.08, 0, TAU);
        c.fill();
      }
  } else
    paintBackdrop(
      livePen(c, {
        bands: 4,
        fill(g, color, box) {
          if (color.alpha < 0.12) return;
          // Four strengths of each color, then ink around whatever is big enough to carve.
          const level = Math.round(light(color.rgb) * 4) / 4;
          g.fillStyle = css(blend(blend(color.rgb, level < 0.3 ? INK_RGB : PAPER, level < 0.3 ? 0.3 : 0.12), [201, 162, 106], 0.12), color.alpha > 0.5 ? 1 : color.alpha + 0.2);
          g.fill();
          const small = Math.min(box.x1 - box.x0, box.y1 - box.y0);
          if (color.alpha < 0.5 || small < 8 || small > h * 0.6) return;
          g.strokeStyle = INK;
          g.lineWidth = Math.min(4, 1.4 + small * 0.04);
          g.stroke();
        },
        stroke(g, color) {
          if (color.alpha < 0.3) return;
          g.strokeStyle = light(color.rgb) < 0.5 ? INK : css(color.rgb);
          g.lineWidth += 0.8;
          g.stroke();
        },
      }),
      plain(theme),
      w,
      h,
    );
  // Ridges the gouge missed run over the whole block.
  for (let i = 0; i < (w * h) / 2100; i += 1) {
    const [x, y, long] = [rnd(i, 1) * w, rnd(i, 2) * h, 7 + rnd(i, 3) * 26];
    const a = Math.sin(x / 210) * 0.5 + Math.cos(y / 160) * 0.5;
    c.fillStyle = i % 2 ? "rgba(35,26,46,.2)" : "rgba(241,230,204,.17)";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * long * 0.5 - Math.sin(a) * 1.5, y + Math.sin(a) * long * 0.5 + Math.cos(a) * 1.5);
    c.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
    c.lineTo(x + Math.cos(a) * long * 0.5 + Math.sin(a) * 1.5, y + Math.sin(a) * long * 0.5 - Math.cos(a) * 1.5);
    c.fill();
  }
  for (let i = 0; i < (w * h) / 900; i += 1) {
    c.fillStyle = css(PAPER, 0.16 + rnd(i, 7) * 0.4);
    c.fillRect(rnd(i, 5) * w, rnd(i, 6) * h, 0.7 + rnd(i, 8) * 1.3, 0.7 + rnd(i, 9) * 1.3);
  }
  // The sheet is larger than the block.
  c.fillStyle = css(PAPER);
  c.beginPath();
  c.rect(-5, -5, w + 10, h + 10);
  const edge = (n: number) => 11 + Math.sin(n * 0.9) * 0.8 + rnd(Math.floor(n * 2), 3) * 2.4;
  for (let x = 12; x < w - 12; x += 7) c.lineTo(x, edge(x));
  for (let y = 12; y < h - 12; y += 7) c.lineTo(w - edge(y + 50), y);
  for (let x = w - 12; x > 12; x -= 7) c.lineTo(x, h - edge(x + 90));
  for (let y = h - 12; y > 12; y -= 7) c.lineTo(edge(y + 130), y);
  c.closePath();
  c.fill("evenodd");
  return canvas;
}

export const linocut: Technique = {
  backdrop,
  motion: (c, theme, w, h, now) => drawBackdropMotion(printPen(c, 0.9, 0.5), plain(theme), w, h, now),
  fruit,
  half,
  bomb,
  blade: (c, points, now, ms, theme) => drawBlade(printPen(c, 1.5, 0.34), points, now, ms, plain(theme)),
  juice: (c, particles) => drawJuice(printPen(c, 1.1), particles),
  splats(c, splats) {
    for (const s of splats) {
      const seed = Math.floor(s.blobs[0].rot * 7);
      const fade = Math.min(1, s.life * 2.4);
      c.save();
      c.globalAlpha = fade * 0.8;
      c.fillStyle = printed(s.color);
      c.beginPath();
      blotPath(c, s.x + 1.5, s.y + 2, 36, seed);
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      blotPath(c, s.x, s.y, 36, seed);
      c.stroke();
      for (let i = 0; i < 4; i += 1) gouge(c, s.x, s.y, 11 + i * 4.5, 0.2 + i * 0.1, 1.5 - i * 0.1, 0.9, INK);
      c.restore();
    }
    drawSplats(
      livePen(c, {
        fill(g, color) {
          if (color.alpha < 0.6) return;
          g.strokeStyle = INK;
          g.lineWidth = 1.8;
          g.stroke();
          g.fillStyle = css(color.rgb);
          g.fill();
        },
        stroke: (g) => g.stroke(),
      }),
      splats,
    );
  },
};
