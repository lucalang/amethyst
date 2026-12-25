import { mix } from "./engine";
import { BOMB_RADIUS, blank, blend, blotOf, boardGrain, clipRound, css, fleshColor, fleshMarks, forms, leafColor, light, livePen, outerMarks, paintMarks, pictures, rnd, skinColor, skinMarks, SPARK, steps, TAU, type Ctx, type Ink, type Rgb, type Technique } from "./fruit-kit";
import { drawBackdropMotion, drawBlade, drawJuice, drawSplats, paintBackdrop, type FruitKind, type FruitTheme, type JuiceParticle } from "./fruit-look";

/**
 * Fruit Slice's Cartoon: an animation cel. Flat paint with hard shadow shapes that stay on the side away from the light
 * while the fruit tumbles, and a brush line that swells where the shadow falls.
 */

const INK = "#1d1426";
const INK_RGB: Rgb = [29, 20, 38];
const SHADE = "rgba(46,14,82,.34)";
const picture = pictures(160);
const plain = (theme: FruitTheme): FruitTheme => ({ ...theme, style: "smooth" });

/** A picture around the origin, `half` world px to each side. */
function cel(key: string, half: number, scale: number, paint: (c: Ctx) => void) {
  const k = steps(scale);
  return picture(`${key}@${k}`, () => {
    const [canvas, c] = blank(half * 2 * k, half * 2 * k);
    c.setTransform(k, 0, 0, k, half * k, half * k);
    paint(c);
    return canvas;
  });
}

const put = (c: Ctx, canvas: HTMLCanvasElement, half: number) => c.drawImage(canvas, -half, -half, half * 2, half * 2);

/** A round brush line: thin toward the light at the upper left, heavy at the lower right. */
function swell(c: Ctx, r: number, thin: number, thick: number) {
  const off = (thick - thin) / 2 / Math.SQRT2;
  c.beginPath();
  c.arc(off, off, r + (thin + thick) / 2 - 1, 0, TAU);
  c.arc(0, 0, r - 1, 0, TAU, true);
  c.fillStyle = INK;
  c.fill();
}

