import { mix } from "./engine";
import { BOMB_RADIUS, blank, blend, boardGrain, clipRound, css, fleshMarks, forms, leafColor, livePen, outerMarks, pictures, rnd, skinColor, skinMarks, SPARK, steps, TAU, type Ctx, type Mark, type Technique } from "./fruit-kit";
import { blotPath, drawLeftovers } from "./fruit-juice";
import { drawBackdropMotion, drawBlade, drawJuice, paintBackdrop, type FruitKind, type FruitTheme } from "./fruit-look";

/**
 * Fruit Slice's Cut Paper: everything is snipped from colored card and stacked in layers. Each layer has the pale edge
 * of the cut, throws a shadow on the one below, and shows the fibres of the sheet it came from.
 */

const picture = pictures(160);
const plain = (theme: FruitTheme): FruitTheme => ({ ...theme, style: "smooth" });
const SHADOW = "rgba(30,14,48,.5)";

/** Lets everything drawn next lie `height` world px above what is there. */
function raise(c: Ctx, height: number) {
  const m = c.getTransform();
  const k = Math.hypot(m.a, m.b);
  c.shadowColor = SHADOW;
  c.shadowBlur = height * 1.5 * k;
  c.shadowOffsetX = height * 0.55 * k;
  c.shadowOffsetY = height * 0.95 * k;
}

/** Fibres and tooth of the sheet, only where there is paper. */
function fibres(canvas: HTMLCanvasElement, k: number) {
  const c = canvas.getContext("2d")!;
  c.save();
  c.setTransform(k, 0, 0, k, 0, 0);
  c.globalCompositeOperation = "source-atop";
  const [w, h] = [canvas.width / k, canvas.height / k];
  for (let i = 0; i < (w * h) / 26; i += 1) {
    const [x, y, a] = [rnd(i, 1) * w, rnd(i, 2) * h, rnd(i, 3) * TAU];
    const long = 1.5 + rnd(i, 4) * 5;
    c.strokeStyle = i % 2 ? "rgba(255,255,255,.13)" : "rgba(40,16,50,.09)";
    c.lineWidth = 0.5;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * long * 0.5 + 0.8, y + Math.sin(a) * long * 0.5, x + Math.cos(a) * long, y + Math.sin(a) * long);
    c.stroke();
  }
  c.restore();
}

function collage(key: string, half: number, scale: number, paint: (c: Ctx) => void) {
  const k = steps(scale);
  return picture(`${key}@${k}`, () => {
    const [canvas, c] = blank(half * 2 * k, half * 2 * k);
    c.setTransform(k, 0, 0, k, half * k, half * k);
    c.lineCap = c.lineJoin = "round";
    paint(c);
    fibres(canvas, k);
    return canvas;
  });
}
const put = (c: Ctx, canvas: HTMLCanvasElement, half: number) => c.drawImage(canvas, -half, -half, half * 2, half * 2);

/** A piece of card: a hair of pale edge around its color. In fruit radii. */
function piece(c: Ctx, path: Path2D, color: string, height: number, edge = 0.03) {
  c.save();
  raise(c, height);
  c.fillStyle = c.strokeStyle = mix(color, "#ffffff", 0.55);
  c.lineWidth = edge * 2;
  c.stroke(path);
  c.restore();
  c.fillStyle = mix(color, "#ffffff", 0.55);
  c.fill(path);
  c.fillStyle = color;
  c.save();
  c.translate(edge * 0.35, edge * 0.45);
  c.fill(path);
  c.restore();
}

function layers(c: Ctx, marks: Mark[], height: number) {
  for (const mark of marks) {
    if (mark.faint) continue;
    if (mark.fill) piece(c, mark.path, mark.fill, height, 0.018);
    if (mark.line) {
      c.save();
      raise(c, height * 0.7);
      c.strokeStyle = mark.line;
      c.lineWidth = Math.max(0.055, mark.width ?? 0.05);
      c.stroke(mark.path);
      c.restore();
    }
  }
}

const disc = (r = 1) => {
  // Cut by hand: many short straight snips.
  const path = new Path2D();
  for (let i = 0; i < 26; i += 1) path.lineTo(Math.cos((i / 26) * TAU) * r * (0.985 + rnd(i, 3) * 0.03), Math.sin((i / 26) * TAU) * r * (0.985 + rnd(i, 3) * 0.03));
  path.closePath();
  return path;
};

