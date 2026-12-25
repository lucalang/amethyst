import type { GameLook } from "@/lib/game-cosmetics";
import { mix, withAlpha } from "./engine";

export { drawBlade, drawBladeGlow, type TrailPoint } from "./fruit-blades";
export { drawJuice, drawSplats, juiceBurst, makeSplat, plainParticle, type JuiceParticle, type JuiceSplat } from "./fruit-juice";

/**
 * Fruit Slice cosmetics. Everything here is drawing only: radii, hitboxes, launches and scoring
 * live in the game and never read the theme.
 *
 * Every art style is a technique of its own (see fruit-styles). The skin decides the fruit's surface; background, blade
 * and juice are drawn in their own layers, all in the style's way of drawing.
 */

export type FruitKind = { skin: string; flesh: string; radius: number; leaf: boolean };
export type FruitStyle = "smooth" | "cartoon" | "pixel" | "watercolor" | "linocut" | "neon" | "paper";
export type FruitTheme = { key: string; blade: string; skin: string; background: string; juice: string; style: FruitStyle };

const STYLES: FruitStyle[] = ["cartoon", "pixel", "watercolor", "linocut", "neon", "paper"];
/** World px per pixel-art pixel. */
export const PIXEL_UNIT = 2.5;

export function fruitTheme(look: GameLook): FruitTheme {
  const style = STYLES.includes(look.style as FruitStyle) ? (look.style as FruitStyle) : "smooth";
  const blade = look.blade ?? "default";
  const skin = look.skin ?? "default";
  const background = look.background ?? "default";
  const juice = look.juice ?? "default";
  return { key: `${blade}|${skin}|${background}|${juice}|${style}`, blade, skin, background, juice, style };
}

/** A repeatable pseudo-random number in [0, 1) for decorative layouts. */
const rand = (i: number, salt = 0) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

// ---------------------------------------------------------------------------------------------
/** A star with `points` tips, as a path. */
function starPath(c: CanvasRenderingContext2D, x: number, y: number, r: number, points: number, inner: number, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const a = rot + (i * Math.PI) / points;
    const d = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
}

// Flat scenery that the art styles redraw; the standard look paints its own in fruit-scenes.
// ---------------------------------------------------------------------------------------------

const lanterns = (w: number) => {
  const count = Math.max(4, Math.round(w / 140));
  return Array.from({ length: count }, (_, i) => {
    const x = ((i + 0.5) / count) * w;
    const t = (i + 0.5) / count;
    return { x, y: 46 + Math.sin(t * Math.PI) * 34, color: ["#ff4d4d", "#ffb347", "#ff7a3d", "#ffd166"][i % 4] };
  });
};