/** Shadow, bounce light and shine: always lit from the upper left, however the fruit is turned. */
function lighting(c: Ctx, r: number, dark: boolean) {
  c.save();
  clipRound(c, r);
  c.fillStyle = SHADE;
  c.beginPath();
  c.rect(-r * 2, -r * 2, r * 4, r * 4);
  c.ellipse(-r * 0.2, -r * 0.24, r * 1.02, r * 0.96, 0.7, 0, TAU, true);
  c.fill();
  if (!dark) {
    // Light thrown back from the board.
    c.strokeStyle = "rgba(255,236,190,.5)";
    c.lineWidth = r * 0.085;
    c.lineCap = "round";
    c.beginPath();
    c.arc(0, 0, r * 0.86, 0.45, 1.25);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = "#ffffff";
  c.lineCap = "round";
  c.lineWidth = r * 0.17;
  c.beginPath();
  c.arc(0, 0, r * 0.7, Math.PI * 1.13, Math.PI * 1.36);
  c.stroke();
  c.fillStyle = "#ffffff";
  c.beginPath();
  c.arc(Math.cos(Math.PI * 1.49) * r * 0.71, Math.sin(Math.PI * 1.49) * r * 0.71, r * 0.085, 0, TAU);
  c.fill();
}

function leaf(c: Ctx, r: number, skin: string) {
  const { leaf: blade, vein, stem } = forms();
  const color = leafColor(skin);
  c.save();
  c.scale(r, r);
  c.lineCap = c.lineJoin = "round";
  for (const [style, width] of [[INK, 0.24], [skin === "golden" ? "#b07a1a" : "#8a5a34", 0.1]] as const) {
    c.strokeStyle = style;
    c.lineWidth = width;
    c.stroke(stem);
  }
  c.strokeStyle = INK;
  c.lineWidth = 0.17;
  c.stroke(blade);
  c.fillStyle = color;
  c.fill(blade);
  // The far side of the leaf lies in shadow.
  c.clip(blade);
  c.fillStyle = mix(color, "#1a1a5a", 0.35);
  c.beginPath();
  c.moveTo(0.02, -0.92);
  c.quadraticCurveTo(0.3, -1.12, 0.62, -1.2);
  c.lineTo(0.7, -0.8);
  c.fill();
  c.strokeStyle = mix(color, "#ffffff", 0.45);
  c.lineWidth = 0.035;
  c.stroke(vein);
  c.restore();
}

function fruit(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const half = r * 1.4;
  const flat = cel(`f|${kind.skin}|${theme.skin}`, half, scale, (g) => {
    if (kind.leaf) leaf(g, r, theme.skin);
    g.save();
    g.scale(r, r);
    for (const mark of outerMarks(kind)) paintMarks(g, [{ path: mark.path, line: INK, width: 5.2 / r }, mark]);
    g.restore();
    g.fillStyle = skinColor(kind, theme.skin);
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.save();
    clipRound(g, r);
    g.scale(r, r);
    paintMarks(g, skinMarks(kind, theme.skin));
    g.restore();
  });
  const lit = cel(`l|${r}`, half, scale, (g) => {
    lighting(g, r, false);
    swell(g, r, r * 0.07, r * 0.21);
  });
  put(c, flat, half);
  const m = c.getTransform();
  c.save();
  c.rotate(-Math.atan2(m.b, m.a));
  put(c, lit, half);
  c.restore();
}

function half(c: Ctx, kind: FruitKind, theme: FruitTheme, scale: number) {
  const r = kind.radius;
  const size = r * 1.2;
  put(
    c,
    cel(`h|${kind.skin}|${theme.skin}`, size, scale, (g) => {
      const bowl = (d: number, dx = 0, dy = 0) => {
        g.beginPath();
        g.arc(dx, dy, d, 0, Math.PI);
        g.closePath();
      };
      g.lineJoin = "round";
      g.fillStyle = g.strokeStyle = INK;
      // The line swells along the rind and thins on the cut.
      g.lineWidth = r * 0.15;
      bowl(r);
      g.stroke();
      bowl(r * 1.03, r * 0.035, r * 0.05);
      g.fill();
      g.stroke();
      g.save();
      bowl(r);
      g.clip();
      g.fillStyle = skinColor(kind, theme.skin);
      g.fillRect(-r, 0, r * 2, r);
      g.save();
      g.scale(r, r);
      paintMarks(g, fleshMarks(kind, theme.skin));
      g.restore();
      g.fillStyle = SHADE;
      g.beginPath();
      g.rect(-r * 2, -r, r * 4, r * 3);
      g.ellipse(-r * 0.12, -r * 0.14, r * 0.98, r * 0.94, 0, 0, TAU, true);
      g.fill();
      // The wet cut catches the light.
      g.fillStyle = mix(fleshColor(kind, theme.skin), "#ffffff", 0.75);
      g.fillRect(-r * 0.82, r * 0.03, r * 0.9, r * 0.055);
      g.fillRect(r * 0.18, r * 0.03, r * 0.2, r * 0.055);
      g.restore();
    }),
    size,
  );
}

function bomb(c: Ctx, _theme: FruitTheme, now: number, animate: boolean, scale: number) {
  const r = BOMB_RADIUS;
  const size = r * 1.8;
  // A hard-edged warning ring that beats.
  c.fillStyle = "rgba(255,59,59,.42)";
  c.beginPath();
  c.arc(0, 0, r + 8 + (animate ? Math.sin(now / 120) * 2.5 : 0), 0, TAU);
  c.fill();
  put(
    c,
    cel("bomb", size, scale, (g) => {
      const { cap, fuse, cross } = forms();
      g.save();
      g.scale(r, r);
      g.lineCap = g.lineJoin = "round";
      for (const [style, width] of [[INK, 0.27], ["#e3c48d", 0.12]] as const) {
        g.strokeStyle = style;
        g.lineWidth = width;
        g.stroke(fuse);
      }
      g.strokeStyle = INK;
      g.lineWidth = 0.18;
      g.stroke(cap);
      g.fillStyle = "#8d7fa3";
      g.fill(cap);
      g.fillStyle = "#594b70";
      g.fillRect(0.04, -1.24, 0.2, 0.3);
      g.restore();
      g.fillStyle = "#3a2f4d";
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.fill();
      g.save();
      clipRound(g, r);
      g.fillStyle = "#221a30";
      g.beginPath();
      g.rect(-r, -r, r * 2, r * 2);
      g.ellipse(-r * 0.2, -r * 0.24, r * 1.0, r * 0.94, 0.7, 0, TAU, true);
      g.fill();
      g.restore();
      g.strokeStyle = "#ff4545";
      g.lineWidth = r * 0.13;
      g.beginPath();
      g.arc(0, 0, r * 0.92, 0, TAU);
      g.stroke();
      g.save();
      g.scale(r, r);
      g.lineCap = "round";
      for (const [style, width] of [[INK, 0.38], ["#ff4545", 0.22]] as const) {
        g.strokeStyle = style;
        g.lineWidth = width;
        g.stroke(cross);
      }
      g.restore();
      g.strokeStyle = "#ffffff";
      g.lineCap = "round";
      g.lineWidth = r * 0.12;
      g.beginPath();
      g.arc(0, 0, r * 0.7, Math.PI * 1.14, Math.PI * 1.3);
      g.stroke();
      swell(g, r, r * 0.07, r * 0.2);
    }),
    size,
  );
  // The spark is a little comic star that jumps between two poses.
  const beat = animate ? Math.floor(now / 90) % 2 : 0;
  c.save();
  c.translate(SPARK[0] * r, SPARK[1] * r);
  c.rotate(beat * 0.5);
  for (const [d, color] of [[beat ? 12 : 10, INK], [beat ? 9 : 7.5, "#ff7a2f"], [4.6, "#fff3a0"]] as const) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 14; i += 1) c.lineTo(Math.cos((i / 14) * TAU) * (i % 2 ? d * 0.55 : d), Math.sin((i / 14) * TAU) * (i % 2 ? d * 0.55 : d));
    c.closePath();
    c.fill();
  }
  c.restore();
}