function fruit(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const half = r * 1.5;
  put(
    c,
    collage(`f|${kind.skin}|${theme.skin}`, half, scale, (g) => {
      g.scale(r, r);
      const base = skinColor(kind, theme.skin);
      const lift = 0.055;
      layers(g, outerMarks(kind), lift);
      if (kind.leaf) {
        const { leaf, vein, stem } = forms();
        layers(g, [{ path: stem, line: "#7a4d30", width: 0.13 }, { path: leaf, fill: leafColor(theme.skin) }, { path: vein, line: mix(leafColor(theme.skin), "#ffffff", 0.5), width: 0.04 }], lift);
      }
      piece(g, disc(), mix(base, "#3a1050", 0.3), 0.09);
      g.save();
      g.clip(disc(0.99));
      // The lit part is a second, slightly smaller sheet, pushed toward the light.
      g.save();
      g.translate(-0.09, -0.1);
      piece(g, disc(0.9), base, lift);
      g.restore();
      layers(g, skinMarks(kind, theme.skin), lift * 0.8);
      const shine = new Path2D("M-.64-.2C-.62-.5-.4-.7-.1-.72C-.3-.6-.44-.42-.48-.18Z");
      if (theme.skin === "default" || theme.skin === "glossy") piece(g, shine, mix(base, "#ffffff", 0.72), lift * 0.7, 0.01);
      g.restore();
    }),
    half,
  );
}

function half(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const size = r * 1.3;
  put(
    c,
    collage(`h|${kind.skin}|${theme.skin}`, size, scale, (g) => {
      g.scale(r, r);
      const bowl = new Path2D();
      bowl.arc(0, 0, 1, 0, Math.PI);
      bowl.closePath();
      piece(g, bowl, skinColor(kind, theme.skin), 0.08);
      g.save();
      g.clip(bowl);
      layers(g, fleshMarks(kind, theme.skin), 0.045);
      g.restore();
    }),
    size,
  );
}

function bomb(c: Ctx, _theme: FruitTheme, now: number, animate: boolean, scale: number) {
  const r = BOMB_RADIUS;
  const size = r * 1.95;
  // A zigzag of red card turns behind it in small jerks.
  c.save();
  c.rotate(animate ? Math.floor(now / 160) * 0.14 : 0);
  put(
    c,
    collage("burst", size, scale, (g) => {
      const burst = new Path2D();
      for (let i = 0; i < 36; i += 1) burst.lineTo(Math.cos((i / 36) * TAU) * (i % 2 ? 1.2 : 1.5), Math.sin((i / 36) * TAU) * (i % 2 ? 1.2 : 1.5));
      burst.closePath();
      g.scale(r, r);
      piece(g, burst, "#ec4136", 0.08);
    }),
    size,
  );
  c.restore();
  put(
    c,
    collage("bomb", size, scale, (g) => {
      const { cap, fuse, cross } = forms();
      g.scale(r, r);
      layers(g, [{ path: fuse, line: "#d9b27a", width: 0.12 }, { path: cap, fill: "#6e6484" }], 0.05);
      piece(g, disc(), "#241d30", 0.09);
      g.save();
      clipRound(g, 0.97);
      g.translate(-0.09, -0.1);
      piece(g, disc(0.88), "#3b3150", 0.05);
      g.restore();
      layers(g, [{ path: cross, line: "#ff4a3d", width: 0.24 }], 0.06);
    }),
    size,
  );
  const beat = animate ? Math.floor(now / 110) % 2 : 0;
  c.save();
  c.translate(SPARK[0] * r, SPARK[1] * r);
  c.rotate(beat * 0.5);
  for (const [d, color] of [[10, "#ff7a2a"], [6, "#ffe07a"]] as const) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 14; i += 1) c.lineTo(Math.cos((i / 14) * TAU) * (i % 2 ? d * 0.5 : d), Math.sin((i / 14) * TAU) * (i % 2 ? d * 0.5 : d));
    c.fill();
  }
  c.restore();
}

/** Moving scraps: a flat dark copy just beside each one stands in for its shadow, which is far cheaper than a soft one. */
const scraps = (c: Ctx, height: number, least = 0.28) =>
  livePen(c, {
    fill(g, color) {
      if (color.alpha < least) return;
      g.save();
      g.translate(height * 0.6, height);
      g.fillStyle = "rgba(30,14,48,.32)";
      g.fill();
      g.restore();
      g.fillStyle = css(color.rgb);
      g.fill();
    },
    stroke(g, color) {
      if (color.alpha < least) return;
      const [wide, tone] = [g.lineWidth, css(color.rgb)];
      g.save();
      g.translate(height * 0.6, height);
      g.strokeStyle = "rgba(30,14,48,.32)";
      g.stroke();
      g.restore();
      g.strokeStyle = tone;
      g.lineWidth = Math.max(1.4, wide);
      g.stroke();
    },
  });