export function paintBackdrop(c: CanvasRenderingContext2D, theme: FruitTheme, w: number, h: number) {
  switch (theme.background) {
    case "picnic": {
      c.fillStyle = "#f6eedd";
      c.fillRect(0, 0, w, h);
      c.fillStyle = withAlpha("#d63031", 0.32);
      for (let x = 0; x < w; x += 80) c.fillRect(x, 0, 40, h);
      for (let y = 0; y < h; y += 80) c.fillRect(0, y, w, 40);
      c.strokeStyle = withAlpha("#ffffff", 0.25);
      c.lineWidth = 1;
      for (let x = 10; x < w; x += 20) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
      break;
    }
    case "bamboo": {
      c.fillStyle = "#24361b";
      c.fillRect(0, 0, w, h);
      const stalk = 58;
      for (let i = 0, x = 0; x < w; i += 1, x += stalk + 6) {
        const g = c.createLinearGradient(x, 0, x + stalk, 0);
        g.addColorStop(0, "#4f7a2e");
        g.addColorStop(0.35, "#8dbb55");
        g.addColorStop(1, "#3e6324");
        c.fillStyle = g;
        c.fillRect(x, 0, stalk, h);
        c.fillStyle = withAlpha("#24361b", 0.6);
        for (let y = 60 + rand(i, 1) * 90; y < h; y += 130 + rand(i, 2) * 40) {
          c.fillRect(x, y, stalk, 5);
          c.fillStyle = withAlpha("#c8e39a", 0.35);
          c.fillRect(x, y + 5, stalk, 2);
          c.fillStyle = withAlpha("#24361b", 0.6);
        }
      }
      const shade = c.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, Math.max(w, h) * 0.7);
      shade.addColorStop(0, withAlpha("#000000", 0.05));
      shade.addColorStop(1, withAlpha("#000000", 0.45));
      c.fillStyle = shade;
      c.fillRect(0, 0, w, h);
      break;
    }
    case "marble": {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#2a2731");
      g.addColorStop(1, "#16141b");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.lineCap = "round";
      for (let i = 0; i < 9; i += 1) {
        const gold = i % 3 === 0;
        c.strokeStyle = gold ? withAlpha("#d4af37", 0.45) : withAlpha("#ffffff", 0.08);
        c.lineWidth = gold ? 1.6 : 1 + rand(i, 3) * 3;
        const y = rand(i, 1) * h;
        c.beginPath();
        c.moveTo(-10, y);
        c.bezierCurveTo(w * 0.3, y + (rand(i, 2) - 0.5) * 220, w * 0.65, y - (rand(i, 4) - 0.5) * 220, w + 10, y + (rand(i, 5) - 0.5) * 160);
        c.stroke();
      }
      break;
    }
    case "beach": {
      const sky = c.createLinearGradient(0, 0, 0, h * 0.3);
      sky.addColorStop(0, "#7fcaf5");
      sky.addColorStop(1, "#cdefff");
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h * 0.3);
      c.fillStyle = "#fff6c2";
      c.beginPath();
      c.arc(w * 0.82, h * 0.1, 26, 0, Math.PI * 2);
      c.fill();
      const sea = c.createLinearGradient(0, h * 0.3, 0, h * 0.46);
      sea.addColorStop(0, "#1f8fb3");
      sea.addColorStop(1, "#3cc3cf");
      c.fillStyle = sea;
      c.fillRect(0, h * 0.3, w, h * 0.16);
      const sand = c.createLinearGradient(0, h * 0.46, 0, h);
      sand.addColorStop(0, "#f2d79e");
      sand.addColorStop(1, "#ddb373");
      c.fillStyle = sand;
      c.beginPath();
      c.moveTo(0, h * 0.46);
      for (let x = 0; x <= w; x += 20) c.lineTo(x, h * 0.46 + Math.sin(x / 40) * 4);
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.closePath();
      c.fill();
      c.strokeStyle = withAlpha("#ffffff", 0.75);
      c.lineWidth = 3;
      c.beginPath();
      for (let x = 0; x <= w; x += 20) c.lineTo(x, h * 0.46 + Math.sin(x / 40) * 4);
      c.stroke();
      c.fillStyle = withAlpha("#9a7440", 0.25);
      for (let i = 0; i < 160; i += 1) c.fillRect(rand(i, 1) * w, h * 0.5 + rand(i, 2) * h * 0.5, 2, 2);
      break;
    }
    case "sakura": {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#2d1b3d");
      g.addColorStop(0.6, "#6b3a5e");
      g.addColorStop(1, "#d98aa6");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (const [sx, dir] of [[0, 1], [w, -1]] as const) {
        c.strokeStyle = "#3a2230";
        c.lineWidth = 9;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(sx, 30);
        c.quadraticCurveTo(sx + dir * 90, 50, sx + dir * 170, 20);
        c.moveTo(sx + dir * 80, 44);
        c.quadraticCurveTo(sx + dir * 120, 90, sx + dir * 150, 110);
        c.stroke();
        for (let i = 0; i < 14; i += 1) {
          c.fillStyle = withAlpha(i % 2 ? "#ffc2d6" : "#ff9fbd", 0.9);
          c.beginPath();
          c.arc(sx + dir * (30 + rand(i, dir + 3) * 150), 20 + rand(i, dir + 5) * 90, 7 + rand(i, 9) * 7, 0, Math.PI * 2);
          c.fill();
        }
      }
      break;
    }
    case "night-market": {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#120d22");
      g.addColorStop(1, "#2b1838");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Stalls along the bottom.
      for (let i = 0, x = -20; x < w; i += 1, x += 150) {
        const top = h - 120 - rand(i, 1) * 50;
        c.fillStyle = "#1a1128";
        c.fillRect(x, top, 130, h - top);
        c.fillStyle = i % 2 ? "#a8323e" : "#c96a2b";
        for (let s = 0; s < 6; s += 1) {
          c.fillStyle = s % 2 ? "#f4e3c1" : i % 2 ? "#a8323e" : "#c96a2b";
          c.fillRect(x + s * (130 / 6), top - 18, 130 / 6, 18);
        }
        c.fillStyle = withAlpha("#ffcf7a", 0.35);
        c.fillRect(x + 12, top + 20, 106, 30);
      }
      const list = lanterns(w);
      c.strokeStyle = withAlpha("#f4e3c1", 0.4);
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(0, 40);
      for (const lantern of list) c.lineTo(lantern.x, lantern.y - 14);
      c.lineTo(w, 40);
      c.stroke();
      for (const lantern of list) {
        c.fillStyle = lantern.color;
        c.beginPath();
        c.ellipse(lantern.x, lantern.y, 12, 15, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#3a2230";
        c.fillRect(lantern.x - 6, lantern.y - 17, 12, 4);
        c.fillRect(lantern.x - 6, lantern.y + 13, 12, 4);
      }
      break;
    }
    case "diner": {
      c.fillStyle = "#f4ead8";
      c.fillRect(0, 0, w, h);
      // Teal wall, chrome counter, then a black-and-white checker floor in perspective-free tiles.
      c.fillStyle = "#5fc4b8";
      c.fillRect(0, 0, w, h * 0.42);
      c.fillStyle = withAlpha("#ffffff", 0.25);
      for (let x = 0; x < w; x += 26) c.fillRect(x, 0, 2, h * 0.42);
      const chrome = c.createLinearGradient(0, h * 0.42, 0, h * 0.5);
      chrome.addColorStop(0, "#f8fbff");
      chrome.addColorStop(0.5, "#9aa6b6");
      chrome.addColorStop(1, "#e6ecf4");
      c.fillStyle = chrome;
      c.fillRect(0, h * 0.42, w, h * 0.08);
      c.fillStyle = "#d63a4a";
      c.fillRect(0, h * 0.5, w, h * 0.04);
      const tile = 46;
      for (let y = h * 0.54, row = 0; y < h; y += tile, row += 1)
        for (let x = row % 2 ? 0 : tile, col = 0; x < w; x += tile * 2, col += 1) {
          c.fillStyle = "#1e1e26";
          c.fillRect(x, y, tile, tile);
        }
      c.save();
      c.shadowColor = "#ff4f7a";
      c.shadowBlur = 14;
      c.strokeStyle = "#ff7a9a";
      c.lineWidth = 4;
      c.font = "700 40px ui-rounded, system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.strokeText("OPEN", w * 0.78, h * 0.2);
      c.restore();
      break;
    }
    case "greenhouse": {
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#d8f0d0");
      sky.addColorStop(1, "#9fcf8f");
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      // Dappled sunlight through the glass.
      for (let i = 0; i < 18; i += 1) {
        const x = rand(i, 51) * w;
        const y = rand(i, 52) * h;
        const r = 30 + rand(i, 53) * 60;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, withAlpha("#fffbe0", 0.35));
        g.addColorStop(1, withAlpha("#fffbe0", 0));
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      c.strokeStyle = withAlpha("#f4f8f2", 0.8);
      c.lineWidth = 6;
      c.beginPath();
      for (let x = 0; x <= w; x += 120) {
        c.moveTo(x, 0);
        c.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += 110) {
        c.moveTo(0, y);
        c.lineTo(w, y);
      }
      c.stroke();
      // Hanging ferns along the top.
      for (let i = 0, x = 60; x < w; i += 1, x += 170) {
        c.strokeStyle = "#7a5a3a";
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, 46);
        c.stroke();
        c.fillStyle = "#c46a3a";
        c.beginPath();
        c.moveTo(x - 18, 46);
        c.lineTo(x + 18, 46);
        c.lineTo(x + 12, 66);
        c.lineTo(x - 12, 66);
        c.fill();
        c.strokeStyle = "#3f8a3a";
        c.lineWidth = 3;
        for (let f = -3; f <= 3; f += 1) {
          c.beginPath();
          c.moveTo(x, 50);
          c.quadraticCurveTo(x + f * 16, 60, x + f * 13, 96 + Math.abs(f) * -6 + rand(f + i * 7, 54) * 30);
          c.stroke();
        }
      }
      break;
    }
    case "volcano": {
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#1a0f14");
      sky.addColorStop(0.6, "#4a1a14");
      sky.addColorStop(1, "#ff6a1a");
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      // The lava lake glows at the bottom between jagged black rock.
      const lava = c.createLinearGradient(0, h * 0.82, 0, h);
      lava.addColorStop(0, "#ffb02e");
      lava.addColorStop(1, "#ff4a1a");
      c.fillStyle = lava;
      c.fillRect(0, h * 0.84, w, h * 0.16);
      c.fillStyle = "#140c10";
      for (const side of [0, 1]) {
        c.beginPath();
        const x0 = side ? w : 0;
        c.moveTo(x0, 0);
        for (let y = 0; y <= h; y += 40) c.lineTo(x0 + (side ? -1 : 1) * (40 + rand(y, 55 + side) * 70 + (y / h) * 60), y);
        c.lineTo(x0, h);
        c.fill();
      }
      c.strokeStyle = withAlpha("#ff7a2a", 0.5);
      c.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const x = rand(i, 57) * w;
        c.beginPath();
        c.moveTo(x, h * 0.86);
        c.lineTo(x + 20, h * 0.9);
        c.lineTo(x + 6, h * 0.95);
        c.stroke();
      }
      break;
    }
    case "space": {
      c.fillStyle = "#06041a";
      c.fillRect(0, 0, w, h);
      const nebula = c.createRadialGradient(w * 0.25, h * 0.35, 10, w * 0.25, h * 0.35, w * 0.5);
      nebula.addColorStop(0, withAlpha("#7b4dff", 0.28));
      nebula.addColorStop(1, withAlpha("#7b4dff", 0));
      c.fillStyle = nebula;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i += 1) {
        c.fillStyle = withAlpha("#ffffff", 0.3 + rand(i, 2) * 0.6);
        c.fillRect(rand(i, 3) * w, rand(i, 4) * h, i % 9 ? 1.4 : 2.4, i % 9 ? 1.4 : 2.4);
      }
      const px = w * 0.84;
      const py = h * 0.82;
      const planet = c.createRadialGradient(px - 25, py - 25, 10, px, py, 80);
      planet.addColorStop(0, "#ffb37a");
      planet.addColorStop(1, "#7a3d6b");
      c.fillStyle = planet;
      c.beginPath();
      c.arc(px, py, 70, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = withAlpha("#f4d9ff", 0.55);
      c.lineWidth = 6;
      c.beginPath();
      c.ellipse(px, py, 120, 24, -0.3, 0, Math.PI * 2);
      c.stroke();
      break;
    }
    default: {
      const g = c.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.5, Math.max(w, h) * 0.75);
      g.addColorStop(0, mix("#6b4423", "#e8a33d", 0.14));
      g.addColorStop(1, mix("#3b2414", "#6b4423", 0.5));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = withAlpha("#fff4e0", 0.035);
      c.lineWidth = 2;
      for (let y = 40; y < h; y += 70) {
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(w * 0.3, y + 10, w * 0.6, y - 10, w, y + 4);
        c.stroke();
      }
    }
  }

}