/** Two passes over the same drawing: first everything a little fatter in ink, then the flat colors on top. */
function outlined(c: Ctx, width: number, draw: (pen: Ctx) => void, least = 0.14, line = INK) {
  const under = (g: Ctx, color: Ink, extra: number) => {
    if (color.alpha < least) return;
    const [stroke, was] = [g.strokeStyle, g.lineWidth];
    g.strokeStyle = line;
    g.lineWidth = extra;
    g.lineJoin = "round";
    g.stroke();
    g.strokeStyle = stroke;
    g.lineWidth = was;
  };
  draw(livePen(c, { fill: (g, color) => under(g, color, width * 2), stroke: (g, color) => under(g, color, g.lineWidth + width * 2) }));
  draw(
    livePen(c, {
      fill(g, color) {
        if (color.alpha < least) return;
        g.fillStyle = color.css;
        g.fill();
      },
      stroke(g, color) {
        if (color.alpha < least) return;
        g.strokeStyle = color.css;
        g.stroke();
      },
    }),
  );
}

/** Fat drops with a tail behind them, the way juice flies in a cartoon. */
function drops(c: Ctx, particles: JuiceParticle[]) {
  for (const pass of [0, 1, 2]) {
    for (const p of particles) {
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const [x, y] = [p.vx / speed, p.vy / speed];
      const r = p.size * (0.55 + p.life * 0.9) + (pass ? 0 : 1.7);
      const tail = r + (p.size * Math.min(2.6, speed / 95) + (pass ? 0 : 1.5)) * Math.min(1, p.life * 1.5);
      c.beginPath();
      if (pass === 2) {
        c.arc(p.x - r * 0.3, p.y - r * 0.35, r * 0.27, 0, TAU);
      } else {
        const turn = Math.atan2(y, x);
        c.arc(p.x, p.y, r, turn - 1.75, turn + 1.75);
        c.lineTo(p.x - x * tail, p.y - y * tail);
        c.closePath();
      }
      c.fillStyle = pass === 2 ? "#ffffff" : pass ? p.color : INK;
      c.fill();
    }
  }
}

