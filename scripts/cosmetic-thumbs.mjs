// Photographs every game cosmetic with the real shop preview, for the small cards in cases, Inventory, Index and Season Pass.
// Every category is cropped to the part its items change, found by comparing them with the default look; effects are
// caught at the moment they show most. Usage (dev server running, it supplies the stylesheet):
//   node scripts/cosmetic-thumbs.mjs <out dir> [game or game/category, …] [--sample]   (--sample: three items each;
//   ITEMS=slug,slug takes only those)
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import sharp from "sharp";

const root = resolve(import.meta.dirname, "..");
const out = resolve(process.argv[2]);
const only = process.argv[3]?.startsWith("--") ? undefined : process.argv[3]?.split(",");
const sample = process.argv.includes("--sample");

/** Categories that only show while something happens. */
const MOVING = new Set(
  "snake/effect sudoku/finish 2048/merge flutter/trail fruit-slice/juice stacker/perfect gem-chase/collect space-blaster/trail space-blaster/weapon zip/finish patches/effect tango/place tango/finish queens/effect front-wars/attack front-wars/boat blank-atlas/trail the-ascent/growth sumbreak/merge who-am-i/reveal guess-the/guess guess-the/reveal guess-the/celebration".split(" "),
);
/** How much of the scene's height a card shows; everything else shows all of it. */
const ZOOM = {
  "snake/skin": 0.8, "snake/effect": 0.6, "2048/tiles": 0.78, "2048/font": 0.52, "2048/merge": 0.5, "flutter/character": 0.35, "flutter/trail": 0.32, "flutter/obstacle": 0.42,
  "sudoku/font": 0.36, "sudoku/grid": 0.44, "sudoku/highlight": 0.72, "sudoku/theme": 1, "sudoku/style": 0.75, "sudoku/finish": 0.62, "fruit-slice/blade": 0.5, "fruit-slice/skin": 0.55, "fruit-slice/juice": 0.45, "fruit-slice/style": 0.7,
  "stacker/blocks": 0.6, "stacker/perfect": 0.75, "gem-chase/gem": 0.34, "gem-chase/collect": 0.4, "gem-chase/shades": 0.36, "space-blaster/hull": 0.34, "space-blaster/trail": 0.42, "space-blaster/weapon": 0.36,
  "zip/marker": 0.42, "zip/finish": 0.8, "tango/finish": 0.8, "zip/path": 0.7, "patches/badge": 0.5, "patches/fill": 0.75, "patches/effect": 0.7, "tango/icons": 0.52, "tango/place": 0.5, "queens/crown": 0.42, "queens/effect": 0.6,
  "paper-trails/piece": 0.45, "paper-trails/pattern": 0.55, "paper-trails/trail": 0.55, "front-wars/pattern": 0.55, "front-wars/building": 0.35, "front-wars/attack": 0.5, "front-wars/boat": 0.3,
  "blank-atlas/lantern": 0.32, "blank-atlas/trail": 0.34, "blank-atlas/marker": 0.45, "the-ascent/stalk": 0.6, "the-ascent/climber": 0.36, "the-ascent/growth": 0.55, "the-ascent/garden": 0.45,
  "sumbreak/tile": 0.52, "sumbreak/number": 0.5, "sumbreak/merge": 0.52, "who-am-i/card": 0.4, "who-am-i/question": 0.6, "who-am-i/marker": 0.36, "who-am-i/reveal": 0.4, "guess-the/guess": 0.4, "guess-the/reveal": 0.55, "guess-the/celebration": 0.28,
};
/** When to look: `skip` ms first (or until the puzzle is solved and celebrates), then `frames` looks, `step` ms apart. */
const LOOK = { skip: 0, step: 300, frames: 22 };
const TIMING = {
  "2048/merge": { skip: 1700, step: 67, frames: 11 },
  "sudoku/finish": { skip: 300, step: 120, frames: 14 },
  "zip/finish": { solved: true, step: 200, frames: 12 },
  "tango/finish": { solved: true, step: 200, frames: 12 },
  "patches/effect": { solved: true, step: 200, frames: 12 },
  "queens/effect": { solved: true, step: 200, frames: 12 },
  "guess-the/reveal": { step: 150, frames: 40 },
};
/** Covers and curtains: prefer a moment with something to see over a plain filled frame. */
const DETAILED = new Set(["guess-the/reveal", "who-am-i/reveal"]);
const origin = process.env.ORIGIN ?? "http://localhost:3000";
const work = mkdtempSync(join(tmpdir(), "thumbs-"));
mkdirSync(out, { recursive: true });