/** Light ambient motion for some backgrounds; skipped when effects are off. */
export function drawBackdropMotion(c: CanvasRenderingContext2D, theme: FruitTheme, w: number, h: number, now: number) {
  switch (theme.background) {
    case "sakura":
      for (let i = 0; i < 12; i += 1) {
        const x = (((rand(i, 1) * (w + 40) + now * 0.02 * (0.5 + rand(i, 2))) % (w + 40)) + w + 40) % (w + 40) - 20;
        const y = ((rand(i, 3) * (h + 40) + now * 0.035 * (0.6 + rand(i, 4))) % (h + 40)) - 20;
        c.save();
        c.translate(x, y);
        c.rotate(now * 0.002 + i);
        c.fillStyle = withAlpha("#ffc2d6", 0.75);
        c.beginPath();
        c.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      break;
    case "night-market":
      for (const [i, lantern] of lanterns(w).entries()) {
        const r = 34 + Math.sin(now / 300 + i * 1.7) * 4;
        const glow = c.createRadialGradient(lantern.x, lantern.y, 4, lantern.x, lantern.y, r);
        glow.addColorStop(0, withAlpha(lantern.color, 0.35));
        glow.addColorStop(1, withAlpha(lantern.color, 0));
        c.fillStyle = glow;
        c.fillRect(lantern.x - r, lantern.y - r, r * 2, r * 2);
      }
      break;
    case "space":
      for (let i = 0; i < 16; i += 1) {
        const a = 0.5 + 0.5 * Math.sin(now / 400 + i * 1.7);
        starPath(c, rand(i, 21) * w, rand(i, 22) * h, 2 + a * 2.5, 4, 0.3);
        c.fillStyle = withAlpha("#ffffff", a * 0.9);
        c.fill();
      }
      break;
    case "volcano":
      for (let i = 0; i < 14; i += 1) {
        const life = ((now / 2600 + rand(i, 81)) % 1 + 1) % 1;
        const x = rand(i, 82) * w + Math.sin(now / 500 + i) * 10;
        const y = h * 0.86 - life * h * 0.8;
        c.fillStyle = withAlpha(i % 2 ? "#ffb02e" : "#ff6a2a", (1 - life) * 0.85);
        c.beginPath();
        c.arc(x, y, 1.5 + (1 - life) * 2, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case "greenhouse":
      for (let i = 0; i < 5; i += 1) {
        const k = 0.5 + 0.5 * Math.sin(now / 1400 + i * 1.3);
        const x = rand(i, 91) * w;
        const g = c.createRadialGradient(x, h * 0.5, 0, x, h * 0.5, 120);
        g.addColorStop(0, withAlpha("#fffbe0", 0.1 * k));
        g.addColorStop(1, withAlpha("#fffbe0", 0));
        c.fillStyle = g;
        c.fillRect(x - 120, h * 0.5 - 120, 240, 240);
      }
      break;
    case "diner": {
      const flicker = Math.sin(now / 900) > 0.97 ? 0.4 : 1;
      c.save();
      c.shadowColor = "#ff4f7a";
      c.shadowBlur = 24 * flicker;
      c.strokeStyle = withAlpha("#ffb3c4", flicker);
      c.lineWidth = 2;
      c.font = "700 40px ui-rounded, system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.strokeText("OPEN", w * 0.78, h * 0.2);
      c.restore();
      break;
    }
    case "beach":
      c.strokeStyle = withAlpha("#ffffff", 0.5);
      c.lineWidth = 2;
      c.lineCap = "round";
      for (let i = 0; i < 7; i += 1) {
        const x = (rand(i, 31) * w + Math.sin(now / 900 + i) * 20 + w) % w;
        const y = h * (0.32 + rand(i, 32) * 0.12);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 18, y);
        c.stroke();
      }
      break;
  }
}