/** Scenery: flat paint in steps, each thing with a darker line of its own color and a shadow side. */
function scenery(c: Ctx, w: number, h: number) {
  return livePen(c, {
    bands: 5,
    fill(g, color, box) {
      const [bw, bh] = [box.x1 - box.x0, box.y1 - box.y0];
      g.fill();
      if (color.alpha < 0.55 || Math.min(bw, bh) < 9 || (bw > w * 0.9 && bh > h * 0.9)) return;
      const line = css(blend(color.rgb, INK_RGB, light(color.rgb) < 0.2 ? 0.7 : 0.55));
      if (bw < w * 0.5 && bh < h * 0.5) {
        const d = Math.min(8, Math.min(bw, bh) * 0.24);
        g.save();
        g.clip();
        g.strokeStyle = "rgba(40,14,78,.24)";
        g.lineWidth = d * 2;
        g.translate(d * 0.45, d * 0.45);
        g.stroke();
        g.restore();
      }
      g.save();
      g.strokeStyle = line;
      g.lineJoin = "round";
      g.lineWidth = Math.min(3, 1 + Math.min(bw, bh) * 0.06);
      g.stroke();
      g.restore();
    },
    stroke(g, color) {
      if (color.alpha > 0.55 && g.lineWidth >= 2.5 && g.lineWidth < 20) {
        const [stroke, width] = [g.strokeStyle, g.lineWidth];
        g.strokeStyle = css(blend(color.rgb, INK_RGB, 0.6));
        g.lineWidth = width + 3;
        g.stroke();
        g.strokeStyle = stroke;
        g.lineWidth = width;
      }
      g.stroke();
    },
  });
}

/** The chopping board as an inker would draw it: grain lines that swell and break off, and a few knots. */
function board(c: Ctx, w: number, h: number) {
  c.fillStyle = "#8b562d";
  c.fillRect(0, 0, w, h);
  const { lines, knots } = boardGrain(w, h);
  c.lineCap = "round";
  // Broad bands of lighter and darker wood between the lines.
  for (const { path, at } of lines) {
    if (at % 3) continue;
    c.strokeStyle = at % 2 ? "#96602f" : "#7f4c27";
    c.lineWidth = 9 + rnd(at, 5) * 7;
    c.stroke(path);
  }
  for (const { path, at } of lines) {
    c.strokeStyle = "#5f361d";
    for (const [width, on, off] of [[1.3, 210, 60], [3, 70, 200]] as const) {
      c.lineWidth = width;
      c.setLineDash([on * (0.5 + rnd(at, width)), off]);
      c.lineDashOffset = rnd(at, 8) * 300;
      c.stroke(path);
    }
  }
  c.setLineDash([]);
  for (const { x, y, r } of knots) {
    for (const [d, color] of [[1, "#7a4824"], [0.68, "#6a3c1f"], [0.36, "#4a2716"]] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x, y, r * d * 1.25, r * d * 0.72, 0.08, 0, TAU);
      c.fill();
      c.strokeStyle = "#5f361d";
      c.lineWidth = 1.8;
      c.stroke();
    }
  }
}

function backdrop(theme: FruitTheme, w: number, h: number, scale: number) {
  const [canvas, c] = blank(Math.round(w * scale), Math.round(h * scale));
  c.scale(canvas.width / w, canvas.height / h);
  if (theme.background === "default") board(c, w, h);
  else paintBackdrop(scenery(c, w, h), plain(theme), w, h);
  // A window's light falls across the picture; what it misses is one hard shade darker.
  c.fillStyle = "rgba(38,12,74,.13)";
  c.beginPath();
  c.rect(0, 0, w, h);
  c.ellipse(w * 0.42, h * 0.4, w * 0.62, h * 0.66, -0.2, 0, TAU, true);
  c.fill();
  // The hand-inked frame, never quite straight.
  c.fillStyle = INK;
  c.beginPath();
  c.rect(0, 0, w, h);
  c.moveTo(5, 6);
  c.quadraticCurveTo(3, h / 2, 6, h - 7);
  c.quadraticCurveTo(w / 2, h - 4, w - 7, h - 8);
  c.quadraticCurveTo(w - 4, h / 2, w - 5, 5);
  c.quadraticCurveTo(w / 2, 3, 5, 6);
  c.fill("evenodd");
  return canvas;
}