/** Time and chance under our control, so two looks can be compared at exactly the same moment. */
function clockScript() {
  const realTimeout = window.setTimeout.bind(window);
  const realFrame = window.requestAnimationFrame.bind(window);
  let now = 1000;
  let seed = 7;
  let next = 1;
  let frames = new Map();
  let timers = new Map();
  let born = new WeakMap();
  const start = 1.79e12;
  performance.now = () => now;
  Date.now = () => start + now;
  Math.random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  window.requestAnimationFrame = (run) => (frames.set(++next, run), next);
  window.cancelAnimationFrame = (id) => frames.delete(id);
  window.setTimeout = (run, wait = 0, ...args) => (timers.set(++next, { run: () => run(...args), at: now + wait }), next);
  window.setInterval = (run, wait = 0, ...args) => (timers.set(++next, { run: () => run(...args), at: now + wait, every: Math.max(16, wait) }), next);
  window.clearTimeout = window.clearInterval = (id) => timers.delete(id);
  const styles = () => {
    for (const animation of document.getAnimations()) {
      if (!born.has(animation)) {
        born.set(animation, now);
        animation.pause();
      }
      animation.currentTime = now - born.get(animation);
    }
  };
  const tick = () =>
    new Promise((done) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = done;
      channel.port2.postMessage(0);
    });
  window.clock = {
    reset() {
      now = 1000;
      seed = 7;
      frames = new Map();
      timers = new Map();
      born = new WeakMap();
    },
    settle: () => new Promise((done) => realFrame(() => realFrame(() => realTimeout(done, 40)))),
    async run(ms) {
      for (const end = now + ms; now < end; ) {
        now += 1000 / 30;
        for (const [id, timer] of [...timers]) {
          if (timer.at > now || !timers.has(id)) continue;
          if (timer.every) timer.at += timer.every;
          else timers.delete(id);
          timer.run();
        }
        const due = frames;
        frames = new Map();
        for (const run of due.values()) run(now);
        styles();
        await tick();
      }
    },
  };
}