function backdrop(theme: FruitTheme, w: number, h: number, scale: number) {
  const [canvas, c] = blank(Math.round(w * scale), Math.round(h * scale));
  const k = canvas.width / w;
  c.scale(k, canvas.height / h);
  c.lineCap = c.lineJoin = "round";
  if (theme.background === "default") {
    // Strips of kraft card, laid over each other like boards, with the grain cut out of them.
    c.fillStyle = "#7d5233";
    c.fillRect(0, 0, w, h);
    const rows = 5;
    for (let i = 0; i < rows; i += 1) {
      const [y, tall] = [(i / rows) * h - 6, h / rows + 10];
      const tone = ["#b0804f", "#a5744a", "#b98a58", "#9f6f46", "#ad7c4d"][i];
      c.save();
      raise(c, 5);
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(-9, y + rnd(i, 1) * 4);
      for (let x = 0; x <= w + 40; x += 40) c.lineTo(x, y + rnd(x, i + 2) * 3);
      c.lineTo(w + 9, y + tall);
      c.lineTo(-9, y + tall);
      c.fill();
      c.restore();
    }
    for (const { path, at } of boardGrain(w, h).lines) {
      if (at % 2) continue;
      c.save();
      raise(c, 1);
      c.strokeStyle = at % 4 ? "#8d5d3a" : "#c79a66";
      c.lineWidth = 2.6 + rnd(at, 5) * 2.6;
      c.setLineDash([70 + rnd(at, 6) * 170, 110 + rnd(at, 7) * 150]);
      c.lineDashOffset = rnd(at, 8) * 300;
      c.stroke(path);
      c.restore();
    }
    c.setLineDash([]);
  } else
    paintBackdrop(
      livePen(c, {
        bands: 5,
        fill(g, color, box) {
          const small = Math.min(box.x1 - box.x0, box.y1 - box.y0);
          if (color.alpha < 0.14) return;
          g.save();
          if (small > 5 && small < h * 0.7) raise(g, Math.min(6, 1.4 + small * 0.045));
          g.fillStyle = css(blend(color.rgb, [255, 246, 230], 0.08), color.alpha > 0.4 ? 1 : color.alpha + 0.15);
          g.fill();
          g.restore();
        },
        stroke(g, color) {
          if (color.alpha < 0.14) return;
          g.save();
          if (g.lineWidth > 1.4) raise(g, 1.6);
          g.strokeStyle = css(color.rgb, Math.min(1, color.alpha + 0.25));
          g.lineWidth += 0.6;
          g.stroke();
          g.restore();
        },
      }),
      plain(theme),
      w,
      h,
    );
  // A mount with a window cut in it.
  c.save();
  raise(c, 9);
  c.fillStyle = "#f3e8d6";
  c.beginPath();
  c.rect(-40, -40, w + 80, h + 80);
  c.roundRect(10, 10, w - 20, h - 20, 16);
  c.fill("evenodd");
  c.restore();
  fibres(canvas, k);
  return canvas;
}

export const paper: Technique = {
  backdrop,
  motion: (c, theme, w, h, now) => drawBackdropMotion(scraps(c, 3, 0.5), plain(theme), w, h, now),
  fruit,
  half,
  bomb,
  blade: (c, points, now, ms, theme) => drawBlade(scraps(c, 3.4), points, now, ms, plain(theme)),
  juice: (c, particles) => drawJuice(scraps(c, 2.4), particles),
  splats(c, splats) {
    for (const s of splats) {
      const seed = Math.floor(s.blobs[0].rot * 7);
      const fade = Math.min(1, s.life * 2.4);
      c.save();
      c.globalAlpha = fade;
      for (const [dx, dy, r, color] of [[1.6, 2.6, 36, "rgba(30,14,48,.3)"], [0, 0, 36, mix(s.color, "#ffffff", 0.5)], [0.8, 1, 35, s.color], [0, 0, 20, mix(s.color, s.skin, 0.3)]] as const) {
        c.fillStyle = color;
        c.beginPath();
        blotPath(c, s.x + dx, s.y + dy, r, seed);
        c.fill();
      }
      drawLeftovers(scraps(c, 1.6), s, 1);
      c.restore();
    }
  },
};