export const cartoon: Technique = {
  backdrop,
  fruit,
  half,
  bomb,
  motion: (c, theme, w, h, now) => (["sakura", "volcano", "space"].includes(theme.background) ? outlined(c, 1.1, (pen) => drawBackdropMotion(pen, plain(theme), w, h, now), 0.3) : drawBackdropMotion(livePen(c, { bands: 2, fill: (g) => g.fill(), stroke: (g) => g.stroke() }), theme, w, h, now)),
  // Beside black paint an ink line would vanish, so dark blades keep a light edge.
  blade: (c, points, now, ms, theme) => outlined(c, 2, (pen) => drawBlade(pen, points, now, ms, plain(theme)), 0.14, theme.blade === "ink-brush" || theme.blade === "shadow" ? "#f3e6ff" : INK),
  juice(c, particles, theme) {
    if (theme.juice === "default" || theme.juice === "ink") return drops(c, particles);
    outlined(c, 1.4, (pen) => drawJuice(pen, particles.map((p) => ({ ...p, size: p.size * (0.5 + p.life * 0.75) + 0.6, life: Math.max(0.55, p.life) }))));
  },
  splats(c, splats, theme, scale) {
    for (const splat of splats) {
      if (theme.juice !== "default" && theme.juice !== "ink") continue;
      const color = theme.juice === "ink" ? "#2c2440" : splat.color;
      const n = blotOf(splat);
      const grown = 0.8 + Math.min(1, (1 - splat.life) * 9) * 0.3;
      c.save();
      c.globalAlpha = Math.min(1, splat.life * 1.6) * 0.85;
      c.translate(splat.x, splat.y);
      c.rotate((splat.blobs[0].rot % 1) - 0.5);
      c.scale(grown, grown);
      put(
        c,
        cel(`s|${color}|${n}`, 52, scale, (g) => {
          const blot = forms().blots[n];
          g.scale(38, 38);
          g.lineJoin = "round";
          g.strokeStyle = INK;
          g.lineWidth = 0.13;
          g.stroke(blot);
          g.fillStyle = color;
          g.fill(blot);
          g.save();
          g.clip(blot);
          g.strokeStyle = SHADE;
          g.lineWidth = 0.2;
          g.translate(-0.05, -0.06);
          g.stroke(blot);
          g.restore();
          g.strokeStyle = "#ffffff";
          g.lineCap = "round";
          g.lineWidth = 0.085;
          g.beginPath();
          g.arc(0, 0, 0.3, Math.PI * 1.1, Math.PI * 1.45);
          g.stroke();
        }),
        52,
      );
      c.restore();
    }
    if (theme.juice !== "default" && theme.juice !== "ink") {
      c.save();
      c.globalAlpha = 0.85;
      drawSplats(livePen(c, { fill: (g, color) => { g.fillStyle = css(color.rgb, Math.min(1, color.alpha * 2)); g.fill(); g.strokeStyle = css(INK_RGB, Math.min(1, color.alpha * 2.2)); g.lineWidth = 1.3; g.stroke(); }, stroke: (g, color) => { const width = g.lineWidth; g.lineWidth = width + 2.6; g.strokeStyle = css(INK_RGB, Math.min(1, color.alpha * 1.6)); g.stroke(); g.lineWidth = width; g.strokeStyle = css(color.rgb, Math.min(1, color.alpha * 2.4)); g.stroke(); } }), splats);
      c.restore();
    }
  },
};