const bundle = await build({
  stdin: {
    resolveDir: root,
    loader: "tsx",
    contents: `
      import { createRoot } from "react-dom/client";
      import { flushSync } from "react-dom";
      import { CosmeticPreview } from "@/components/arcade/shop/preview";
      import { GAME_COSMETICS } from "@/lib/game-cosmetics";
      window.items = GAME_COSMETICS.map((c) => ({ id: c.id, slug: c.slug, game: c.game, category: c.category }));
      const box = document.getElementById("box");
      let root;
      window.show = async (game, category, slug, moving) => {
        root?.unmount();
        clock.reset();
        root = createRoot(box);
        flushSync(() => root.render(<CosmeticPreview game={game} look={slug ? { [category]: slug } : {}} focus={category} effects={moving ? "full" : "off"} />));
        await clock.settle();
        await document.fonts.ready;
        await clock.run(moving ? 34 : 400);
      };`,
  },
  bundle: true,
  write: false,
  outdir: work,
  format: "iife",
  jsx: "automatic",
  alias: { "@": join(root, "src") },
  banner: { js: `globalThis.process ??= { env: {} };(${clockScript})();` },
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".woff2": "dataurl", ".png": "dataurl", ".webp": "dataurl", ".svg": "dataurl" },
  plugins: [{ name: "public-urls", setup: (b) => b.onResolve({ filter: /^\// }, (args) => (args.kind === "url-token" ? { path: args.path, external: true } : null)) }],
  logLevel: "error",
});
const text = (ext) => bundle.outputFiles.find((file) => file.path.endsWith(ext))?.text ?? "";

const html = await (await fetch(`${origin}/login`)).text();
const sheets = [...html.matchAll(/<link[^>]+href="([^"]+\.css[^"]*)"/g)].map((match) => match[1].replaceAll("&amp;", "&"));
const htmlTag = html.match(/<html[^>]*>/)?.[0] ?? "<html>";
const bodyClass = html.match(/<body[^>]*class="([^"]*)"/)?.[1] ?? "";
const page = `<!DOCTYPE html>${htmlTag}<head>${sheets.map((href) => `<link rel="stylesheet" href="${origin}${href}">`).join("")}<style>${text(".css")}</style>
<style>body{margin:0;background:#120b20!important}#box{width:416px;padding:0}</style></head><body class="${bodyClass}"><div id="box"></div><script src="${origin}/__thumbs.js"></script></body></html>`;

const libs = `${homedir()}/.cache/ms-playwright/deps/root/usr/lib/x86_64-linux-gnu`;
const browser = await chromium.launch({ env: { ...process.env, LD_LIBRARY_PATH: [libs, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":") } });
const failed = [];
try {
  const open = async () => {
    const tab = await browser.newPage({ viewport: { width: 440, height: 640 }, deviceScaleFactor: 2 });
    tab.on("pageerror", (error) => failed.push(error.message.slice(0, 200)));
    await tab.route("**/__thumbs*", (route) =>
      route.request().url().endsWith(".js") ? route.fulfill({ contentType: "text/javascript", body: text(".js") }) : route.fulfill({ contentType: "text/html", body: page }),
    );
    await tab.goto(`${origin}/__thumbs`, { waitUntil: "load" });
    await tab.evaluate(() => document.fonts.ready.then(() => true));
    return tab;
  };
  const tabs = await Promise.all(Array.from({ length: 5 }, open));
  if (failed.length) throw new Error(failed[0]);
  const groups = Object.entries(Object.groupBy(await tabs[0].evaluate(() => window.items), (item) => `${item.game}/${item.category}`)).filter(([key, items]) => !only || only.includes(key) || only.includes(items[0].game));
  // One frame as raw pixels, small for comparing or full size for the card.
  const grab = (tab) => tab.locator("#box > *").first().screenshot({ type: "png" });
  const small = async (png) => (await sharp(png).flatten({ background: "#120b20" }).resize(104).raw().toBuffer({ resolveWithObject: true }));
  const difference = (one, two) => {
    const { width, height } = one.info;
    const map = new Float32Array(width * height);
    if (two.info.height !== height) return map;
    for (let i = 0; i < map.length; i += 1) {
      const sum = Math.abs(one.data[i * 3] - two.data[i * 3]) + Math.abs(one.data[i * 3 + 1] - two.data[i * 3 + 1]) + Math.abs(one.data[i * 3 + 2] - two.data[i * 3 + 2]);
      map[i] = sum > 36 ? Math.min(sum, 200) : 0;
    }
    return map;
  };
  const spread = (data) => {
    const mean = data.reduce((sum, value) => sum + value, 0) / data.length;
    return data.reduce((sum, value) => sum + (value - mean) ** 2, 0) / data.length;
  };
  /** The square of the given size that holds the most change. */
  const focus = (map, width, height, size) => {
    let best = { score: -1, x: 0, y: 0 };
    for (let y = 0; y + size <= height; y += 2)
      for (let x = 0; x + size <= width; x += 2) {
        let score = 0;
        for (let j = y; j < y + size; j += 2)
          for (let i = x; i < x + size; i += 2) {
            const edge = Math.max(Math.abs((i - x) / size - 0.5), Math.abs((j - y) / size - 0.5)) * 2;
            score += map[j * width + i] * (1.15 - edge * edge);
          }
        if (score > best.score) best = { score, x, y };
      }
    return best;
  };
  let done = 0;
  await Promise.all(
    tabs.map(async (tab) => {
      for (let group = groups.shift(); group; group = groups.shift()) {
        const [key, items] = group;
        const [game, category] = key.split("/");
        const moving = MOVING.has(key);
        try {
          const show = (slug) => tab.evaluate(([g, c, s, m]) => window.show(g, c, s, m), [game, category, slug, moving]);
          const timing = { ...LOOK, ...TIMING[key] };
          const wait = (ms) => tab.evaluate((time) => window.clock.run(time), ms);
          if (timing.solved) {
            await show(items[0].slug);
            for (; timing.skip < 15000 && !(await tab.evaluate(() => Boolean(document.querySelector(".puzzle-celebrate")))); timing.skip += 100) await wait(100);
          }
          const skip = async () => {
            for (let time = 0; time < timing.skip; time += 100) await wait(100);
          };
          const probe = async (slug) => {
            await show(slug);
            if (moving) await skip();
            const shots = [];
            for (let i = 0; i < (moving ? timing.frames : 1); i += 1) {
              if (moving) await wait(timing.step);
              shots.push(await small(await grab(tab)));
            }
            return shots;
          };
          const plain = await probe(null);
          const { width, height } = plain[0].info;
          const size = Math.max(8, Math.floor(Math.min(width, height) * (ZOOM[key] ?? 1)));
          // Where and when the change shows best: once per category for still looks, for each effect on its own.
          const locate = async (some) => {
            const detail = plain.map(() => 1);
            const totals = plain.map(() => new Float32Array(width * height));
            for (const item of some) {
              const shots = await probe(item.slug);
              if (DETAILED.has(key)) shots.forEach((shot, i) => (detail[i] = spread(shot.data)));
              const maps = shots.map((shot, i) => difference(shot, plain[i]));
              const peak = Math.max(1, ...maps.map((map) => map.reduce((sum, value) => sum + value, 0)));
              maps.forEach((map, i) => map.forEach((value, index) => (totals[i][index] += value / peak)));
            }
            const spots = totals.map((map, i) => {
              const spot = focus(map, width, height, size);
              return { ...spot, score: spot.score * detail[i] };
            });
            const at = spots.reduce((top, spot, i) => (spot.score > spots[top].score ? i : top), 0);
            return { at, spot: spots[at] };
          };
          // An art style that shows the whole board is centered: a new frame would pull the crop to one side.
          const whole = category === "style" && !(key in ZOOM);
          const middle = { at: 0, spot: { x: (width - size) / 2, y: (height - size) / 2 } };
          const shared = moving ? null : whole ? middle : await locate([1, 4, 7].map((i) => items[i % items.length]));
          for (const item of sample ? items.slice(2, 5) : items.filter((one) => !process.env.ITEMS || process.env.ITEMS.split(",").some((slug) => JSON.stringify(one).includes(`"${slug}"`)))) {
            const { at, spot } = shared ?? (await locate([item]));
            await show(item.slug);
            // The same steps as while comparing, so it is the same moment.
            if (moving) {
              await skip();
              for (let i = 0; i <= at; i += 1) await wait(timing.step);
            }
            const png = await grab(tab);
            const full = await sharp(png).metadata();
            const k = full.width / width;
            const side = Math.min(Math.round(size * k), full.width, full.height);
            const left = Math.min(Math.round(spot.x * k), full.width - side);
            const top = Math.min(Math.round(spot.y * k), full.height - side);
            writeFileSync(join(out, `${item.id}.webp`), await sharp(png).flatten({ background: "#120b20" }).extract({ left, top, width: side, height: side }).resize(224, 224).webp({ quality: 80 }).toBuffer());
            done += 1;
          }
        } catch (error) {
          failed.push(`${key}: ${String(error).slice(0, 200)}`);
        }
      }
    }),
  );
  console.log(`${done} saved, ${failed.length} errors`, failed.slice(0, 5));
} finally {
  await browser.close();
}
