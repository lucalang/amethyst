/**
 * The in-app update log ("What's new"): the single source of truth, newest first.
 * Each release has a short overview (intro + 3–5 highlights) shown on /whats-new and
 * detailed notes shown on /whats-new/<id>. Every user-visible change ships with a release
 * here in this same format.
 *
 * Dates: `date` is the RELEASE date — the calendar day (Europe/Zurich) of the first successful
 * production deployment that contained the change, not the day work started and never a date
 * taken from a migration filename (those are sequence numbers and may lie in the future).
 * Unreleased work uses the day it is expected to deploy and is corrected if that slips.
 * Date-only strings are formatted as UTC calendar days so no time zone can shift them.
 * Ids are stable keys and may contain an outdated date; never derive dates from them.
 */

export type ChangeKind = "new" | "improved" | "fixed";
export type ChangeLink = { href: string; label: string };
export type ChangeAction = "preview-intro";
export type ReleaseIcon = "megaphone" | "palette" | "box" | "medal" | "trophy" | "gamepad" | "link" | "image" | "home" | "shapes" | "folder" | "tag" | "upload" | "notebook" | "sparkles" | "tasks" | "flask";

/** One line of the overview: a recognizable feature name and a short explanation. */
export type Highlight = { kind: ChangeKind; feature: string; text: string };

/** One topic of the full release notes. */
export type ReleaseNote = {
  title: string;
  body: string;
  points?: string[];
  /** Where to find it, in words ("Settings → Themes"). */
  where?: string;
  link?: ChangeLink;
  /** A safe in-place preview instead of (or next to) a link. */
  action?: ChangeAction;
};

export type Release = {
  /** Stable id: the detail page address and the "last seen" marker. Never change it. */
  id: string;
  /** Former release ids remain valid links to a consolidated entry. */
  aliases?: readonly string[];
  date: string;
  title: string;
  intro: string;
  icon: ReleaseIcon;
  /** Breaking change or required action; shown on the overview and the detail page. */
  notice?: string;
  highlights: Highlight[];
  details: Partial<Record<ChangeKind, ReleaseNote[]>>;
};

export const CHANGE_KINDS: readonly ChangeKind[] = ["new", "improved", "fixed"];

const RELEASES: readonly Release[] = [
  {
    id: "2026-12-25-fruit-slice-redrawn",
    date: "2026-12-25",
    title: "Fruit Slice, redrawn from the board up",
    intro: "Everything in the game has a new look, cuts feel heavier, and every cosmetic was reworked.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "A new look", text: "Ripe, lit fruit on a real board. Halves tumble open so you see the cut, juice flies the way you swiped, and stains run before they fade." },
      { kind: "improved", feature: "Bombs you can feel", text: "A bomb goes off with a blast and a short shake. Slip past one and a red ring shows how close it was." },
      { kind: "improved", feature: "Every cosmetic", text: "All blades, fruit skins, backgrounds and juice are redrawn. Several became something new, such as Porcelain, Constellation, Ribbon Candy, Paper Umbrellas and Bee Swarm. What you own stays yours." },
      { kind: "new", feature: "Cut Paper and seven sets", text: "A new art style snipped from colored card, and seven matching sets that cost 20% less than their pieces." },
    ],
    details: {},
  },
  {
    id: "2026-12-25-fruit-slice-bonus-fruit",
    date: "2026-12-25",
    title: "Three special fruit in Fruit Slice",
    intro: "Watch for new fruit between the ordinary ones, and keep some strength for the end of an Arcade round.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Golden fruit", text: "Rare, fast and worth 10 points. It crosses the board in every mode except Zen, and missing it costs nothing." },
      { kind: "new", feature: "Ice fruit", text: "In Arcade and the Daily run. Slice it and everything slows for three seconds, clock included, with a fan of fruit ready for a big combo." },
      { kind: "new", feature: "Pomegranate", text: "When the time is up in Arcade and the Daily run, one huge fruit comes up. Every slash is a point until it bursts." },
    ],
    details: {},
  },
  {
    id: "2026-12-25-sudoku-papers",
    date: "2026-12-25",
    title: "New papers for Sudoku",
    intro: "Sudoku stays calm, but everything you can equip for it is redrawn, and the board now answers when you finish something.",
    icon: "notebook",
    highlights: [
      { kind: "improved", feature: "Board themes", text: "All ten are painted sheets with a margin: a newspaper with a masthead, a sea chart, a star map, a chalkboard in an oak frame and more." },
      { kind: "new", feature: "Finishing touches", text: "A new kind of cosmetic for completing a row, column, box or puzzle: Red Pen, Join the Dots, Tea Break, Carriage Return, Carbon Copy and Abacus." },
      { kind: "improved", feature: "Highlights", text: "Not just another tint: felt pen, pencil hatching, watercolour, corner marks and other ways to mark a page." },
      { kind: "new", feature: "Art styles", text: "Letterpress and Pocket Game are new. 8-Bit and Sketchbook are redrawn." },
      { kind: "new", feature: "Sets", text: "Seven matching looks: Sunday Paper, Tea House, Night Watch, Drafting Table, Schoolroom, Post Room and Homework." },
    ],
    details: {
      new: [
        {
          title: "The board answers",
          body: "Complete a row, a column or a box and its numbers answer one after another, from 1 to 9. A solved puzzle does the same across the whole board before your result appears.",
          points: [
            "Six other finishing touches are in the shop. Each has its own ending for a solved puzzle.",
            "With effects turned down you get the plain version, with effects off the board stays still.",
          ],
          where: "Arcade → Sudoku → Shop → Finishing touches",
          link: { href: "/arcade/sudoku/shop", label: "Open the Sudoku shop" },
        },
        {
          title: "Sets and new pieces",
          body: "A set costs 20% less than its pieces, and pieces you already own are not charged again.",
          points: [
            "Printed & Penned sets the puzzle in type and your own answers in handwriting.",
            "Two new grids: Stitched Patches and Drafted, whose lines run past the corners.",
          ],
        },
      ],
      improved: [
        {
          title: "Same puzzles, better paper",
          body: "Rules, times and controls are exactly the same. Everything you had bought or equipped is still yours, in its new version.",
          points: [
            "Parchment is now called Sea Chart and Midnight is Star Map. Several highlights have new names too.",
            "Citrus marks the row and the column in different colours, and Deep Ocean gets paler with every step away from your cell.",
            "A number with none left to place shows a check mark on its key.",
          ],
          where: "Arcade → Sudoku",
          link: { href: "/arcade/sudoku", label: "Play Sudoku" },
        },
      ],
      fixed: [
        {
          title: "Missing lines",
          body: "Crosshairs and Rounded Boxes left out some of their lines. They are complete now.",
        },
      ],
    },
  },
  {
    id: "2026-12-25-snake-look",
    date: "2026-12-25",
    title: "Snake in the evening courtyard",
    intro: "Snake moves into a sunny courtyard with flowers all round, and the snake itself is redrawn from nose to tail.",
    icon: "palette",
    highlights: [
      { kind: "improved", feature: "Snake", text: "The standard board is now a paved court in low sun, with a planted border and the shadow of a tree." },
      { kind: "improved", feature: "The snake", text: "Its eyes follow the nearest fruit, its jaws open as it gets close, and it looks scared in front of a wall." },
      { kind: "improved", feature: "Fruit and objects", text: "All fifteen fruits, keys, crates, bricks and mines are redrawn in the evening light. Maze walls join up and grow ivy." },
      { kind: "new", feature: "Sets", text: "Seven matching looks, each with a map, a skin and an eating effect: Candy Shop, Rock Pool, Harvest, Winter Peak, Tea Garden, Volcano and Starlit Desert." },
      { kind: "new", feature: "New pieces", text: "Two art styles, Clean and Bold and Storybook, and three eating effects: Snow Puff, Leaf Swirl and Ember Burst." },
      { kind: "improved", feature: "Snake cosmetics", text: "All ten maps have a painted border with its own light and weather, skins follow every bend smoothly, and all ten eating effects are redrawn." },
      { kind: "improved", feature: "Pixel, Neon and Roman Mosaic", text: "These three art styles are reworked, with frames of their own. Hand-drawn and Clay stay as they were." },
      { kind: "fixed", feature: "Landmines", text: "The warning stripes stay inside their danger zone." },
    ],
    details: {
      new: [
        {
          title: "Snake sets",
          body: "Buy a whole set at once, or only the pieces you like.",
          points: [
            "A set costs 20% less than its pieces. Pieces you already own are not charged again.",
            "One button puts the whole set on. Every piece also goes with anything else, in any art style.",
          ],
          where: "Arcade → Snake → Shop → Sets",
          link: { href: "/arcade/snake/shop", label: "Open the Snake shop" },
        },
      ],
      improved: [
        {
          title: "Same game, new picture",
          body: "Rules, speed, board sizes and controls are exactly the same, so your records still count.",
          points: [
            "Swallowed fruit moves down the body as a bulge, bites splash juice and a crash leaves the snake seeing stars.",
            "Everything you had bought or equipped is still yours, in its new version.",
            "Walls and rocks are made of what the map has: snow on the peaks, gumdrops in Candy Land, glowing basalt by the lava.",
            "With effects turned down, the leaf shadows hold still.",
          ],
          where: "Arcade → Snake",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
      ],
    },
  },
  {
    id: "2026-12-24-flutter-look",
    date: "2026-12-24",
    title: "Flutter in evening light",
    intro: "Flutter is redrawn from the ground to the clouds, with a new bird, and nearly every cosmetic in its shop is redrawn to match.",
    icon: "palette",
    highlights: [
      { kind: "improved", feature: "Flutter", text: "A new standard look with deep landscapes and glowing crystals. Day, sunset, night, storm and space each have a land of their own." },
      { kind: "new", feature: "Robin", text: "The new standard bird beats its wings, looks scared when a pillar gets close and blinks now and then." },
      { kind: "new", feature: "Sets", text: "Seven matching looks, painted down to single stones and petals, each with a landscape, pillars, a flyer and a trail: Moonlit Garden, Deep Reef, Haunted Manor, Clockwork City, Sakura Festival, Dragon Peak and Ink Mountains." },
      { kind: "new", feature: "New pieces", text: "Five landscapes, six flyers, five trails and four pillar skins join the shop." },
      { kind: "new", feature: "Art styles", text: "Travel Poster, Cartoon and Ink Scroll redraw the whole flight, together with everything else you have equipped." },
      { kind: "improved", feature: "Flutter cosmetics", text: "All flyers, trails, pillars and landscapes are redrawn. Every landscape now changes with the five places." },
    ],
    details: {
      new: [
        {
          title: "How sets work",
          body: "Buy a whole set at once, or only the pieces you like.",
          points: [
            "A set costs 20% less than its pieces. Pieces you already own are not charged again.",
            "One button puts the whole set on. Every piece also goes with anything else, in any art style.",
            "Sets take the place of the three Flutter worlds, which could not be combined with your other cosmetics.",
          ],
          where: "Arcade → Flutter → Shop → Sets",
          link: { href: "/arcade/flutter/shop", label: "Open the Flutter shop" },
        },
      ],
      improved: [
        {
          title: "Same game, new picture",
          body: "The rules, the gaps, the hitbox and the Daily course are exactly the same, so your records still count.",
          points: [
            "Everything you had bought or equipped is still yours and only looks better.",
            "Some items have a new name that fits their new picture. Desert Mesa is now Desert Pyramids, for example, and Outer Space is now Moon Station.",
            "With effects turned down, the scenery holds still.",
          ],
          where: "Arcade → Flutter → Shop",
          link: { href: "/arcade/flutter/shop", label: "Open the Flutter shop" },
        },
      ],
    },
  },
  {
    id: "2026-12-24-2048-cosmetics",
    date: "2026-12-24",
    title: "Every 2048 cosmetic, redone",
    intro: "Tile sets were mostly colors and merge effects looked alike. Now each one has its own pictures or its own movement, and four new ones join the shop.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "2048 tiles", text: "Precious climbs from stone and metal to cut gems. Glazed Ceramic has its numbers pressed into the clay." },
      { kind: "new", feature: "2048 boards", text: "The Velvet Tray and the Walnut Tray have a carved place for every tile, on every board size." },
      { kind: "improved", feature: "2048 tiles and boards", text: "All ten tile sets and all ten boards are repainted. Every number has its own picture." },
      { kind: "improved", feature: "Merge effects", text: "All ten are new: tiles slam down, flip over, glow like hot metal or push their neighbors away." },
      { kind: "improved", feature: "Number fonts", text: "Digits are much bigger and sit in the middle of the tile. The Wooden art style is now real wood." },
    ],
    details: {
      new: [
        {
          title: "What you own stays yours",
          body: "Everything you had bought or equipped is still there under the same name and only looks better.",
          points: ["Tiles, boards, fonts, merge effects and art styles can all be combined.", "With effects turned down, the boards hold still and merges stay calm."],
          where: "Arcade → 2048 → Shop",
          link: { href: "/arcade/2048/shop", label: "Open the 2048 shop" },
        },
      ],
    },
  },
  {
    id: "2026-12-24-2048-look",
    date: "2026-12-24",
    title: "A new look and feel for 2048",
    intro: "2048 is redrawn: flat, bold tiles with a new color for every number, and moves that feel like they have weight.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "2048", text: "Every number has its own color, and the digits fill the whole tile." },
      { kind: "improved", feature: "2048", text: "Tiles follow your finger or mouse while you swipe. Drag back to cancel the move." },
      { kind: "improved", feature: "2048", text: "Merges hit harder the bigger the number. New biggest tiles, reaching 2048 and a full board each get their own moment." },
      { kind: "new", feature: "2048", text: "A row under the board shows the tiles you have reached and what comes next." },
    ],
    details: {
      new: [
        {
          title: "If you liked the old look",
          body: "The beige tiles and board are now an art style called Classic. If you already had an account, you own it for free.",
          points: ["Rules, boards, scores and saved games are the same.", "Your equipped tiles, boards, fonts, merge effects and styles stay equipped."],
          where: "Arcade → 2048 → Shop → Art styles",
          link: { href: "/arcade/2048/shop", label: "Open the 2048 shop" },
        },
      ],
    },
  },
  {
    id: "2026-12-24-art-styles",
    date: "2026-12-24",
    title: "New art styles, and Worlds",
    intro: "Many art styles were little more than a filter. Now a style redraws everything on screen in its own technique, and whatever else you have equipped stays.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Gem Chase", text: "Soft Clay, Roman Mosaic and Art Deco are new. Pixel, Chalkboard and Rubber Hose are redrawn." },
      { kind: "new", feature: "Flutter", text: "Soft Clay, Stained Glass and Ukiyo-e Woodblock are new. 8-Bit and Pop Art are redrawn." },
      { kind: "new", feature: "Space Blaster", text: "Neon Tubes, Hand-drawn and Pulp Cover are new. Pixel and Comic Book are redrawn." },
      { kind: "new", feature: "Tower Stacker", text: "Hand-drawn, Carved Wood and Bauhaus Poster are new. Voxel and Toon Ink are redrawn." },
      { kind: "improved", feature: "Fruit Slice", text: "Cartoon, Pixel, Watercolor and Neon Sign are redrawn." },
      { kind: "improved", feature: "Snake", text: "Pixel, Neon and Roman Mosaic are redrawn. Hand-drawn and Clay stay as they were." },
      { kind: "improved", feature: "2048", text: "Retro, Candy and Glass are redrawn." },
      { kind: "improved", feature: "Front Wars", text: "All five styles redraw the land, sea, buildings and attacks." },
      { kind: "improved", feature: "The Descent", text: "All five styles redraw the scenery, lanterns and panels." },
      { kind: "improved", feature: "Who Am I", text: "All five styles redraw the panels, portraits and log." },
      { kind: "improved", feature: "Guess The", text: "All five styles redraw the cards and panels. Flags and pictures are never changed." },
      { kind: "new", feature: "Worlds", text: "A new shop section with 8 whole places to play in, from an old library to a deep-sea trench." },
    ],
    details: {
      new: [
        {
          title: "If you owned a style that was replaced",
          body: "You own the new one now, at no cost. If it was equipped, the new one is equipped.",
          points: [
            "Rules, sizes, speed and scoring are the same.",
            "Skins, trails, skies and effects keep their shape and color in every style.",
          ],
          where: "Arcade → a game → Shop",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
        {
          title: "Worlds",
          body: "A world is a whole place with its own scenery and figures, so it takes over from the art style and most other looks while it is equipped.",
          points: [
            "Tower Stacker: Old Library, Clockwork and High-Rise.",
            "Space Blaster: Star Atlas, Deep Dive and Sky Ace.",
            "Gem Chase: Torchlit Tomb and Crystal Mine.",
          ],
          where: "Arcade → a game → Shop → Worlds",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-12-23-puzzle-styles",
    date: "2026-12-23",
    title: "Eight new styles for the puzzle games",
    intro: "Zip, Patches, Tango and Queens shared the same Pixel and Frosted Glass styles. Now each game has two of its own instead.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Zip", text: "Circuit Board runs your path as a copper trace between solder pads. Raked Sand draws it into a sand garden between smooth stones." },
      { kind: "new", feature: "Patches", text: "Farmland turns your patches into fields seen from the air. Marquetry lays them as thin wood veneers in a walnut frame." },
      { kind: "new", feature: "Tango", text: "Day & Night makes every square a small window with a bright or a starry sky. Coin Cabinet holds struck gold suns and silver moons." },
      { kind: "new", feature: "Queens", text: "Kingdom Map draws every region as a land of its own. Jewel Box pads them in velvet between gold dividers." },
    ],
    details: {
      new: [
        {
          title: "If you owned Pixel or Frosted Glass",
          body: "You own its replacement now, at no cost. If it was equipped, the new one is equipped.",
          points: [
            "Sketchbook, Soft Clay, Ukiyo-e Woodblock and each game's own style are unchanged.",
            "Your colors, symbols, markers and crowns still apply.",
          ],
          where: "Arcade → Zip, Patches, Tango or Queens → Shop",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-12-23-sudoku-boards",
    date: "2026-12-23",
    title: "Three new Sudoku boards",
    intro: "Three of Sudoku's art styles mostly changed the lettering. In their place are three boards built from real pieces.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Station Board", text: "An old departure board: every number sits on split flaps that flip when you enter it. It replaces LED Lightboard." },
      { kind: "new", feature: "Wooden Tray", text: "Engraved maple tiles in a walnut tray, with your own numbers on cherry tiles. It replaces Swiss Poster." },
      { kind: "new", feature: "Painted Tiles", text: "Glazed white tiles whose painted corners join into flowers across the board. It replaces Carved Stone." },
    ],
    details: {
      new: [
        {
          title: "If you owned one of the old three",
          body: "You own its replacement now, at no cost. If it was equipped, the new one is equipped.",
          points: [
            "Your theme tints the wood, glaze and cards, and your font and highlights still apply. Line styles from Grids are mostly covered by the pieces.",
            "8-Bit, Sketchbook and the standard board are unchanged.",
            "With animations off, the flaps don't flip.",
          ],
          where: "Arcade → Sudoku → Shop",
          link: { href: "/arcade/sudoku", label: "Play Sudoku" },
        },
      ],
    },
  },
  {
    id: "2026-12-23-artwork-frames",
    date: "2026-12-23",
    title: "Artwork frames, remade",
    intro: "56 of the 59 artwork frames are now sculpted pictures instead of simple drawings, everywhere you see them and in 3D. Two brand-new frames join the shop.",
    icon: "image",
    highlights: [
      { kind: "improved", feature: "Every frame", text: "Carved wood, forged iron, sea glass, lace and more, each with its own shape. Only Holographic edge, Aurora trace and Celestial prism stay as they were." },
      { kind: "improved", feature: "Anime frames", text: "Each one now shows things from its own story, from a neon city under the moon to a bridge over the koi river." },
      { kind: "new", feature: "Soul Reaper and The Almighty", text: "Two new frames in the Cosmetics shop: a captain's coat with crossed blades, and living shadow full of eyes." },
      { kind: "improved", feature: "In 3D", text: "In the artwork viewer the frames are solid: turn a cover and you see their depth from the side." },
    ],
    details: {
      improved: [
        {
          title: "New artwork frames",
          body: "You keep every frame you own, and your covers keep the frame you gave them. They simply look new.",
          points: [
            "All covers in a collection have the same full size, framed or not. Neighbouring frames may grow into each other.",
            "Search for a show to find its frames and themes, in every cosmetics search. The Japanese title, a short name or a main character works too, such as Jojos, Gotoubun or Kaneki, and a small typo is fine.",
            "Portrait and square covers have their own version of every frame.",
            "Frames with lights glow softly. With reduced or no animations they stay still.",
            "The collection showcase film uses the new frames too.",
          ],
          where: "Settings → Artwork frames",
          link: { href: "/settings/frames", label: "Choose your frame" },
        },
      ],
    },
  },
  {
    id: "2026-12-23-case-opening",
    date: "2026-12-23",
    title: "Opening cases, rebuilt",
    intro: "Cases now open full screen: hold the case until the clasp gives, then watch the new reel come out of it. Claiming is gone.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Hold to open", text: "Press and hold the case until its lid springs open, or just click it. The reel starts right after the lid lifts." },
      { kind: "improved", feature: "The reel", text: "It now rises out of the open case and shows the real rewards as cards in their rarity's colour, between rails that match the case, with a burst of light on the result. Several cases spin in rows and stop one after another." },
      { kind: "improved", feature: "No more claiming", text: "Rewards are yours the moment a case opens, even if you close the page before looking at them." },
      { kind: "improved", feature: "Reveals", text: "Rewards are shown large and in use; when you open several, click one to make it bigger. Duplicates burst into Coins that fly to your balance." },
      { kind: "new", feature: "Four new chests", text: "Release in amethyst, Star in blue enamel with an orrery, Rose with stained glass and Atelier with framed paintings. Before you open one, it floats and rattles in front of rewards it can hold." },
      { kind: "improved", feature: "Game cosmetics", text: "Every game cosmetic now shows a picture of itself from its game, instead of one icon per category: in cases, your Inventory, the Index and the Season Pass." },
    ],
    details: {
      improved: [
        {
          title: "Opening many cases",
          body: "Cases are still opened ten at a time, and each batch gets its own reels.",
          points: [
            "“Skip to results” opens the rest without the reels; “Stop here” keeps them in your Inventory.",
            "The overview at the end lists everything you got, best first, with repeats counted together.",
            "“Open again” starts over with the same amount.",
            "Odds and duplicate refunds are behind the Odds button. The chances and refunds themselves haven’t changed.",
            "With animations off, opening goes straight to the overview.",
          ],
          where: "Inventory → Cases",
          link: { href: "/inventory?tab=cases", label: "Open your cases" },
        },
      ],
    },
  },
  {
    id: "2026-12-22-throne-room",
    date: "2026-12-22",
    title: "A new Throne Room",
    intro: "The Coins leaderboard now fills the whole page: the Amethyst treasury at night, with the full ranking always beside it.",
    icon: "trophy",
    highlights: [
      { kind: "improved", feature: "Throne Room", text: "A dark marble hall in violet moonlight fills the whole page, with amethyst growing out of the gold. You fly in from above and stop in front of the throne." },
      { kind: "improved", feature: "The ranking", text: "The top 25 are always in view next to the hall, and follow your colour theme. Your own place stays in view, with the coins you need to overtake the next player." },
      { kind: "new", feature: "The top 10 in the hall", text: "Everyone in the top 10 is there with their profile picture. Ranks 4 to 10 have their own banners with rank, name and coins." },
      { kind: "improved", feature: "Podium", text: "The top three have their rank, name and coins engraved on tablets. Framed portraits stand on the throne and on the silver and bronze plinths." },
      { kind: "improved", feature: "Treasure", text: "Mountains of gold with chests, crowns, swords and gems fill the hall. The piles on the second and third plinths follow each player's coins." },
      { kind: "fixed", feature: "Admin Dashboard", text: "In the Flashy style, the gem picker no longer sits on top of the buttons in the sidebar." },
    ],
    details: {
      improved: [
        {
          title: "A new Throne Room",
          body: "The hall was built from scratch, with carved arches, dark marble columns, an inlaid floor and a gold throne with its crown. It is night: moonlight falls on the throne through violet haze, and only the treasure and the candles shine warm.",
          points: [
            "On the way in you pass the banners of ranks 10 to 4, then arrive at the podium.",
            "Drag to look around in every direction and scroll to zoom in.",
            "Click one of the top 10 in the ranking to fly to their place. One button brings you back to the podium.",
            "The coin rain and neon gems are gone.",
            "On phones, the ranking is below the hall.",
            "With animations off, you see a still view of the throne.",
          ],
          where: "Arcade → Throne Room",
          link: { href: "/arcade/throne-room", label: "Enter the Throne Room" },
        },
      ],
    },
  },
  {
    id: "2026-12-19-sounds-steps-chances",
    date: "2026-12-19",
    title: "Real sounds, quicker reveals, multi-add steps and custom wheel odds",
    intro: "Every sound outside the games now uses real recordings. Season Pass reveals are much quicker, you can add many steps at once, delete entries from their menu, and give Spin Wheel choices their own chances.",
    icon: "sparkles",
    notice: "Crystal and Typewriter sound packs are gone. If you used one, you now hear Classic.",
    highlights: [
      { kind: "improved", feature: "Real sounds", text: "To Do, the shop, Season Pass, cases, the Spin Wheel, achievements, the Inbox, the Vault and the Time Machine now play real recordings. Packs: Classic, Marimba and 8-bit." },
      { kind: "improved", feature: "Season Pass reveal", text: "Claiming many rewards at once shows them much faster. Click or press a key to show them all at once." },
      { kind: "new", feature: "Add many steps", text: "Paste several lines into Add step, or use Add multiple, to add one step per line in To Do and entry checklists." },
      { kind: "new", feature: "Delete from the menu", text: "The ⋯ menu on an entry card can delete the entry (it goes to Recently deleted)." },
      { kind: "new", feature: "Custom chances", text: "Give any Spin Wheel choice its own chance, like 70% Yes and 30% No. Slices resize to match." },
    ],
    details: {
      improved: [
        {
          title: "Real recordings everywhere",
          body: "The games already used real recordings. Now the rest of Amethyst does too: switch clicks, knocks, cards and clay chips, with a quiet harp for rewards. Everything stays quiet and short.",
          points: [
            "To Do: checking, unchecking and adding.",
            "Shop, cases, Season Pass, achievements and the Inbox.",
            "Spin Wheel ticks and landing, and the Vault and Time Machine.",
          ],
          where: "Everywhere, while Sound effects is on",
        },
        {
          title: "Three sound packs",
          body: "Classic is the default. Marimba plays a real marimba note on every action, and 8-bit keeps its old-console blips. Crystal and Typewriter were removed; if you used one, you now hear Classic.",
          where: "Settings → Sound pack",
          link: { href: "/settings#sound-pack-label-setting", label: "Pick a sound pack" },
        },
        {
          title: "Special pages keep their own sounds",
          body: "Cases, the Spin Wheel, the Vault and the admin tools now sound the same in every sound pack.",
          points: [
            "Cases: a new lid opening, a crisp reel tick and a new item landing.",
            "Spin Wheel: the flapper now clicks steadily as the wheel turns, even with only two or three choices.",
            "Vault and admin: new futuristic select, confirm, error, sending and access-granted sounds. Hovering is silent.",
            "Classic: a softer plop for adding a task and a lower switch for checking one.",
          ],
          where: "Cases, Spin Wheel, Vault and Admin",
        },
        {
          title: "Quicker Season Pass reveals",
          body: "Rewards now appear much faster. Big claims still take a little longer than small ones, but even a very big claim finishes in about three seconds.",
          points: ["Click anywhere or press a key to show every reward at once."],
          where: "Arcade → Season Pass",
        },
      ],
      new: [
        {
          title: "Add many steps at once",
          body: "Paste a list with several lines into Add step and every line becomes a step. Add multiple opens the same editor as multi-add tasks, where you can check and edit lines before adding them.",
          where: "To Do steps and entry checklists",
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Delete an entry from its menu",
          body: "Open the ⋯ menu on an entry card and choose Delete entry. You confirm first, and the entry goes to Recently deleted, where you can restore it.",
          where: "Entry cards and rows",
        },
        {
          title: "Custom Spin Wheel chances",
          body: "Every choice has a % field. Leave it on Auto for an equal share, or type a chance. Auto choices split whatever is left, and each slice is as big as its chance.",
          points: ["The chances must add up to 100%. Equal chances in the menu resets them all."],
          where: "Spin Wheel → choices",
          link: { href: "/spin-wheel", label: "Open Spin Wheel" },
        },
        {
          title: "Username rules",
          body: "New usernames are checked for insults, slurs and sexual words, including l33t spellings. Admins can also reset a username that breaks the rules, and that player picks a new one on their next visit.",
          where: "Settings → Profile",
        },
      ],
    },
  },
  {
    id: "2026-12-14-collections-bets-limits",
    date: "2026-12-14",
    title: "Big collections fixed, typed bets and uncapped wins",
    intro: "Season Pass items show up and work again for players who own a lot of items, you can type your bet straight into the bet, and Mines and Towers wins are uncapped.",
    icon: "trophy",
    highlights: [
      { kind: "fixed", feature: "Season Pass items", text: "Items you claimed from the Season Pass can be equipped again and appear in the Index, even if you own more than 1,000 items." },
      { kind: "improved", feature: "Typed bets", text: "In Coin Slots, Plinko, Crash, Mines and Towers, click the bet and type any amount. − and +, Min and Max still work; the separate Exact bet field is gone." },
      { kind: "improved", feature: "Uncapped wins", text: "A Mines or Towers round is no longer capped at 100,000,000 coins." },
    ],
    details: {
      fixed: [
        {
          title: "Season Pass items work again",
          body: "Once an account owned more than 1,000 items, only the first 1,000 were loaded, so the newest ones, often Season Pass rewards, were missing. They couldn't be picked in Customization and were left out of the Index and the shops.",
          points: ["Every owned item now loads, however many you have.", "Nothing was lost: the items were always yours."],
          where: "Customization, Inventory and the Index",
          link: { href: "/collection-index", label: "Open the Index" },
        },
      ],
      improved: [
        {
          title: "Type your bet",
          body: "The bet between − and + is now a field: click it, type an amount and press Enter (or click away). It stays between the game's smallest and largest bet.",
          where: "Arcade → Gambling",
          link: { href: "/arcade/slots", label: "Open Coin Slots" },
        },
        {
          title: "Uncapped Mines and Towers wins",
          body: "A single round used to pay at most 100,000,000 coins. Now it pays the full multiplier. The only limit is that a wallet holds at most 2,147,483,647 coins.",
          where: "Arcade → Mines and Towers",
        },
      ],
    },
  },
  {
    id: "2026-12-12-stats-gambling",
    date: "2026-12-12",
    title: "Gambling stats, coin leaderboards and the Throne Room",
    intro: "Stats has a new Gambling section with coins in and out of all five gambling games. Each of those games has its own leaderboard of who won the most, and the new Throne Room crowns who has the most coins.",
    icon: "trophy",
    highlights: [
      { kind: "new", feature: "Gambling stats", text: "Coins dumped in and coins made for Coin Slots, Towers, Mines, Crash and Plinko, for you or for everyone, counted from every round on record." },
      { kind: "new", feature: "Per-game numbers", text: "Slot spins; Towers runs, towers cleared and floors cleared per difficulty; Mines runs and amethysts uncovered; Crash flights and stacked multipliers; Plinko balls per risk and per rows. Each breakdown has a total." },
      { kind: "new", feature: "Most coins won", text: "Coin Slots, Towers, Mines, Crash and Plinko join the Leaderboards under Gambling, ranking the net coins players won in each. The same board sits under each game." },
      { kind: "improved", feature: "Graphs everywhere", text: "Every stat now has an evolution graph: the gambling stats, the 2048, Flutter and Snake totals (Yours and Everyone), lines by language and the largest file." },
      { kind: "new", feature: "The Throne Room", text: "A 3D treasure hall for the richest players: the wealthiest on a golden throne under a floating crown, two more on silver and bronze pedestals, and everyone else in the Royal Ledger." },
    ],
    details: {
      new: [
        {
          title: "Gambling stats",
          body: "Switch between Yours and Everyone. Totals come from every round on record; a Mines, Towers or Crash round still in play counts once it ends.",
          points: [
            "Every game: coins dumped in (bets) and coins made (payouts, winning bets included), plus the net.",
            "Coin Slots: spins. Mines: runs and amethysts uncovered (safe tiles).",
            "Towers: runs, towers cleared (all eight floors, cashed out) and floors cleared, each in total and per difficulty.",
            "Crash: flights, and every flight's multiplier stacked up (how high each rocket got, cashed out or not). Plinko: balls dropped in total, per risk and per number of rows.",
          ],
          where: "Stats → Gambling",
          link: { href: "/stats/gambling", label: "Open Gambling stats" },
        },
        {
          title: "Most coins won, per game",
          body: "Each gambling game has a leaderboard of net coins won in it (paid out minus bet), in the same style as every other board. Find them on the Leaderboards page under Gambling, or below each game. You always see your own place.",
          where: "Arcade → Leaderboards → Gambling",
          link: { href: "/arcade/leaderboards?game=slots", label: "Open the gambling boards" },
        },
        {
          title: "A graph for every stat",
          body: "Open any stat's graph to see how it grew, day by day.",
          points: [
            "Gambling: every stat, for you and for everyone, rebuilt from every finished round on record.",
            "Minigames: the 2048, Flutter and Snake totals on both tabs. Score, pillars, games, fruit and runs go back to your earlier rounds; merges, 2048 games and power-ups start from the day they began counting.",
            "The codebase: the TypeScript share of all lines, and the size of the largest file, on every recorded date.",
          ],
          where: "Stats → Minigames, Gambling and Other",
          link: { href: "/stats/gambling", label: "Open Gambling stats" },
        },
        {
          title: "The Throne Room",
          body: "Who has the most coins in their wallet right now, in a 3D hall of gold, torchlight and falling coins.",
          points: [
            "The richest player's throne stands on a stepped dais under a slowly turning crown; second and third stand on silver and bronze pedestals. Every heap of coins is sized to a fortune.",
            "The camera glides in down the red carpet, then drifts with your pointer.",
            "Places 4 to 25 are written in the Royal Ledger, and Your hoard shows how many more coins it takes to overtake the player above you.",
            "With Motion set to Off (or reduced motion) the hall is a still picture; without 3D support you see the same three on a podium.",
          ],
          where: "Arcade → The Throne Room (also linked from Leaderboards)",
          link: { href: "/arcade/throne-room", label: "Enter the Throne Room" },
        },
      ],
    },
  },
  {
    id: "2026-12-12-who-am-i-exact-bets-puzzle-wagers",
    date: "2026-12-12",
    title: "Who Am I? asks about people, exact bets, and three-puzzle Wagers",
    intro: "Who Am I? can ask about skin tone and gender, every gambling game takes an exact bet next to its presets, and logic puzzle Wager rounds are three puzzles long.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Who Am I?", text: "Five new questions in a new Person category: Am I a woman?, Am I a man?, and light, medium or dark skin." },
      { kind: "new", feature: "Exact bets", text: "Coin Slots, Plinko, Crash, Mines and Towers take any whole-number bet in their range. The presets, − / +, Min and Max still work." },
      { kind: "improved", feature: "Puzzle Wagers", text: "A Zip, Patches, Tango, Queens or Sumbreak round in a Wager is three puzzles in a row. Solve all three; the faster total time wins." },
    ],
    details: {
      new: [
        {
          title: "Skin tone and gender in Who Am I?",
          body: "Every Gemfolk character now has a skin tone (light, medium or dark) and a gender (woman or man) you can ask about.",
          points: [
            "The questions sit in a new Person category, with color swatches for skin tones.",
            "Portraits show both: each skin tone keeps the shade it had, and women have eyelashes.",
            "The character sheet lists both, and the computer opponent uses the new questions too.",
          ],
          where: "Arcade → Who Am I?",
          link: { href: "/arcade/who-am-i", label: "Play Who Am I?" },
        },
        {
          title: "Exact bets",
          body: "Type any whole-number bet into Exact bet, from the smallest to the largest preset. It applies when you press Enter or leave the field.",
          points: [
            "Coin Slots and Plinko: 10 to 10,000. Crash, Mines and Towers: 10 to 100,000.",
            "− and + still step through the presets, starting from whatever you typed.",
            "Max now bets everything you have, up to the game's limit, instead of the largest preset you can afford.",
          ],
          where: "Arcade → Gambling",
          link: { href: "/arcade?shelf=gambling", label: "Open Gambling" },
        },
      ],
      improved: [
        {
          title: "Three puzzles per Wager round",
          body: "One puzzle was over too quickly to settle a bet. A logic puzzle round in a Wager is now three seeded puzzles, the same ones for both players.",
          points: [
            "The next puzzle opens as soon as you solve one, and the clock runs across all three. Pausing still stops it.",
            "The round scores 1,000 points minus 4 per second of your average time per puzzle (at least 100), so the faster total wins.",
            "Leaving before you've solved all three counts as no result, as leaving a run always has.",
            "Sumbreak still proves every solve to the server: all three are checked.",
          ],
          where: "Arcade → Wagers",
          link: { href: "/arcade/wagers", label: "Open Wagers" },
        },
      ],
    },
  },
  {
    id: "2026-12-12-wagers-join-first",
    date: "2026-12-12",
    title: "Joining a wager is easier",
    intro: "Wagers now opens with the challenges you can join, and the challenge builder only appears when you start a new one.",
    icon: "trophy",
    highlights: [
      { kind: "improved", feature: "Wagers", text: "Open challenges come first, with a Join a challenge button at the top. New challenge opens the builder, and Close puts it away again." },
    ],
    details: {
      improved: [
        {
          title: "Join first, build when you want to",
          body: "The full challenge builder used to sit above everyone else's challenges, so joining one meant scrolling past it.",
          points: [
            "Open challenges are listed right after your live matches.",
            "Join a challenge at the top shows how many are open and jumps to them.",
            "New challenge opens the builder and takes you to it. Close hides it again without losing your picks.",
          ],
          where: "Arcade → Wagers",
          link: { href: "/arcade/wagers", label: "Open Wagers" },
        },
      ],
    },
  },
  {
    id: "2026-12-12-season-pass-claim-all",
    date: "2026-12-12",
    title: "See every Season Pass reward you claim",
    intro: "Claiming lots of Season Pass tiers at once now shows every reward, instead of the first eight and a count of the rest.",
    icon: "trophy",
    highlights: [
      { kind: "improved", feature: "Season Pass rewards", text: "The reward reveal shows every reward you claimed, rarest first. A long list scrolls, with the buttons kept at the bottom." },
    ],
    details: {
      improved: [
        {
          title: "Every claimed reward, on one screen",
          body: "Claim All used to show eight rewards and \"+40 more\". Now every reward gets its own card.",
          points: [
            "Cards pop in one after another at a pace you can follow, and cards that land below the screen scroll into view as they arrive. Scroll yourself at any time to take over.",
            "Open Inventory and Nice stay pinned to the bottom of the screen while you scroll.",
          ],
          where: "Arcade → Season Pass → Claim",
          link: { href: "/arcade/season", label: "Open the Season Pass" },
        },
      ],
    },
  },
  {
    id: "2026-12-12-stats-minigames",
    date: "2026-12-12",
    title: "A Stats area, with lifetime minigame totals",
    intro: "Stats now sits next to Settings and Customization, with User, Minigames and Other sections. Minigames keeps your lifetime totals for 2048, Flutter and Snake.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Stats", text: "A third area beside Settings and Customization. User holds your own numbers, Minigames your game totals and the minigame stats across Amethyst, and Other the rest of Amethyst Stats." },
      { kind: "new", feature: "2048, Flutter and Snake totals", text: "2048: merges, score earned and games played. Flutter: pillars passed, games played and power-ups collected. Snake: fruit collected and runs played. Switch between Yours and Everyone to see your totals or all players' together." },
      { kind: "improved", feature: "Moved to Minigames", text: "Arcade rounds played, Most played game, Slots return, Tournament entries and Wagers played moved from Amethyst Stats, with the same totals and history." },
      { kind: "improved", feature: "Honest start dates", text: "Merges, 2048 games and Flutter power-ups count from this update. The other totals include your finished rounds already on record." },
    ],
    details: {
      new: [
        {
          title: "The Stats area",
          body: "Stats joins Settings and Customization at the top of those pages, and it has its own search results.",
          points: [
            "User: your own numbers across the archive, To Do and the Arcade, exactly as before.",
            "Minigames: your lifetime 2048, Flutter and Snake totals, plus the minigame totals across everyone using Amethyst.",
            "Other: the rest of Amethyst Stats, from the archive and the coin economy to the codebase.",
            "Old Stats and Amethyst Stats links open User and Other.",
          ],
          where: "The Stats tab beside Settings and Customization",
          link: { href: "/stats/minigames", label: "Open Minigame stats" },
        },
        {
          title: "Lifetime minigame totals",
          body: "Only these are tracked. Yours shows your own totals, which nobody else sees; Everyone adds up every player's, without showing who did what.",
          points: [
            "2048: merges (two equal tiles combining), score earned and games played, across every board size and the Daily.",
            "Flutter: pillars passed, games played and power-ups collected (Shield, Slow and Tiny), in Classic and the Daily.",
            "Snake: fruit collected and runs played, in every mode. A rival's fruit never counts.",
            "Wagers and Tournaments count like any other round.",
          ],
          where: "Stats → Minigames",
          link: { href: "/stats/minigames", label: "See your totals" },
        },
      ],
      improved: [
        {
          title: "What counts, and what doesn't",
          body: "A round counts once, when the game reports it and the server accepts it, so reloading, retrying or a second tab never counts it twice.",
          points: [
            "A round you leave, restart or switch away from counts up to that point.",
            "A 2048 game counts from its first move and once, however many times you leave and come back to it.",
            "A round that never reported (for example, the tab was closed) or that the server rejected counts nothing.",
          ],
          where: "Stats → Minigames",
        },
        {
          title: "Where totals come from",
          body: "Each minigame stat says whether it counts from this update or includes your earlier rounds.",
          points: [
            "Counted from this update: 2048 merges, 2048 games played and Flutter power-ups.",
            "Include your earlier finished rounds: 2048 score earned, Flutter pillars and games, Snake fruit and runs.",
          ],
          where: "Stats → Minigames",
        },
        {
          title: "Minigame stats moved from Amethyst Stats",
          body: "Arcade rounds played, Most played game, Slots return, Tournament entries and Wagers played now sit under Across Amethyst in Minigames. Their totals and history are unchanged; every other Amethyst Stat stays in Other.",
          where: "Stats → Minigames and Stats → Other",
          link: { href: "/stats/other", label: "Open Other" },
        },
      ],
    },
  },
  {
    id: "2026-12-12-snake-upgrade",
    date: "2026-12-12",
    title: "Bigger, better Snake",
    intro: "Snake gets three new modes, a Huge board, fairer controls, a redesigned page and a graphics upgrade for every look.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "New modes", text: "Rival (a computer snake races you for fruit), Shrink (your tail keeps shrinking) and Maze (walls split the board into rooms). All three work in Blender." },
      { kind: "improved", feature: "Fairer controls", text: "A turn pressed a split second late still saves you, and resuming from pause counts down 3, 2, 1." },
      { kind: "improved", feature: "Graphics", text: "Every snake look and board now has real shading, scales, soft shadows and more detailed fruit. A crashed snake turns gray from tail to head." },
      { kind: "improved", feature: "Redesigned page", text: "Everything fits on one screen, no scrolling. Setup is a hero card for your mode and best score plus Mode, Fruit and Board tabs, with modes grouped into Rules, Board, Snake and Fruit. The board is much bigger (the score moved beside it on wide screens) on a new emerald background with a mint accent, status chips float over it, Regular and Daily moved into the top bar, and on phones Setup opens as a sheet above a bigger touch pad." },
    ],
    details: {
      new: [
        {
          title: "Rival, Shrink and Maze",
          body: "Three new modes, each also available in Blender.",
          points: [
            "Rival: a red computer snake hunts the same fruit. Fruit it eats is gone. If it crashes, into a wall or into you, it comes back five seconds later. Running into it ends your run.",
            "Shrink: you start longer, your tail loses a cell every three seconds, and each fruit adds two cells. If there is nothing left to lose, you starve.",
            "Maze: walls with doorways split the board into rooms. Mixed with Obstacles, fewer rocks appear.",
            "Rival can't be mixed with Yin Yang.",
          ],
          where: "Arcade → Snake → Setup",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
        {
          title: "Huge board",
          body: "A fourth board size: 32 × 32 cells, for long runs.",
          where: "Arcade → Snake → Setup → Board",
        },
      ],
      improved: [
        {
          title: "Fairer controls",
          body: "Small changes that make Snake play better without changing what it is.",
          points: [
            "If your next move would crash, the game waits a split second for a turn you pressed just too late.",
            "Resuming from pause counts down 3, 2, 1 before the snake moves again.",
            "The start screen shows your best score for the current setup.",
          ],
        },
        {
          title: "Graphics upgrade for every look",
          body: "Every snake skin, art style and board gets more detail.",
          points: [
            "Snakes have rounded shading, fine scales and a soft shadow on the board.",
            "Fruit and other objects have a lighter edge on their shaded side and a sharper highlight.",
            "Boards have subtle cell-to-cell variation, darker corners and a shadow cast by the frame.",
            "A crashed snake turns gray segment by segment, from the tail up to the head.",
          ],
        },
      ],
    },
  },
  {
    id: "2026-12-12-steering-and-questions",
    date: "2026-12-12",
    title: "Steer your way, ask your way",
    intro: "Paper Trails lets you steer with keys only, and Who Am I? asks how you want to ask questions.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Paper Trails", text: "On a computer, choose Mouse or Keys before you play. With Keys, moving the mouse never steers." },
      { kind: "improved", feature: "Who Am I?", text: "A popup asks whether you want question cards or to type your own questions." },
    ],
    details: {
      new: [
        {
          title: "Mouse or keys in Paper Trails",
          body: "On a computer a popup asks how you want to steer each time you open the game: Mouse or Keys (WASD or arrows). With keys, the mouse is ignored completely, so bumping it can’t cost you a run.",
          points: ["Your choice is remembered, and the Steer switch above the arena changes it any time."],
          where: "Arcade → Paper Trails",
          link: { href: "/arcade/paper-trails", label: "Play Paper Trails" },
        },
      ],
      improved: [
        {
          title: "Question choice in Who Am I? Wagers",
          body: "Before your first Wager round, a popup asks how you want to ask questions: Question cards (answers checked automatically) or Type my own (your opponent answers, so only with someone you trust). Typed questions are only used if you both choose them, and you can switch back to cards at any time.",
          where: "Arcade → Wagers → a Who Am I? round",
          link: { href: "/arcade/wagers", label: "Open Wagers" },
        },
        {
          title: "Towers summit sound",
          body: "The sound for reaching the top floor in Towers is a little louder and ends before the giggle at the end.",
        },
      ],
    },
  },
  {
    id: "2026-12-12-who-am-i-wagers",
    date: "2026-12-12",
    title: "Who Am I? in Wagers",
    intro: "Duel a friend at Who Am I? for coins, on a bigger board with one-minute turns. Minigames pay far more, and Flutter has new tricks.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Who Am I? Wagers", text: "Pick Who Am I? for a Wager and choose the character your opponent has to work out. Each turn lasts up to a minute." },
      { kind: "improved", feature: "Bigger board", text: "36 characters instead of 24, so rounds last longer." },
      { kind: "improved", feature: "Coins", text: "Minigames pay about 50 times more coins, and cosmetics in every shop cost 16 times more. Cases keep their prices." },
      { kind: "new", feature: "Flutter", text: "Wind is gone. Storm and Space now have gates that open and close, and a new Tiny power-up shrinks you." },
      { kind: "improved", feature: "Sounds", text: "Quieter Space Blaster shots and Flutter pillar chime, and a real wooden stick swish for the Fruit Slice blade." },
    ],
    details: {
      new: [
        {
          title: "Who Am I? in Wagers",
          body: "Who Am I? can now be one of a Wager’s games. Both players join the round and play live, turn by turn.",
          points: [
            "First you each pick the character the other has to work out, within 45 seconds or it’s random. You can both pick the same one.",
            "On your turn, ask one question or make one guess.",
            "After the answer the turn stays yours, so you can cross people off. Press Continue when you’re done.",
            "Each turn lasts up to a minute and then passes by itself. Your opponent has 30 seconds to answer.",
            "Before the round you both choose: question cards only, or cards plus chat questions you type yourself. Chat is only on if you both agree, and then there’s no Apply answers button: you cross people off yourself.",
            "Running out of time three turns in a row loses the round.",
          ],
          where: "Arcade → Wagers → New Wager → Who Am I?",
          link: { href: "/arcade/wagers", label: "Open Wagers" },
        },
        {
          title: "Flutter: gates and Tiny",
          body: "The Storm and Space stages swap wind for crystal gates, and a third power-up joins the shield and the hourglass.",
          points: [
            "Some pillars are gates: their gap slowly opens and closes. The tips glow brighter as they close, so you can time your way through.",
            "Tiny: a green bubble with a small gem. It shrinks you and your hitbox for a few seconds.",
            "Its ring blinks just before you grow back.",
          ],
          where: "Arcade → Flutter",
          link: { href: "/arcade/flutter", label: "Play Flutter" },
        },
      ],
      improved: [
        {
          title: "Longer Who Am I? rounds",
          body: "The board has 12 new characters, 36 in all, against the computer as well as in Wagers.",
          points: ["Chat questions are now called chat on the table and in the round’s settings."],
          where: "Arcade → Who Am I?",
          link: { href: "/arcade/who-am-i", label: "Play Who Am I?" },
        },
        {
          title: "Coins and prices",
          body: "Playing minigames earns about 50 times more coins, and the most you can earn from them in 24 hours went up from 600 to 30,000.",
          points: [
            "Cosmetics in the shop and in every game’s shop cost 16 times more.",
            "Cases and boosters keep their prices, and everything you already own stays yours.",
          ],
          where: "Arcade",
        },
        {
          title: "Sounds",
          body: "Three sounds that got tiring are easier on the ears.",
          points: [
            "Space Blaster’s shots are much quieter.",
            "Flutter’s pillar chime is the same, just quieter.",
            "Moving the blade in Fruit Slice now plays a real wooden stick swung through the air, and less often.",
          ],
        },
      ],
    },
  },
  {
    id: "2026-12-12-inbox",
    date: "2026-12-12",
    title: "Your Inbox",
    intro: "Gifts now wait in your Inbox until you claim them, and claiming one plays a scene of its own.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Inbox", text: "Coins, Season Pass Premium, cosmetics and boosted openings from the team wait here until you claim them." },
      { kind: "new", feature: "Claim scenes", text: "Coins rain, a crown rises, a gem bursts open: every kind of gift has its own moment." },
      { kind: "improved", feature: "Gifted overrides", text: "Admins can send a rigged run to someone’s Inbox. It only starts working once they claim it." },
    ],
    details: {
      new: [
        {
          title: "Inbox",
          body: "When an admin gives you something, it no longer lands straight away. It waits in your Inbox until you claim it.",
          points: [
            "A red number on your avatar and on Tools shows how many gifts are waiting.",
            "Each gift shows who sent it and their message.",
            "Unclaimed gifts never expire.",
            "Claimed gifts stay listed with a shortcut to use them, like opening the Season Pass or playing the rigged game.",
          ],
          where: "Account menu → Tools → Inbox",
          link: { href: "/inbox", label: "Open your Inbox" },
        },
        {
          title: "Claim scenes",
          body: "Claiming a gift plays a short full-screen moment in the style of the Admin Dashboard.",
          points: [
            "Coins rain down, Premium raises a crown, a cosmetic bursts open in its rarity colour, boosters surge and a rigged run unlocks.",
            "Tap anywhere to skip it. With animations off you just see the gift move to Claimed.",
          ],
          where: "Inbox → Claim",
          link: { href: "/inbox", label: "Open your Inbox" },
        },
      ],
      improved: [
        {
          title: "Giving things from the Admin Dashboard",
          body: "Gifts go through the Inbox now, and admins can see what is still waiting.",
          points: [
            "Giving coins, Premium, a cosmetic or boosted openings sends it to the player’s Inbox. Taking things away still happens at once.",
            "When you give coins, your message is what the player sees with the gift.",
            "The player’s page lists gifts they haven’t claimed yet, and you can take one back.",
            "Overrides are either Secret, working on the next try as before, or sent to their Inbox with an optional message. The gift note after a win is gone.",
            "An override waiting in someone’s Inbox shows as In their Inbox and never expires. Once claimed, it waits up to 7 days for their next try.",
          ],
          where: "Admin Dashboard → Players and Overrides",
          link: { href: "/admin-dashboard", label: "Open the Admin Dashboard" },
        },
      ],
    },
  },
  {
    id: "2026-12-11-flutter-stages",
    date: "2026-12-11",
    title: "Flutter stages, new sounds and end screens",
    intro: "Flutter now travels from day to space and gets harder on the way. Every game has new sounds and a proper end screen.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Flutter", text: "Five stages, a new one every 25 pillars, plus bubbles to pick up and a ghost of your best Daily run." },
      { kind: "improved", feature: "Arcade sounds", text: "New sounds made for each game: real munching in Snake, wet slices in Fruit Slice, horns and drums in Front Wars." },
      { kind: "improved", feature: "End screens", text: "Your score counts up, shows how close you came to your best and lists what you earned." },
      { kind: "new", feature: "Overrides for every gambling game", text: "Admins can set the exact result of a Plinko, Crash, Mines or Towers run too, with a gift note." },
      { kind: "fixed", feature: "Guess The Size", text: "Answers can be submitted again, with the button always in view." },
    ],
    details: {
      new: [
        {
          title: "Overrides for every gambling game",
          body: "In the Admin Dashboard, admins can set the result of their own or another player’s next run.",
          points: [
            "Plinko, Crash, Mines and Towers join Coin Slots and Lootboxes.",
            "Set the result: where the ball lands, when the rocket crashes, or how many tiles and floors are safe.",
            "Lootboxes can promise a rarity or better, from one case or whichever case is opened next.",
            "Each override covers exactly one run. The player still picks their own bet and settings.",
            "Plinko and Towers overrides can wait for one risk or difficulty, such as only a Master climb.",
            "Keep it secret, or send a gift note that appears if they win.",
          ],
          where: "Admin Dashboard → Overrides",
          link: { href: "/admin-dashboard", label: "Open the Admin Dashboard" },
        },
        {
          title: "Flutter stages",
          body: "The sky changes as you fly, and each stage adds a twist. It’s all part of the normal game.",
          points: [
            "Day, Sunset, Night, Storm and Space: moving pillars, narrow stretches and gusts of wind.",
            "Bubbles hold a shield that saves you once, or an hourglass that slows time.",
            "In the Daily, a ghost flies your best run of the day on this device.",
          ],
          where: "Arcade → Flutter",
          link: { href: "/arcade/flutter", label: "Play Flutter" },
        },
      ],
      improved: [
        {
          title: "Arcade and Gambling sounds",
          body: "Every game has its own set of sounds, short and quiet enough to stay in the background.",
          points: [
            "Sounds are ready the moment a game starts.",
            "Flutter plays two quick notes when you pass a pillar.",
            "Snake munches its fruit and goes out with a hiss. Fruit Slice has a new slash, and its cuts are recorded from real fruit, with juice bursting out.",
            "Extending a daily streak lights a real flame, with notes that climb as the day counts up.",
            "Zip, Tango, Queens and Patches use light taps of wood and card.",
            "Guess The ... sounds like a small quiz show, with a drumroll and fanfare for your score.",
            "Paper Trails is all real paper: sheets slide into place, scissors cut rivals’ trails and a win gets a rubber stamp.",
            "Tower Stacker uses light toy blocks, and Gem Chase sounds like an old maze cabinet.",
            "In Space Blaster, rocks crumble and ships explode, and the lasers are easier on the ears.",
            "The Descent sounds like a dive and The Ascent like a climb, while Front Wars has drums, horns and timber.",
            "Gambling games play clay chips, wooden reels and a marimba. In Plinko, each note falls with the ball.",
            "In Towers, the last floors get wilder as you climb, and reaching the top plays a sound all its own.",
          ],
        },
        { title: "End screens", body: "Games share one end screen in their own colors, with your score, your best, a few facts about the run and your coins. It opens calmly, and a new best gets its own moment." },
        {
          title: "An easier Version History",
          body: "Every version of Amethyst is now in one list, newest first, instead of two long ones.",
          points: [
            "Search and filters stay on screen while you scroll.",
            "Jump to any day from the dates beside the list, or swipe through them on your phone.",
            "Each version is one line with its demo ready to launch. Click it for everything else.",
            "Come back from a demo and you’re right where you left off.",
          ],
          link: { href: "/version-history", label: "Open Version History" },
        },
        { title: "A lighter Snake", body: "The green around the board is now a fresh lawn green.", where: "Arcade → Snake" },
        { title: "Tidier top bar", body: "The full list of favorites moved into the account menu. Your first four stay in the top bar on wide screens." },
      ],
      fixed: [
        {
          title: "Submitting in Guess The Size",
          body: "“Lock it in” stays on screen, and Enter submits your answer from anywhere in the game.",
          where: "Arcade → Guess The Size",
        },
      ],
    },
  },
  {
    id: "2026-12-10-usernames",
    date: "2026-12-10",
    title: "Usernames and quicker saving",
    intro: "Everyone now has a username, What’s New moved into the top bar, and saving your profile no longer means scrolling to the end.",
    icon: "sparkles",
    notice: "If your account has no username yet, Amethyst asks you to pick one before you continue.",
    highlights: [
      { kind: "new", feature: "Usernames", text: "Pick one when you sign up. Accounts without one choose it the next time they open Amethyst." },
      { kind: "improved", feature: "Profile", text: "The save button follows you down the page and tells you when something isn’t saved." },
      { kind: "improved", feature: "Top bar", text: "What’s New sits in the top bar with a dot for new updates, in place of the Quick capture pen." },
    ],
    details: {
      new: [
        {
          title: "Usernames",
          body: "Your username is the name other members see on leaderboards and on your profile page. It must be unique, and anonymous arcade names are no longer used for accounts.",
          where: "Settings → Profile",
          link: { href: "/settings/profile", label: "Open your profile" },
        },
      ],
      improved: [
        { title: "Saving your profile", body: "The save button stays in view while you scroll, shows when you have unsaved changes and confirms once they’re saved." },
        { title: "What’s New in the top bar", body: "The megaphone opens the update log on every screen size. Quick capture still opens with Alt+Q or from the command palette." },
      ],
    },
  },
  {
    id: "2026-12-09-towers",
    date: "2026-12-09",
    title: "Towers",
    intro: "A new gambling game: climb a tower floor by floor, dodging traps, and cash out whenever you like.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Towers", text: "Pick a safe tile on each of eight floors for a bigger multiplier. Five difficulties, up to about 63,000× on Master." },
      { kind: "fixed", feature: "Mines", text: "Changing the number of mines after a round now shows straight away." },
    ],
    details: {
      new: [
        {
          title: "Towers",
          body: "Each floor is a row of tiles hiding traps. Pick a safe tile to climb a floor and raise the multiplier, cash out after any floor, or hit a trap and lose the bet. Reaching the top cashes out for you.",
          points: [
            "Easy has 4 tiles and 1 trap a floor; Medium 3 and 1; Hard 2 and 1; Expert 3 and 2; Master 4 and 3.",
            "The top floor pays about 9.7× on Easy, 25× on Medium, 248× on Hard, 6,364× on Expert and 63,569× on Master.",
            "Same bets as Mines, from 10 to 100,000 coins, with exact odds for every floor and Session Profits/Losses.",
            "A climb in progress waits for you if you leave, and the traps are revealed when it ends.",
          ],
          where: "Arcade → Gambling → Towers",
          link: { href: "/arcade/towers", label: "Play Towers" },
        },
      ],
      fixed: [
        {
          title: "Mines count after a round",
          body: "After a round ended, changing the number of mines didn't show on screen, and the next round quietly used the new count. The picker now shows the count your next round will use.",
          where: "Arcade → Mines",
        },
      ],
    },
  },
  {
    id: "2026-12-09-season-2-deep-current",
    date: "2026-12-09",
    title: "Season 2: Deep Current",
    intro: "A new Arcade season with fifty tiers, sixty brand-new ocean cosmetics and quests for every game.",
    icon: "trophy",
    notice: "Season 1 has ended. Tiers you reached and quests you finished stay claimable: the Season Pass shows a Season 1 button while you have rewards left. Season 1 Premium holders get Season 2 Premium free.",
    highlights: [
      { kind: "new", feature: "Season 2: Deep Current", text: "Fifty tiers from the sunlit shallows to the leviathan's lair, running until 22 February." },
      { kind: "new", feature: "60 new cosmetics", text: "Artwork frames, avatar decorations, badges, banners, profile frames, titles and a Ukiyo-e art style for the logic puzzles. Nothing is reused." },
      { kind: "new", feature: "More quests", text: "30 new quests for Zip, Patches, Tango, Queens, Sumbreak, Gem Chase, Space Blaster and Paper Trails, and four daily and four weekly quests instead of three." },
    ],
    details: {
      new: [
        {
          title: "Season 2: Deep Current",
          body: "The second Arcade season has fifty tiers of 1,500 Season XP each. The free track pays 50 Coins on most tiers and a cosmetic every fifth tier; Premium (4,000 Coins) adds a cosmetic on every tier.",
          points: [
            "You now get four daily and four weekly quests instead of three.",
            "Ten season quests run all season, such as 250 runs, 45 days played, 12 different games and 30 solves each of Zip, Queens, Tango and Patches.",
            "You can skip up to 50 tiers at once.",
          ],
          where: "Arcade → Season Pass",
          link: { href: "/arcade/season", label: "Open the Season Pass" },
        },
        {
          title: "Sixty ocean cosmetics",
          body: "Every reward is new and found only in the Season Pass.",
          points: [
            "8 artwork frames: Tidepool Glass, Mariner's Rope, Kelp Drift, Coral Crown, Porthole Brass, Pearl & Nacre and Abyssal Lure (both animated), and the mythic Leviathan.",
            "8 avatar decorations, including Bubble ring, Helm wheel, Jellyfish drift and Kraken's grasp.",
            "8 badges, 10 banners with new bubble, scale and current patterns, 8 profile frames and 14 titles.",
            "Ukiyo-e Woodblock, an art style for Zip, Patches, Tango and Queens: washi paper, Prussian-blue ink lines, a great wave and a vermilion seal.",
          ],
          where: "Arcade → Season Pass",
        },
        {
          title: "Quests for every game",
          body: "Daily and weekly quests now cover all fourteen Arcade games that pay Coins, with score goals tuned to how people actually play.",
          where: "Arcade → Season Pass → Quests",
        },
      ],
      improved: [
        {
          title: "Season rewards in the Index and shops",
          body: "The Index shows the tier and track each season reward unlocks at, game shops label them as season rewards instead of Not available, and Settings can filter decorations, badges and titles by Season Pass.",
        },
      ],
    },
  },
  {
    id: "2026-12-09-tiered-achievements-faster-amethyst",
    date: "2026-12-09",
    title: "Tiered achievements, a faster Amethyst and multi-select notes",
    intro: "Achievements now climb from Bronze to Platinum, pages load noticeably faster, and you can select several notes at once and move them together.",
    icon: "medal",
    highlights: [
      { kind: "new", feature: "Tiered achievements", text: "18 achievement families show as one card that climbs Bronze, Silver, Gold and Platinum, with 28 new tiers to earn." },
      { kind: "new", feature: "Platinum titles", text: "Every family's Platinum tier awards a new profile title: 16 in all." },
      { kind: "new", feature: "Select several notes", text: "Ctrl/⌘-click or Shift-click notes and folders, then move them all at once by menu or by dragging." },
      { kind: "improved", feature: "Faster loading", text: "Pages, actions and the first open of the day respond much faster, and Home's animated scenes run smoother." },
      { kind: "improved", feature: "Add step on top", text: "A task's Add step field now sits above its steps, so new steps are quick to add on long lists." },
    ],
    details: {
      new: [
        {
          title: "Tiered achievements",
          body: "Achievements that measure the same thing at growing goals are now one family on a single card: Bronze, Silver, Gold and Platinum. Every tier is still its own achievement with its own reward, so nothing you already earned changes.",
          points: [
            "The card's medal and border take the metal of your highest tier, with four pips, a bar towards the next tier and the next tier's reward.",
            "28 new tiers fill every family to four, from Grand Gallery and Chronicler to Midas Touch and Living Legend.",
            "Open a card to see all four tiers and jump between them; unlock pop-ups name the family and tier, such as \"Library Size · Gold\".",
            "Tiers you have already reached are awarded the next time you open Amethyst.",
          ],
          where: "Achievements",
          link: { href: "/achievements", label: "Open Achievements" },
        },
        {
          title: "Platinum titles",
          body: "Each family's Platinum tier awards a profile title shown under your name, such as Museum Director, Checklist Titan, Sudoku Sage, Serpent Sovereign, Midas and Living Legend.",
          where: "Achievements → a family's Platinum tier",
        },
        {
          title: "Select several notes and folders",
          body: "In an entry's notes, Ctrl/⌘-click to add a note or folder to the selection, or Shift-click to select a range. On touch, tap items once something is selected.",
          points: [
            "A bar shows how many items are selected, with Move to… and Clear selection.",
            "Drag any selected item to move the whole selection, or use Move N items to… in the row menu.",
            "One Undo puts everything back. Name clashes are checked before anything moves.",
            "Esc clears the selection; Ctrl/⌘+Space selects the focused row. Template notes work the same way.",
          ],
          where: "An entry → Notes",
        },
      ],
      improved: [
        {
          title: "Faster loading",
          body: "Amethyst's server now runs in the same region as its database, so every page, save and refresh spends far less time waiting.",
          points: [
            "Opening Amethyst for the first time in a session no longer bounces through two redirects when it starts on Home.",
            "The code every page shares is about 40% smaller: dialogs such as New collection, Arrange collections and Quick capture load when you open them.",
            "Quick capture still opens instantly; its form loads quietly in the background.",
          ],
        },
        {
          title: "Smoother Home scenes",
          body: "The Rainy window, Starfield and Aurora scenes behind Home draw about twice as fast, especially while scrolling, and look exactly as before.",
          where: "Home → Customize → Scene",
        },
        {
          title: "Add step on top",
          body: "In a task's details the Add step field sits above the steps, so you can keep adding without scrolling past a long list.",
          where: "To Do → a task → Steps",
        },
      ],
      fixed: [
        {
          title: "Fruit Slice Precision achievement",
          body: "Precision (slice 25 fruit without hitting a bomb) only counted Classic runs. Clean Arcade and Daily runs that end on time now count too; Zen has no bombs and doesn't count.",
          where: "Arcade → Fruit Slice",
        },
      ],
    },
  },
  {
    id: "2026-12-08-arcade-tour",
    date: "2026-12-08",
    title: "The Arcade Tour",
    intro: "A second 3D tour walks through every Arcade game, and the main tour grows new chapters with smoother transitions.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Arcade Tour", text: "A scrolling 3D tour of every Arcade game: minigames, logic puzzles, guessing games and Full Games." },
      { kind: "improved", feature: "The Tour", text: "New chapters for power tools, the Time Machine, Home, the Shop and cases, profiles and Version History, with smoother transitions." },
      { kind: "fixed", feature: "Frames and folders", text: "Ornamented frames react to hover on Home's cover fan, and moving a note into a folder no longer opens the folder." },
    ],
    details: {
      new: [
        {
          title: "The Arcade Tour",
          body: "Scroll through every Arcade game in 3D, from 2048, Flutter and Snake to the logic puzzles, the Guess The ... games and the Full Games, ending with streaks and high scores. It's open to everyone, signed in or not.",
          link: { href: "/tour/arcade", label: "Take the Arcade Tour" },
        },
      ],
      improved: [
        {
          title: "A bigger, smoother Tour",
          body: "The main tour now covers the Archive's power tools, the Time Machine, Home, the Shop and cases, profiles, customization and Version History. Scenes move between chapters more smoothly and look richer throughout.",
          link: { href: "/tour", label: "Take the Tour" },
        },
      ],
      fixed: [
        {
          title: "Ornamented frames on the cover fan",
          body: "Frames with ornaments now show their hover effects on Home's cover fan like every other frame.",
        },
        {
          title: "Moving a note into a folder",
          body: "Dropping a note into a closed folder no longer expands that folder.",
        },
      ],
    },
  },
  {
    id: "2026-12-08-plinko-crash-mines",
    date: "2026-12-08",
    title: "Plinko, Crash and Mines in the Arcade",
    intro: "Three new coin games join Coin Slots. As with the slots, the server draws every result securely, and each game shows its exact odds.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Plinko", text: "Drop a gem through 8, 12 or 16 rows of pegs at low, medium or high risk; edge slots pay up to 1,000×." },
      { kind: "new", feature: "Crash", text: "Cash out while the multiplier climbs, before the rocket crashes, or set an auto cash-out before launch." },
      { kind: "new", feature: "Mines", text: "Choose 1 to 24 mines on a 5×5 field, uncover gems to raise the multiplier and cash out whenever you like." },
    ],
    details: {
      new: [
        {
          title: "Plinko",
          body: "Pick a bet, the number of rows and a risk level, then press Drop. The gem bounces left or right at every row with equal chance and lands in a slot that pays its multiplier. Drop as many gems as you like at once.",
          points: [
            "Low risk pays often in small amounts; high risk mostly pays little but its edge slots pay up to 1,000× on 16 rows.",
            "The payouts table shows every slot's multiplier, coins at your bet and its chance. Each board returns about 97% of coins wagered over time.",
          ],
          where: "Arcade → Plinko",
          link: { href: "/arcade/plinko", label: "Play Plinko" },
        },
        {
          title: "Crash",
          body: "Press Launch and the multiplier climbs from 1.00×. Press Cash out (or Space) before the rocket crashes to win your bet times the multiplier; if it crashes first, the bet is lost.",
          points: [
            "Set an auto cash-out before launch and it pays as soon as the multiplier reaches it, even if you leave the page.",
            "A flight reaches any multiplier x with a chance of 0.97 ÷ x; the odds table lists common targets. Top multiplier 1,000×.",
            "The server's clock decides your cash-out, so you are always paid at least what you see.",
            "Bets go up to 100,000 coins: on top of the usual amounts you can stake 25,000, 50,000 or 100,000.",
          ],
          where: "Arcade → Crash",
          link: { href: "/arcade/crash", label: "Play Crash" },
        },
        {
          title: "Mines",
          body: "Pick a bet and how many mines to hide, then press Start and uncover tiles. Every gem raises the multiplier; cash out after any gem, or hit a mine and lose the bet. The field shows where every mine was when the round ends.",
          points: [
            "More mines means bigger steps up and a higher chance to hit one; the payouts table shows both for every number of gems.",
            "A round in progress waits for you if you leave or reload.",
            "Bets go up to 100,000 coins (25,000, 50,000 and 100,000 join the usual amounts); one round pays at most 100,000,000 coins.",
          ],
          where: "Arcade → Mines",
          link: { href: "/arcade/mines", label: "Play Mines" },
        },
      ],
    },
  },
  {
    id: "2026-12-05-note-links-recurring-tasks-quick-capture",
    date: "2026-12-05",
    title: "Link your notes, repeat your tasks, capture from anywhere",
    intro: "Connect notes to each other and to entries with [[links]] and see what links back, let To Do tasks repeat on a schedule, and write down a note or task from any page.",
    icon: "link",
    highlights: [
      { kind: "new", feature: "Note links and backlinks", text: "Type [[ in a note to link another note (in any entry), a quick note or an entry; every note and entry shows what links to it." },
      { kind: "new", feature: "Recurring tasks", text: "Repeat a To Do task daily, on weekdays, weekly, monthly, yearly or on your own schedule." },
      { kind: "new", feature: "Quick capture", text: "Press Alt+Q (or the pen in the top bar) to save a quick note or add tasks without leaving the page." },
    ],
    details: {
      new: [
        {
          title: "Note links and backlinks",
          body: "Type [[ in any entry note or quick note and pick a note, quick note or entry from the suggestions, or type a name and close it with ]]. Away from the line you're writing on, the link shows as a link: click it to open what it points to. Write [[Name|other text]] to show different text.",
          points: [
            "In an entry's notes, a name means a note of the same entry first, then a quick note, then an entry with that title. In quick notes it means a quick note, then an entry.",
            "Link a note of another entry as [[Entry title/Note name]]; the suggestions list every entry's notes that way.",
            "On the line you're editing, Ctrl+click (⌘+click on a Mac) a link or press Ctrl/⌘+Enter with the cursor in it to open it.",
            "A link to a name that doesn't exist yet is dashed. Click it to create that note.",
            "Every note ends with Linked from: the notes that link to it, with the line that does. An entry shows “Linked from N notes” under its title when notes link to it.",
            "Renaming a note, quick note or entry offers to update the links that used the old name, including Entry title/Note name links. Notes changed at the same moment are left alone and counted, so no text is overwritten. Links inside code stay as they are.",
          ],
          where: "Entry notes and Quick Notes",
          link: { href: "/notes", label: "Open Quick Notes" },
        },
        {
          title: "Recurring tasks",
          body: "In a To Do task's details, choose Repeat: daily, weekdays, weekly, monthly or yearly, or Custom for every few days, weeks, months or years, with the weekdays you pick. When you complete a repeating task, the next one appears in the same list, due on its next date, with the same notes, importance, linked entry and steps (unchecked).",
          points: [
            "Repeats follow the due date: monthly tasks keep their day (the last day in shorter months), and changing the due date moves the schedule with it. A task without a due date gets today's when you make it repeat.",
            "A task completed late moves to its next date still to come, not one already past.",
            "Undo (or unchecking the task) removes the next occurrence again, as long as you haven't changed it.",
            "This works wherever tasks are completed: the list, the details, swipes, Home's My Day and bulk actions. Repeating tasks show a repeat icon, and repeats are kept by Recently deleted and by export and import.",
          ],
          where: "To Do → a task → Repeat",
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Quick capture",
          body: "Open quick capture with Alt+Q, the pen button in the top bar, Quick capture in the account menu (on phones too), or the command palette. Write a note (pasted, dropped or picked images included), or switch to Task and add one task per line to any To Do list, optionally in My Day, due today or tomorrow, or important.",
          points: [
            "Home's Quick Notes panel is the same form, so you can add tasks from Home too.",
            "Unsaved text stays on this device if you close the window, and nothing you typed is lost when saving fails.",
            "Change the shortcut in Settings → Shortcuts.",
          ],
          where: "Anywhere: Alt+Q, the top bar or the account menu",
          link: { href: "/settings/shortcuts", label: "Shortcut settings" },
        },
      ],
    },
  },
  {
    id: "2026-12-04-duplicates-default-views-pasted-images",
    date: "2026-12-04",
    title: "Spot duplicates, open collections your way, paste images anywhere you write",
    intro: "See when an entry is already in your archive before you add it again, choose the filters a collection opens with, and paste or drop images into task notes and quick capture too.",
    icon: "image",
    highlights: [
      { kind: "new", feature: "Duplicate detection", text: "While you type a new entry's title, entries with the same or a similar title are listed, and adding a same-titled entry to the same collection asks first." },
      { kind: "new", feature: "Default views", text: "Make a collection open with the progress filter, labels and sort you use most." },
      { kind: "improved", feature: "Images in notes", text: "Paste, drop or pick images in checklist task notes and Home's quick capture, not just in notes." },
    ],
    details: {
      new: [
        {
          title: "Duplicate detection",
          body: "As you type the title of a new entry, Amethyst looks through every collection for entries with the same title or a similar one and lists them with where they are, so you can open the one you already have instead.",
          points: [
            "Titles count as the same regardless of capitals, accents, punctuation or a leading “The”, so “Pokemon Red” matches “Pokémon Red”. Typos, sequels and editions show up as similar titles.",
            "Adding an entry whose title is already in the same collection asks first: open the existing one, change the title, or choose Add anyway.",
            "Imports can still skip entries a collection already has, as before.",
          ],
          where: "A collection → New entry",
          link: { href: "/collections", label: "Go to your collections" },
        },
        {
          title: "Default views for collections",
          body: "Filter and sort a collection the way you like to see it, then choose Saved → Open with these filters. From then on it opens that way, wherever you open it from. Its layout (gallery, list or table) was already remembered for each collection.",
          points: [
            "The Saved menu shows what the collection opens with. While you look at something else, Show the default view brings it back, and Open unfiltered instead removes it. Changes can be undone.",
            "Clear filters (×) still shows everything, without the default view's filters.",
            "Default views use progress, labels and sort; search text is never part of them. They are kept when a collection is restored from Recently deleted and travel with exports and imports.",
          ],
          where: "A collection → Saved",
          link: { href: "/collections", label: "Go to your collections" },
        },
      ],
      improved: [
        {
          title: "Paste images into more notes",
          body: "Images could already be pasted, dropped or picked into entry notes, quick notes and To Do task notes. Notes on an entry's checklist tasks now use the same editor, so pasted images upload and show right there, and Markdown renders as you write.",
          points: [
            "Home's quick capture takes pasted and dropped images too, and has an image button for phones. Uploads show their progress, and the note can be saved once they finish.",
            "A line that is only an image never becomes a quick note's name or its preview in lists.",
          ],
          where: "An entry's checklist → a task's notes, and Home → Quick Notes",
          link: { href: "/", label: "Go to Home" },
        },
      ],
    },
  },
  {
    id: "2026-12-04-import-export-mobile-random",
    date: "2026-12-04",
    title: "Take your archive with you, act faster on your phone, let chance pick",
    intro: "Export everything (or one collection) and import it again, bring entries in from a spreadsheet, use long-press and swipe on touch screens, and get a random pick from whatever your filters show.",
    icon: "upload",
    highlights: [
      { kind: "new", feature: "Import and export", text: "Download your archive, quick notes and To Do as one file, a collection as JSON or a spreadsheet, and import either again." },
      { kind: "new", feature: "Long-press and swipe", text: "Long-press an entry for all its actions in one sheet, and swipe To Do tasks to complete or delete them." },
      { kind: "new", feature: "Random pick", text: "Let Amethyst choose an entry, from your filters or the whole collection, with progress and labels you choose." },
    ],
    details: {
      new: [
        {
          title: "Import and export",
          body: "Export everything at once as a JSON file: every collection with its entries, labels, saved filters and workspaces (folders, notes and checklists), plus your quick notes and To Do lists with their tasks and steps. Export a single collection as JSON, or as a spreadsheet (CSV) listing each entry's labels, status, progress and dates.",
          points: [
            "Import an Amethyst export to add its collections, quick notes and To Do lists, or a single collection's entries into an existing collection. You see what will be imported first and choose what to include.",
            "Import a spreadsheet (CSV) into any collection. It needs a Title column; Labels (separated by ;), Platform, Release date, Cover URL, Added, Pinned and Notes are used when present. Rows that can't be used are listed and skipped.",
            "Imports only ever add: nothing existing is changed or replaced. Optionally skip entries a collection already has (same title), and use Undo import to move everything an import added to Recently deleted.",
            "Uploaded images aren't part of the file: exports link to them, and they keep working when you import into your own account.",
          ],
          where: "Settings → Import and export, or a collection's ⋯ menu",
          link: { href: "/settings/data", label: "Open Import and export" },
        },
        {
          title: "Long-press and swipe on touch screens",
          body: "Long-press any entry in a collection's gallery or list to open a sheet with big, easy-to-tap actions: open it, update progress, pin or unpin it, view the artwork, select it for bulk actions, move it to another collection or delete it, each with Undo.",
          points: [
            "In To Do, swipe a task right to complete it (or reopen a completed one) and left to delete it. The row shows what will happen and a light buzz confirms it on phones that support it.",
            "Every action is still in the buttons and menus too, so nothing needs a gesture.",
          ],
          where: "Collections and To Do on phones and tablets",
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Random pick",
          body: "Choose Random next to Showcase at the top of a collection to get an entry chosen for you. Another goes through every candidate once before repeating, and you can open the pick or update its progress right away.",
          points: [
            "What can be picked, in the dialog: what the library shows (your search and filters) or the whole collection, which progress (not started and in progress by default), only entries with certain labels, never entries with others, only entries with artwork, and whether to skip entries pinned to Home.",
            "These choices are remembered for each collection on this device.",
          ],
          where: "A collection → Random (next to Showcase)",
          link: { href: "/collections", label: "Go to your collections" },
        },
      ],
    },
  },
  {
    id: "2026-12-04-bulk-quick-progress-palette",
    date: "2026-12-04",
    title: "Change many entries at once, tick progress from the library, jump anywhere",
    intro: "Select several entries to label, move, pin or delete them together, tick off what's next without opening an entry, and reach anything in Amethyst from one search box.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Bulk library actions", text: "Select entries in any layout to add or remove labels, move them, pin or unpin them, or delete them, with Undo." },
      { kind: "new", feature: "Quick progress", text: "Tick off an entry's checklist tasks right from its card, list row or table row." },
      { kind: "new", feature: "Command palette", text: "Press Ctrl+K (⌘K on a Mac) to jump straight to any entry, collection, game, shop, Wagers or other page, quick note, list, task or setting, and choose what it shows." },
    ],
    details: {
      new: [
        {
          title: "Bulk library actions",
          body: "Choose Select in a collection's toolbar, then pick entries in the gallery, list or table. Click anywhere on a card to select it, Shift-click to select a range, or select everything the current filters show. A bar at the bottom acts on the selection.",
          points: [
            "Add a label (or create a new one on the spot) or remove one, move to another collection, pin to or unpin from Home, or delete.",
            "Every action has Undo, and only the entries that actually changed are changed back. Undoing a move never pulls back entries that were moved again since.",
            "Deleted entries go to Recently deleted, each restorable on its own for 30 days.",
            "Press Esc or Done to stop selecting.",
          ],
          where: "A collection → toolbar → Select",
          link: { href: "/collections", label: "Go to your collections" },
        },
        {
          title: "Quick progress",
          body: "Open quick progress from the checklist button on a cover (always visible on touch screens) or from Update progress… in an entry's ⋯ menu. It lists the tasks of every checklist that counts toward the card's progress, open ones first.",
          points: [
            "Tick tasks one by one or use Tick next; the card's progress updates right away. Untick from Show done if you tapped the wrong one.",
            "Notes whose tasks count toward progress are listed with their own counts and open in the entry.",
          ],
          where: "A collection → a card or row",
          link: { href: "/collections", label: "Try it in a collection" },
        },
        {
          title: "Command palette",
          body: "One search box for everything: entries (recently opened ones first, continuing where you left off), collections, every place in Amethyst, quick notes, To Do lists and tasks, and settings, plus commands such as New entry. Use the arrow keys and Enter, or tap a result.",
          points: [
            "Places go straight to any page: every Arcade game and its shop, Wagers, Tournaments, Coin Slots, To Do's My Day, Important and Planned, every settings section, The Lab's experiments and more. Type “wagers” and press Enter.",
            "Settings → Command palette chooses what it lists: turn off recently opened entries, commands, entries, collections, places, quick notes, lists, tasks or settings, hide whole areas such as the Arcade, and include completed tasks or not (they're left out by default).",
            "Open it with Ctrl+K (⌘K on a Mac), the search button in the top bar, or Search and commands in the account menu on phones. Change or turn off the shortcut in Settings → Shortcuts; inside a note, Ctrl/⌘+K still inserts a link.",
          ],
          where: "Anywhere: Ctrl+K / ⌘K · Settings → Command palette",
          link: { href: "/settings/command-palette", label: "Command palette settings" },
        },
      ],
    },
  },
  {
    id: "2026-12-04-restore-undo-saved-filters",
    date: "2026-12-04",
    title: "Restore what you deleted, undo what you changed, save your library filters",
    intro: "Deleting no longer has to be final, quick changes can be taken back in one tap, and the library views you use most are one tap away.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Recently deleted", text: "Deleted collections, entries, files and folders, checklist tasks, labels, quick notes and To Do tasks and lists stay restorable for 30 days." },
      { kind: "new", feature: "Undo", text: "Moves, completions and deletions show an Undo button, and Ctrl+Z (⌘Z on a Mac) reverses the latest one when you're not typing." },
      { kind: "new", feature: "Saved library filters", text: "Save a collection's search, progress, labels and sort under a name and switch between views from the library toolbar." },
    ],
    details: {
      new: [
        {
          title: "Recently deleted",
          body: "When you delete something it moves to Recently deleted instead of disappearing, together with everything that went with it, and you can put it back exactly as it was for 30 days.",
          points: [
            "Covers collections (with their entries, labels, saved filters and cover art), entries (with their whole workspace, labels, Home pin and links from To Do tasks), files and folders, checklist tasks with their steps, labels with their entries, quick notes, and To Do tasks and lists with their steps and notes.",
            "If something with the same name exists by now, the restored item gets a numbered name instead of replacing it. A file whose folder is gone returns to the top of its workspace.",
            "If an entry's collection or a task's list was deleted too, you choose where it goes, or restore the collection or list first.",
            "Filter by area, search by name, delete single items forever or empty Recently deleted. Items are removed for good after 30 days.",
          ],
          where: "Account menu → Tools → Recently Deleted",
          link: { href: "/recently-deleted", label: "Open Recently deleted" },
        },
        {
          title: "Undo",
          body: "After a supported change, a notice offers Undo for a few seconds. Ctrl+Z (⌘Z on a Mac) reverses the most recent one for ten minutes, newest first, whenever focus isn't in a text field or dialog (text fields keep their own undo).",
          points: [
            "Moving an entry to another collection, or a file or folder to another folder (including by dragging).",
            "Completing or reopening checklist tasks, including Complete all and Mark all as not completed; only the tasks that changed are changed back.",
            "In To Do: completing, starring, My Day, due dates and moving tasks between lists, for one task or a whole selection.",
            "Every deletion above: Undo restores it from Recently deleted.",
            "Undo never overwrites a newer change. If something was moved again elsewhere in the meantime, it stays where it is and you're told why.",
          ],
          where: "Anywhere you move, complete or delete",
          link: { href: "/tasks", label: "Try it in To Do" },
        },
        {
          title: "Saved library filters",
          body: "Filter a collection by search, progress and labels, sort it the way you like, then open Saved in the library toolbar and choose Save current filters. Switch between your saved filters from the same menu; it shows which one is active and never takes room from your entries.",
          points: [
            "Manage saved filters to rename them, update one to what the library shows now, or delete one (with Undo).",
            "Up to 24 per collection. They're kept with the collection, also when it's deleted and restored.",
            "Labels that were deleted since are simply skipped.",
          ],
          where: "A collection → toolbar → Saved",
          link: { href: "/collections", label: "Go to your collections" },
        },
      ],
      improved: [
        {
          title: "Clearer delete confirmations",
          body: "Confirmations now say where deleted things go and for how long they can be restored, and only Delete forever and Empty Recently deleted warn that they can't be undone.",
        },
      ],
    },
  },
  {
    id: "2026-12-03-focused-version-demos",
    date: "2026-12-03",
    title: "171 versions you can play, right in your browser",
    intro: "Version History now covers all 177 commits, and 171 of them open as demos that run entirely in your browser. Versions that changed one game or feature open just that part; versions that changed the whole app open the whole app, with its own database and a sample account you can change freely.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Whole-app demos with sample data", text: "Home, collections, entries, To Do, settings, shops and admin tools from any version run with that version's own database, signed in as a demo visitor with sample collections, entries and tasks." },
      { kind: "new", feature: "Focused game and feature demos", text: "Versions that changed a minigame, The Lab, The Tour, the Vault or Coin Slots open straight into that part." },
      { kind: "new", feature: "Always available", text: "Every demo runs in your browser, so none of them depend on a demo server being online." },
      { kind: "improved", feature: "Clearer history", text: "Each version shows its demo scope, long commit titles stay readable, and the six versions that can't run say why, grouped by reason." },
    ],
    details: {
      new: [
        {
          title: "Whole-app demos with sample data",
          body: "When a version changed the app as a whole, its demo is the whole app: that version's own pages and server code, and its own database built from that version's migrations, all running in your browser. You're signed in as a demo visitor with sample collections, entries, notes, checklists, tasks and Coins.",
          points: [
            "Create, edit, tick, reorder and delete as you like. Changes stay in your browser until you press Reset Demo, and each version keeps its own copy.",
            "Versions that changed the admin tools sign you in as an admin of the demo's own sample database, so those tools can be tried without reaching any real account.",
            "Email, uploads to storage, other accounts and outside services aren't part of a demo; artwork shows a sample cover.",
          ],
          where: "Version History → Playable historical milestones",
          link: { href: "/version-history", label: "Open Version History" },
        },
        {
          title: "Focused game and feature demos",
          body: "A version that changed one minigame opens straight into that game, a version that changed several games offers just those games, and feature updates open only the feature, all from that version's own code.",
          points: [
            "Arcade: every Snake, 2048, Flutter, Fruit Slice, Tower Stacker, puzzle, Front Wars, Sumbreak, Descent, Ascent and Paper Trails version, plus the cosmetics updates.",
            "Features: The Lab, The Tour, every Vault redesign, both Coin Slots machines, Version History and What’s new as they were.",
          ],
          link: { href: "/demos/af84c1c", label: "Play the original Arcade games" },
        },
      ],
      improved: [
        {
          title: "Scopes, reasons and readable titles",
          body: "Each version shows whether its demo covers a single game, several Arcade games, one feature or the whole app, what it changed and anything the demo leaves out. The six versions that can't run are grouped by reason next to the Unavailable filter: five early prototypes depended on retired external services, and one commit never worked. Very long commit messages now show a short title with the rest in the description.",
          link: { href: "/version-history", label: "Browse the full history" },
        },
      ],
    },
  },
  {
    id: "2026-12-03-personalization-expansion",
    date: "2026-12-03",
    title: "Make Amethyst yours: profiles, favorites, widgets, scenes and more",
    intro: "Seven new ways to personalize Amethyst: save whole looks as profiles, give each collection its own identity, pin favorite destinations, add widgets and an ambient scene to Home, pick a sound pack and choose how library cards are arranged.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Appearance profiles", text: "Save your theme, effects, card style, Home presentation and sounds under a name, and switch looks in one click." },
      { kind: "new", feature: "Collection identities", text: "Give a collection its own backdrop and trim on top of its accent, icon and banner." },
      { kind: "new", feature: "Favorites and a phone dock", text: "Pin up to eight pages and collections to the top bar, or to a dock that follows you on your phone." },
      { kind: "new", feature: "Home widgets and ambient scenes", text: "A random pick, upcoming releases and a personal quote, plus a rainy window, starfield or aurora behind Home." },
      { kind: "new", feature: "Sound packs and card styles", text: "Five interface sound sets, and Cinema, Shelf and Snapshot cards alongside Classic." },
    ],
    details: {
      new: [
        {
          title: "Appearance profiles",
          body: "Save how Amethyst looks right now as a named profile and apply it again whenever you like. A profile holds your theme and heading colours, motion and effects, button shape, collection tabs, library density, card style and card details, cover details, artwork frame, Home presentation and ambient scene, and sound pack.",
          points: [
            "Apply, rename, update to your current look or delete each profile; up to 24 per account.",
            "Applying only changes appearance. Collections, entries, Home sections, greeting, widgets, favorites, shortcuts and other preferences are never touched.",
            "If a profile uses a case theme or frame that's no longer in your inventory, it's marked as partly available and your current choice is kept for that setting.",
          ],
          where: "Customization → Appearance profiles",
          link: { href: "/customization/looks", label: "Open Appearance profiles" },
        },
        {
          title: "Collection identities",
          body: "Edit a collection to choose a backdrop (Glow, Blueprint, Linen, Constellation or Horizon) and a trim (Gilded, Ribbon or Stitched). Both are drawn in the collection's accent, or your theme's when it has none, faintly behind the content so text stays readable in every theme. The backdrop also tints the collection's card on Home.",
          where: "A collection → ⋯ → Edit collection → Look",
          link: { href: "/collections", label: "Go to your collections" },
        },
        {
          title: "Favorites and the phone dock",
          body: "Pin up to eight destinations, any page or collection, and drag them into your order. They sit behind the star in the top bar, with the first four as quick buttons on wide screens.",
          points: [
            "On phones you can switch the bottom bar to a Favorites dock: Home, your first three favorites and More, on every page except full-screen games.",
            "More always reaches the main areas, every collection and Settings, so nothing essential is ever hidden.",
            "The original collection tabs remain the default.",
          ],
          where: "Customization → Navigation",
          link: { href: "/customization/navigation", label: "Choose your favorites" },
        },
        {
          title: "Home widgets",
          body: "A new At a glance section on Home with three widgets you can reorder or hide in Customize Home. Widgets with nothing to show stay out of the way.",
          points: [
            "Random pick: a different entry each visit, with a Shuffle button.",
            "Upcoming releases: entries whose release date is still ahead, soonest first. Set a release date in an entry's Edit details.",
            "Personal quote: a line of your own, with an optional attribution.",
          ],
          where: "Home → Customize Home → Widgets",
          link: { href: "/", label: "Go Home" },
        },
        {
          title: "Ambient scenes",
          body: "Choose a quiet backdrop for Home: a rainy window, a drifting starfield or a swaying aurora in your theme's colours. A scrim keeps everything readable, Subtle motion slows the scene down, and with animations off or reduced motion it becomes a still picture.",
          where: "Home → Customize Home → Presentation",
          link: { href: "/", label: "Try a scene" },
        },
        {
          title: "Sound packs",
          body: "Give interface sounds a new voice: Classic, Crystal, Typewriter, 8-bit or Marimba. Packs cover ticking off to-dos, adding items, shop purchases, equipping, case openings and rewards. They follow Sound effects and SFX Volume, choosing a pack is silent, and each Preview click plays one sound. Arcade games keep their own sounds.",
          where: "Settings → General → Sound pack",
          link: { href: "/settings#sound-pack-label-setting", label: "Pick a sound pack" },
        },
        {
          title: "Library card styles",
          body: "Choose how cards in a collection's cover gallery are arranged: Classic, Cinema (details printed inside the artwork with a progress rail), Shelf (wide rows with a small cover, labels and a progress bar) or Snapshot (instant photos with a handwritten caption). Library density, cover details and card information keep working with every style, and the list and table layouts are unchanged.",
          where: "Customization → Appearance → Library card style",
          link: { href: "/customization/appearance#card-style-label-setting", label: "Choose a card style" },
        },
      ],
    },
  },
  {
    id: "2026-12-03-fifty-achievements",
    date: "2026-12-03",
    title: "50 new achievements and 50× coin rewards",
    intro: "The Trophy Room gains 50 new medals for the things you already do: growing your archive, finishing checklists and to-dos, playing the Arcade day after day, and collecting coins, cases and cosmetics. Every achievement now also pays 50 times as many coins.",
    icon: "medal",
    highlights: [
      { kind: "new", feature: "Archive milestones", text: "21 medals for entries, collections, categories, pins, notes, completed entries, checklist ticks, quick notes and to-dos." },
      { kind: "new", feature: "Arcade milestones", text: "21 medals for runs, records, daily Sudokus, play days, streaks, long Flutter, Snake and Tower Stacker runs, Front Wars, Tournaments, Wagers and quests." },
      { kind: "new", feature: "Collector milestones", text: "8 medals for coins earned, cases opened, cosmetics owned, secret codes and the medals themselves." },
      { kind: "improved", feature: "50× achievement coins", text: "Every achievement's coin reward is 50 times bigger, from 1,250 up to 12,500 coins per medal." },
      { kind: "improved", feature: "Credit for past progress", text: "Most new medals count what's already in your account, so you may unlock several the next time you open the app." },
    ],
    details: {
      new: [
        {
          title: "Archive milestones",
          body: "Medals for building and finishing your archive. Each one gives coins once, like every achievement.",
          points: [
            "Entries: Shelf Starter (10), Growing Library (50), Century Shelf (100) and Grand Library (250), plus On a Roll for 20 entries within 30 days.",
            "Organising: Curator (3 collections), Many Wings (10 collections), Label Maker (5 categories) and Close to Heart (3 entries pinned to Home).",
            "Writing: Note Taker (10 workspace notes), Prolific Scribe (50) and Jotter (10 quick notes).",
            "Finishing: Finish Line, Completionist and Hall of Completion for 1, 10 and 25 fully ticked entries, and Checkmark Marathon and A Thousand Ticks for 500 and 1,000 ticked checklist tasks.",
            "To-dos: Done and Dusted (10), Task Master (100), Unstoppable (500) and Productive Week for 25 within 7 days.",
          ],
          where: "Achievements → Archive",
          link: { href: "/achievements", label: "Open the Trophy Room" },
        },
        {
          title: "Arcade milestones",
          body: "Medals for regular play and big runs across the Arcade.",
          points: [
            "Runs: Regular (10), Arcade Veteran (100) and Arcade Legend (1,000 finished runs).",
            "Variety: Well Rounded and Jack of All Games for records in 5 and 10 different games.",
            "Daily habits: Daily Puzzler, Sudoku Week and Sudoku Month (1, 7 and 30 daily Sudokus), A Week at the Arcade and Regular Customer (7 and 30 play days), Hot Streak and Unbroken (7- and 30-day streaks in one game).",
            "Big runs: Sky High (100 Flutter obstacles), Serpent Supreme (Snake length 100) and Cloud Scraper (40 Tower Stacker blocks). These count from your next run.",
            "Competition: First Victory and Warlord (1 and 10 Front Wars wins), Tournament Debut, Podium Finish, Lucky Wager and Quest Taker (10 quests claimed).",
          ],
          where: "Achievements → Arcade",
          link: { href: "/achievements", label: "Open the Trophy Room" },
        },
        {
          title: "Collector milestones",
          body: "Coin Collector and Treasure Hoard (1,000 and 10,000 coins earned outside of achievements), Case Cracker and Case Connoisseur (1 and 25 cases opened), Wardrobe (10 cosmetics owned), Code Hunter (3 different secret codes), and Medal Cabinet and Hall of Fame for earning 10 and 25 achievements.",
          where: "Achievements → Discovery",
          link: { href: "/achievements", label: "Open the Trophy Room" },
        },
      ],
      improved: [
        {
          title: "50× achievement coins",
          body: "Every achievement that gives coins now gives 50 times as much, including the original medals: First Chapter pays 1,500 coins, Double Trouble 5,000 and Collection Complete 7,500. The new coins apply to achievements earned from now on; rewards you've already received stay as they were. Achievements that give a cosmetic, badge or title still give it.",
          link: { href: "/achievements", label: "Open the Trophy Room" },
        },
        {
          title: "Credit for what you've already done",
          body: "All new medals except the three big-run ones count your existing entries, to-dos, runs, coins and collections, so long-time players unlock several right away. Progress updates after archive changes, finished runs and completed to-dos, and whenever you open the app. Front Wars now also has its own filter in the Trophy Room.",
        },
      ],
    },
  },
  {
    id: "2026-12-03-lab-experiments",
    date: "2026-12-03",
    title: "Five new Lab experiments",
    intro: "The Lab gains five new deliberately silly interface experiments: a paranoid keypad, a bureaucratic calculator, an overeager autocomplete, a needy progress bar and a sign-up form full of opinionated checkboxes.",
    icon: "flask",
    highlights: [
      { kind: "new", feature: "Shuffling PIN and Overqualified Calculator", text: "A keypad that rearranges after every digit, and a calculator that sends 2 + 2 through five rounds of approval." },
      { kind: "new", feature: "Autocomplete Chaos", text: "Send three messages while Sparky keeps improving your words. Every undo teaches it a word to leave alone." },
      { kind: "new", feature: "Progress Bar Negotiator and Checkbox Cascade", text: "Talk a nervous download through to 100%, and tick a form where every box flips its neighbours." },
      { kind: "improved", feature: "Easy mode for all five", text: "Each one has a plain, keyboard-friendly version one switch away." },
    ],
    details: {
      new: [
        {
          title: "Shuffling PIN",
          body: "Enter the code from the sticky note into a keypad that reshuffles after every digit and gets more paranoid as you go: spelled-out numbers, little sums, Roman numerals and tally marks. Screen readers always hear the plain digit, and you can type digits on your keyboard while a key is focused.",
          where: "The Lab → Shuffling PIN",
          link: { href: "/lab/shuffling-pin", label: "Try Shuffling PIN" },
        },
        {
          title: "Overqualified Calculator",
          body: "Type one simple calculation and press equals. Your request then needs a statement of purpose, certified operands, a departmental stamp, a unanimous committee vote and your initials before the result is released on a certificate.",
          where: "The Lab → Overqualified Calculator",
          link: { href: "/lab/overqualified-calculator", label: "Try the Overqualified Calculator" },
        },
        {
          title: "Autocomplete Chaos",
          body: "Type three short messages exactly as meant while Sparky, an enthusiastic autocomplete, rewrites words as you go. Press Backspace or Undo straight after a change to restore your word, and Sparky learns to leave it alone.",
          where: "The Lab → Autocomplete Chaos",
          link: { href: "/lab/autocomplete-chaos", label: "Try Autocomplete Chaos" },
        },
        {
          title: "Progress Bar Negotiator",
          body: "Percy the progress bar stalls at six checkpoints until it gets the right encouragement: kind words, a cheering crowd, a sincere compliment, some privacy and finally a hug you press and hold.",
          where: "The Lab → Progress Bar Negotiator",
          link: { href: "/lab/progress-negotiator", label: "Try the Progress Bar Negotiator" },
        },
        {
          title: "Checkbox Cascade",
          body: "Tick all nine boxes on a fictional club sign-up form, where ticking one flips others. Every arrangement can be solved, the Fine print switch shows what each box affects, and Hint suggests a next click.",
          where: "The Lab → Checkbox Cascade",
          link: { href: "/lab/checkbox-cascade", label: "Try Checkbox Cascade" },
        },
      ],
      improved: [
        {
          title: "Plain versions in easy mode",
          body: "The Easy mode switch turns each new experiment into a straightforward version: a fixed keypad, an ordinary calculator, typing without autocorrect, a download without conditions and checkboxes that only change themselves. Like everything in the Lab, they are pretend demos and never change your account, settings or coins.",
          link: { href: "/lab", label: "Open the Lab" },
        },
      ],
    },
  },
  {
    id: "2026-12-03-atelier-case",
    date: "2026-12-03",
    title: "The Atelier Case",
    intro: "A new case that holds nothing but artwork frames: ten sculpted gallery frames in walnut, pewter, bronze, silver, giltwood, ebony, copper, ivory and blued steel.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Atelier Case", text: "Every pull is an artwork frame. It costs the same as the other cases and uses the Release Case odds." },
      { kind: "new", feature: "Ten gallery frames", text: "From a walnut frame with brass campaign corners to the Grand salon, a deep two-tone gilt frame with shell cartouches." },
      { kind: "improved", feature: "Ornaments around, never over, the art", text: "Corners and crests sit on the frame or reach outward, so the whole artwork stays visible at every size." },
    ],
    details: {
      new: [
        {
          title: "Atelier Case",
          body: "A frames-only case. Its ten frames can only be won here, each in one rarity from Common to Prismatic. Buying, opening, odds, Luck Boosters and duplicate refunds work exactly like the other cases, and every frame you win appears in Settings → Artwork frames and in each entry's frame picker.",
          points: [
            "Common: Walnut bead (oiled walnut, a bead-and-reel edge and screwed brass corners) and Pewter flute (brushed pewter, a fluted frieze and rosette corner blocks).",
            "Uncommon: Bronze laurel (a laurel garland and crossed sprigs at the corners) and Silver guilloché (midnight enamel, an interlaced silver ribbon and pearl cartouches).",
            "Epic: Acanthus giltwood (egg-and-dart and carved acanthus leaves) and Ebony inlay (brass stringing, mother-of-pearl lozenges and compass-star corners).",
            "Legendary: Verdigris ribbon (aged green copper, ribbon-and-stick, rosettes and a tied bow on top).",
            "Mythic: Ivory rocaille (ivory lacquer, white-gold beading and scallop-shell corners and cartouches).",
            "Secret: Damascened steel (heat-blued steel inlaid with a gold arabesque and eight-point stars).",
            "Prismatic: Grand salon (a two-tone gilt salon frame with a leaf-and-tongue cove, shell-and-acanthus corners and oval cartouches).",
            "Every frame is sculpted in the 3D showcase from the same drawing as its flat version.",
          ],
          where: "Shop → Cases → Atelier Case",
          link: { href: "/shop/cases?case=atelier", label: "Open the Atelier Case" },
        },
      ],
      improved: [
        {
          title: "Find frames by case",
          body: "Search for a case by name to see the artwork frames that come from it. It works in the Inventory, the Index, Settings → Artwork frames and the frame picker.",
        },
      ],
    },
  },
  {
    id: "2026-11-27-guess-the-shop",
    date: "2026-11-27",
    title: "The Guess The ... shop",
    intro: "Guess The ... gets its own cosmetic shop: 45 scene themes, guess effects, reveal effects, result celebrations and art styles that work in every mode. The Leaderboards page also lists every game again.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Guess The ... shop", text: "Buy a cosmetic once and it applies in Guess the Chart, Flag, Size and Price." },
      { kind: "new", feature: "Scenes and art styles", text: "Ten scene themes and five art styles that redraw every mode, from a detective's desk to Synthwave chrome." },
      { kind: "new", feature: "Guess, reveal and result effects", text: "Thirty one-shot effects for locking in a guess, revealing the answer and finishing a round." },
      { kind: "fixed", feature: "Every leaderboard listed", text: "All games now show on the Leaderboards page instead of only the first few." },
    ],
    details: {
      new: [
        {
          title: "Guess The ... shop",
          body: "One shop for every Guess The ... mode. Whatever you buy and equip shows in Chart, Flag, Size and Price, and on the mode picker. Cosmetics are visual only: flags, charts, object sizes, prices, answers and scores stay accurate and readable, and scoring never changes.",
          points: [
            "Scene themes (10): the set behind every mode, such as Detective's Desk, Live TV Studio, Mission Control, Antique Map Room, Celestial Observatory and Snow Globe.",
            "Guess effects (10): play the moment you lock in a guess, such as Rubber Stamp, Dart Throw, Vault Dial, Game-Show Buzzer and Hologram Scan.",
            "Reveal effects (10): how the real answer appears, such as Ink Bloom, Split-Flap Board, Stage Curtain, Scratch Card and Sealed Envelope.",
            "Result celebrations (10): play behind your score after each Chart and at the end of every Flag, Size and Price round, such as Miniature Fireworks, Paper Cranes, Champagne Pop and Rocket Launch.",
            "Art styles (5): Drafting Blueprint, Pop Comic, Explorer's Field Journal, Swiss Poster and Synthwave Chrome redraw the cards, buttons, lettering and score ring, and combine with everything else.",
            "Effects follow your animation setting: they're hidden with animations off or reduced motion, and lighter on the subtle setting.",
          ],
          where: "Arcade → Guess The ... → Shop",
          link: { href: "/arcade/guess-the/shop", label: "Open the Guess The ... shop" },
        },
      ],
      fixed: [
        {
          title: "Every leaderboard listed",
          body: "The game picker on the Leaderboards page cut off after the first few games, so the rest could only be reached through Ranks in each game. It now wraps onto more lines and shows every game.",
          where: "Arcade → Leaderboards",
          link: { href: "/arcade/leaderboards", label: "Open the leaderboards" },
        },
      ],
    },
  },
  {
    id: "2026-11-25-leaderboards-tables-and-more",
    date: "2026-11-25",
    title: "Leaderboards, tables and a better Front Wars",
    intro: "The Descent, The Ascent and Front Wars get leaderboards, Front Wars loses its tiny islands and lets you play on after winning, Notes get tables, and streaks, tasks and codes get easier to manage.",
    icon: "trophy",
    highlights: [
      { kind: "new", feature: "Leaderboards for The Descent, The Ascent and Front Wars", text: "The Descent and The Ascent rank your best score; Front Wars ranks your wins. Open Ranks in any of the three games." },
      { kind: "improved", feature: "Front Wars", text: "Tiny islands are gone, Bots no longer start squeezed into cramped spots, and after a victory you can keep playing to take every last tile." },
      { kind: "new", feature: "Tables in Notes", text: "Insert a table from the toolbar, move between cells with Tab and Enter, and add or remove rows and columns." },
      { kind: "new", feature: "Move a step to another task", text: "A step can move to any other task in the same list from its menu." },
      { kind: "new", feature: "Restore all streaks", text: "Restore every lost streak you can restore today with one confirmation." },
    ],
    details: {
      new: [
        {
          title: "Leaderboards for The Descent, The Ascent and Front Wars",
          body: "These three keep a personal record rather than coin runs, so their boards are simple: one all-time board each, with your own placement shown even outside the top list.",
          points: [
            "The Descent and The Ascent rank your best score.",
            "Front Wars ranks wins: each match you win at the winning land share counts once. Playing on afterwards and conquering the whole map doesn't count a second win.",
            "Ties go to whoever got there first. Names are the same anonymous arcade names as everywhere else on the leaderboards.",
          ],
          where: "Arcade → Leaderboards, or Ranks inside each game",
          link: { href: "/arcade/leaderboards?game=front-wars", label: "Open the leaderboards" },
        },
        {
          title: "Tables in Notes",
          body: "Tables are plain Markdown tables, so they stay readable anywhere. While your cursor is elsewhere a table shows as a real table; click a cell to edit it as aligned text.",
          points: [
            "Pick a size from the Table button in the toolbar to insert one.",
            "Tab and Shift+Tab move between cells, Enter moves down a row, and Tab in the last cell adds a row.",
            "The Table menu adds rows above or below, adds columns left or right, and deletes a row, a column or the whole table.",
            "Cells understand bold, italic, code, strikethrough and links.",
          ],
          where: "Notes → toolbar → Table",
        },
        {
          title: "Move a step to another task",
          body: "Steps can now move between tasks of the same list. The step goes to the end of the other task's steps. Moving between lists isn't possible.",
          where: "To Do → a task → a step's menu → Move to task",
        },
        {
          title: "Restore all streaks",
          body: "When two or more streaks can be restored right now, a Restore all button appears above them. It shows every streak and the total price before you confirm, restores the longest streaks first and stops if you run out of Coins. Streaks that still need a round played today are left out and counted.",
          where: "Arcade",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
      improved: [
        {
          title: "Front Wars",
          body: "Matches are less fiddly and no longer end with a few Bots hiding in odd corners.",
          points: [
            "Islands too small to fight over are removed from the world map. Every Nation keeps its home land.",
            "Bots start in open land instead of cramped spots, and a Bot that has been squeezed down to a tiny pocket is annexed by the player surrounding it.",
            "After a victory the popup now has Keep playing next to Rematch. Your win and score are saved; play on to hold the whole map. Taking every tile ends the match with a bonus to your score, and losing your last land afterwards doesn't undo the win.",
          ],
          where: "Arcade → Front Wars",
        },
        {
          title: "Redeeming a code again",
          body: "When you redeem a code you've redeemed before (for example after it was updated), the reveal now lists only the cosmetics that are new to you. Coins, cases and boosters are shown and granted exactly as before.",
          where: "Vault",
        },
      ],
    },
  },
  {
    id: "2026-11-21-guess-the-new-modes",
    date: "2026-11-21",
    title: "Three new Guess The ... modes",
    intro: "Guess The ... grows from one mode to four: name flags, size famous things against each other and guess real, sourced prices. Each mode keeps its own best round.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Guess the Flag", text: "Ten flags a round. Type the country; close spellings and common names like USA, UK or Czech Republic count, and the answer is shown after every flag." },
      { kind: "new", feature: "Guess the Real Size", text: "Two things side by side, from the Moon and Earth to a bank card and a quarter. Resize one to match its real size next to the other, then see the true comparison." },
      { kind: "new", feature: "Guess the Price", text: "Launch prices, postage and record auction results, each with its model, market and date. Every answer links to its source." },
      { kind: "improved", feature: "Records per mode", text: "Every mode has its own best score out of 100 on the Guess The ... page and the Arcade cabinet. Guess the Chart and its records are unchanged." },
    ],
    details: {
      new: [
        {
          title: "Guess the Flag, Guess the Real Size and Guess the Price",
          body: "Each mode plays in rounds and is scored out of 100: ten flags worth ten points each, or five comparisons or prices whose scores are averaged. Answers stay on the server until you’ve guessed, and the whole round is checked again on the server before your record is saved.",
          points: [
            "Flags: accents, capitals and punctuation don’t matter, small typos are forgiven, and recognised names count (Holland, Türkiye, Great Britain). Naming a different country, like Niger for Nigeria, doesn’t. Flags that look almost identical to another country’s are left out.",
            "Sizes and prices are scored by how many times too big or too small your guess is: 10% off scores 83, 25% off scores 64, and double or half scores 25.",
            "Every measurement comes from the body that sets or publishes it, such as NASA, ISO, the U.S. Mint or the building’s operator, and every price from the maker, the auction house or a report of the sale. Sources are linked after each answer.",
            "Play with a mouse, touch or keyboard: type and press Enter, or resize with a drag, the slider, − and + or the arrow keys.",
          ],
          where: "Arcade → Guess The ...",
          link: { href: "/arcade/guess-the", label: "Open Guess The ..." },
        },
      ],
    },
  },
  {
    id: "2026-11-21-minigame-shops-expansion",
    date: "2026-11-21",
    title: "Bigger game shops",
    intro: "Every Arcade game shop grows: 250 new cosmetics, ten in every category and five art styles for every game. Flutter, Sudoku and Tower Stacker get art styles for the first time.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Three more of everything", text: "Every category in every game shop gains three new items made for that game, from an Aurora snake and a Lava Lamp 2048 board to a Moon Jelly flyer, a Pirate Galleon in Front Wars and a Snowed-in Cabin for Who Am I?." },
      { kind: "new", feature: "Art styles for Flutter, Sudoku and Tower Stacker", text: "Flutter can fly in 8-Bit, Silent Film, Blueprint, Storybook Watercolor or Pop Art; Sudoku boards can be 8-Bit, Sketchbook, Carved Stone, LED Lightboard or Swiss Poster; Tower Stacker towers can be Voxel, Toon Ink, Papercraft, Low Poly or Hologram." },
      { kind: "new", feature: "A fifth art style everywhere else", text: "Roman Mosaic, Origami, Linocut, Neon Sign, Chalkboard, VHS Tape, Treasure Map, Cross-Stitch Sampler, Ukiyo-e, Watercolour, Art Deco, Art Nouveau and a style made for each puzzle: Metro Map, Embroidery Hoop, Azulejo Tiles and Heraldry." },
      { kind: "new", feature: "New solve celebrations", text: "Puzzle finishes now include lanterns, streamers, comets, autumn leaves, butterflies, glitter, balloons, coins, kites, tiny crowns, banners and doves." },
    ],
    details: {
      new: [
        {
          title: "250 new game cosmetics",
          body: "Each game shop now has ten items in every category and five art styles. Every new item is built for its own game, works with everything else you've equipped and is purely visual: rules, hitboxes, scoring, records and Wagers are unchanged.",
          points: [
            "Art styles redraw the whole game and combine with every other cosmetic. In Flutter the score stays crisp on top of the style, and in every puzzle numbers, clues and answer colours stay readable.",
            "Colours that carry meaning never change: Sumbreak numbers keep one colour per doubling, Who Am I? answers keep their yes and no colours, Gem Chase's frightened shades stay blue and Space Blaster's upgrade tiers stay distinct.",
            "Animations follow your effects setting and reduced motion, so with effects off every new item shows a still version.",
            "Prices follow each shop's usual ladder, and rarity follows price as before.",
          ],
          where: "Arcade → any game → Shop, or Shop → Cosmetics",
          link: { href: "/shop/cosmetics", label: "Browse every game shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-21-who-am-i-shop",
    date: "2026-11-21",
    title: "Who Am I? shop",
    intro: "Who Am I? has its own cosmetic shop: 39 items for the deduction duel, from a moonlit library table and stained-glass card frames to wax-sealed questions and a curtain-call victory.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Tables and cards", text: "Seven table themes, from a green baize parlour to a sunken galleon and a starship bridge, and seven card backs with matching portrait frames, like art deco, gilded baroque and holographic foil." },
      { kind: "new", feature: "Questions and answers", text: "Seven ways for a question to arrive, including telegram tape, a paper plane and a wax seal, and seven answer markers, from rubber stamps to brass medallions and neon." },
      { kind: "new", feature: "Victory reveals", text: "Seven ways to celebrate a win: curtains parting, a magician's hat, a masquerade unmasking, a gallery unveiling, fireworks, lanterns and a constellation crown." },
      { kind: "new", feature: "Art styles", text: "Cut-Paper Diorama, Comic Panel, Illuminated Manuscript and Phosphor Terminal redraw the panels, borders, lettering and portraits, and work with everything else." },
    ],
    details: {
      new: [
        {
          title: "Who Am I? shop",
          body: "Seven table themes, seven card backs and frames, seven question effects, seven answer markers, seven victory reveals and four art styles. Everything is purely visual: characters, questions, answers, turns, the bot and Wagers work exactly as before.",
          points: [
            "You only ever see your own cosmetics, against the bot and in Wagers. Your rival sees theirs, and nothing about theirs is shared.",
            "Your hidden card shows the same back whoever is on the front, and victory reveals only play once the round is over, so no cosmetic gives anything away.",
            "Yes and No keep their word, icon and colour with every marker, and the turn and winner highlights keep their colours with every art style.",
            "Equip items from the Shop button in the game: the table restyles straight away. Animations follow your effects setting and reduced motion.",
          ],
          where: "Arcade → Who Am I? → Shop",
          link: { href: "/arcade/who-am-i/shop", label: "Open the Who Am I? shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-21-sumbreak-shop",
    date: "2026-11-21",
    title: "Sumbreak shop",
    intro: "Sumbreak has its own cosmetic shop: 32 items for the merging puzzle, from carved gemstone tiles and a celestial observatory board to luminous numbers and ink-splash merges.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Tile materials", text: "Seven materials for the number tiles, including toy blocks, glazed porcelain, gummy jelly, stained glass, neon signs and carved gemstones." },
      { kind: "new", feature: "Board themes", text: "Seven boards, from a zen garden and a koi pond to a circuit board, a volcanic forge and a turning star chart. Each one fills emptied cells its own way." },
      { kind: "new", feature: "Numbers and merges", text: "Seven number styles, like typewriter, marquee lights and luminous, and seven merge effects, from soap bubbles to lightning and a supernova." },
      { kind: "new", feature: "Art styles", text: "Woodcut Print, Watercolour Wash, Bauhaus Poster and CRT Arcade redraw the board, tile shapes, lettering and effects, and work with everything else." },
    ],
    details: {
      new: [
        {
          title: "Sumbreak shop",
          body: "Seven tile materials, seven board themes, seven number styles, seven merge effects and four art styles. Everything is purely visual: puzzles, rules, hints, scoring and records never change.",
          points: [
            "Every tile keeps its number's colour with every material and art style, so equal numbers always match.",
            "Number styles stay bold and outlined or backed, so values read clearly on any tile.",
            "Equip items from the Shop button in the game: the board restyles straight away, even mid-puzzle.",
            "Animations follow your effects setting and reduced motion.",
          ],
          where: "Arcade → Sumbreak → Shop",
          link: { href: "/arcade/sumbreak/shop", label: "Open the Sumbreak shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-21-ascent-shop",
    date: "2026-11-21",
    title: "The Ascent shop",
    intro: "The Ascent has its own cosmetic shop: 39 items for your climb into the sky, from a blossoming beanstalk and a paper-kite climber to firefly bursts, storybook clouds and an enchanted starting garden.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Beanstalks and climbers", text: "Seven beanstalk styles (bamboo, candy cane, crystal, starlight and more) and seven climbers, including a snail, a balloon cat, a paper kite and a tin gardener." },
      { kind: "new", feature: "Growth effects and skies", text: "Seven effects that fill the air and burst as you grow, like fireflies, petals and music notes, plus seven skies from storybook clouds to a starry night." },
      { kind: "new", feature: "Starting gardens", text: "Seven places to plant the bean: an enchanted grove, a seaside allotment, a rooftop garden, a pumpkin patch, a desert oasis, a moss temple and a winter greenhouse." },
      { kind: "new", feature: "Art styles", text: "Storybook Ink, Pop-up Papercraft, 8-bit Quest and Chalk Mural redraw the scenery, clouds, lettering and panels, and work with everything else." },
    ],
    details: {
      new: [
        {
          title: "The Ascent shop",
          body: "Seven beanstalk styles, seven climbers, seven growth effects, seven sky styles, seven starting gardens and four art styles. Everything is purely visual: questions, timing, scoring and the seven-question round never change.",
          points: [
            "Every beanstalk keeps each answer's growth colour on its leaves, and markers keep theirs, so a crowd favourite, a very common or a rare answer reads the same as before.",
            "The climb streak keeps the answer's colour with every growth effect.",
            "Equip items from the Shop button in the game: the climb restyles straight away, even mid-round.",
            "Animations follow your effects setting and reduced motion.",
          ],
          where: "Arcade → The Ascent → Shop",
          link: { href: "/arcade/the-ascent/shop", label: "Open The Ascent shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-21-descent-shop",
    date: "2026-11-21",
    title: "The Descent shop",
    intro: "The Descent has its own cosmetic shop: 32 items for your dive into the gray fog, from a floating crystal lantern and drifting tarot cards to trails of shattered light and a shadow-puppet theatre.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Lanterns", text: "Seven lights to carry down, including a moth-wing paper lantern, a ghost in a bell jar, a clockwork orrery and a blinking brass eye." },
      { kind: "new", feature: "Fog and trails", text: "Seven fog styles (ink blooms, tarot cards, will-o'-wisps, rune mist and more) and seven dive trails, from pearl rosaries to twin spirits and shattered light." },
      { kind: "new", feature: "Answer markers", text: "Seven badges for where your answers land: clockwork cogs, wax seals, tarot cards, ringing bells and turning sigils." },
      { kind: "new", feature: "Art styles", text: "Copperplate Etching, Cathedral Glass, Shadow Puppet Theatre and Cyanotype Plate redraw the deep, its scenery, the lettering and the panels, and work with everything else." },
    ],
    details: {
      new: [
        {
          title: "The Descent shop",
          body: "Seven lanterns, seven fog styles, seven dive trails, seven answer markers and four art styles. They are purely visual: questions, timing, scoring and the seven-question round never change.",
          points: [
            "Every look keeps each dive's colour on your lantern, trail and markers, so a familiar, uncommon, rare, exceptional or hidden-gem answer reads the same as before.",
            "Rarer dives still draw a bigger trail, and markers always show the question number, the answer and the points.",
            "Equip items from the Shop button in the game: the dive restyles straight away, even mid-round.",
            "Animations follow your effects setting and reduced motion.",
          ],
          where: "Arcade → The Descent → Shop",
          link: { href: "/arcade/blank-atlas/shop", label: "Open The Descent shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-front-wars-shop",
    date: "2026-11-20",
    title: "The Front Wars shop",
    intro: "Front Wars has its own cosmetic shop: 39 items that change how the war looks, from antique war-room maps and circuit-board continents to dragon longships, lightning attacks and a CRT command console.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Map styles", text: "Seven new grounds under every border, including Antique War Room with a compass rose, Circuit Board, Ember Wastes and a starry Lunar Survey." },
      { kind: "new", feature: "Your land and pieces", text: "Seven patterns for the inside of your land, plus seven skins each for your buildings and your boats, from carved miniatures and brass clockwork to a sea turtle ferry and a sky zeppelin." },
      { kind: "new", feature: "Attack effects", text: "Seven ways for your fronts to march, flash and burst: arrows, ink blots, signal flares, tides, fireflies, data packets and lightning." },
      { kind: "new", feature: "Art styles", text: "Tabletop Diorama, Woodcut Print, Watercolour Campaign and CRT Command Console redraw borders, lettering and the whole screen, and work with everything else." },
    ],
    details: {
      new: [
        {
          title: "Front Wars shop",
          body: "Seven map styles, seven territory patterns, seven building skins, seven attack effects, seven boat skins and four art styles. Everything is purely visual: rules, ranges, speeds and odds never change.",
          points: [
            "Patterns, building skins, boat skins and attack effects only change your own land and pieces; rivals keep plain markers, so yours always stand out.",
            "Borders, ownership colours, troop counts, alerts and tool ranges stay readable in every combination. Your boats keep a white outline, and Warships keep their gun turret.",
            "Every building keeps its shape and symbol in every skin, so Cities, Posts, Ports, Factories, Silos and SAMs are always easy to tell apart.",
            "Equip items from the Shop button in the game: the map restyles straight away, even mid-match.",
            "Animated touches follow your effects setting and reduced motion.",
          ],
          where: "Arcade → Front Wars → Shop",
          link: { href: "/arcade/front-wars/shop", label: "Open the Front Wars shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-sumbreak-colours",
    date: "2026-11-20",
    title: "A brighter, juicier Sumbreak",
    intro: "Sumbreak has its own colours now, and every merge feels like one.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Colour by number", text: "Tiles climb a colour wheel as they double, from mint through blue, violet and pink to coral and gold, so equal numbers always match at a glance. The biggest numbers shimmer." },
      { kind: "improved", feature: "Satisfying merges", text: "The tile you move slides onto its partner, which squashes, pops and throws a ring of sparks. Big merges thump the board, quick merges build a chain, and phones give a little buzz." },
    ],
    details: {
      improved: [
        {
          title: "Sumbreak’s new look",
          body: "A deep night-sea board with glossy, colour-coded tiles: picked tiles lift and glow, tiles they can merge with pulse in their colour, and emptied cells sink into the board. Merging several times in quick succession shows a chain counter and raises the sound’s pitch, and the last tile glows gold when you solve. Rules, puzzles and records are unchanged. With reduced motion or effects off, the animations and vibration stay off.",
          link: { href: "/arcade/sumbreak", label: "Play Sumbreak" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-guess-the",
    date: "2026-11-20",
    title: "Guess The ...: Guess the Chart",
    intro: "A new minigame of guesses built on real-world data. Its first mode, Guess the Chart, shows you how a real chart began and asks you to draw how it carried on.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Guess the Chart", text: "Unemployment, mortgage rates, oil prices, CO₂, global temperature and more: see the start of the chart, then draw the rest." },
      { kind: "new", feature: "Draw your guess", text: "Draw with a mouse or finger, or set each year with the keyboard. Redraw, reset or complete the line before you submit." },
      { kind: "new", feature: "See how close you were", text: "The real line is drawn in next to yours, with a score out of 100 that works the same way on every chart." },
      { kind: "new", feature: "Real, sourced data", text: "Every chart names its source and years, with a link to the original data." },
    ],
    details: {
      new: [
        {
          title: "Guess the Chart",
          body: "Each round deals a random chart from 11 real annual series, never one you played recently while others are left. The chart shows its title, units and years, with the real data up to a dashed line. Draw one value for every year after it; the real continuation stays hidden until your line is complete and submitted.",
          points: [
            "Scoring: your average miss across the years you drew is compared with the chart’s height, and every quarter of the height you’re off by halves your score. 5% off scores 87, 10% scores 76 and 25% scores 50, so a rough read of the trend still earns points.",
            "Sources: the U.S. Bureau of Labor Statistics, Bureau of Economic Analysis, Census Bureau, Freddie Mac and World Bank (via FRED), NOAA’s Global Monitoring Laboratory, NASA GISS and the World Bank’s World Development Indicators.",
            "The charts are a snapshot downloaded on 20 November 2026, not live data. Only full calendar years are shown.",
            "A personal best per mode: no Coins, leaderboards, streaks or Wagers.",
          ],
          where: "Arcade → Minigames → Guess The ...",
          link: { href: "/arcade/guess-the/chart", label: "Play Guess the Chart" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-paper-trails",
    date: "2026-11-20",
    title: "Paper Trails",
    intro: "A new minigame about claiming paper. Leave your land, draw a trail and loop back home: everything you fence in becomes yours. Cut through rivals’ trails to knock them out, but keep yours safe, because one crossing ends your run.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Claim the arena", text: "Your piece never stops. Draw loops out of your land to capture territory, including land other players had claimed. Hold half the arena to win." },
      { kind: "new", feature: "Seven computer rivals", text: "Bots claim land, chase exposed trails and head home when you get close. Knock one out and another takes its place." },
      { kind: "new", feature: "Coins, ranks and Wagers", text: "Runs earn Coins and count toward a leaderboard, streaks and Wagers, like the other score games." },
      { kind: "new", feature: "Paper Trails shop", text: "Piece skins, land patterns, trail effects and four art styles (Blueprint, Newsprint, Papercraft and Chalkboard) that redraw the whole arena." },
    ],
    details: {
      new: [
        {
          title: "Paper Trails",
          body: "You start on a small patch of land. Step off it and you lay a trail behind you; reach your land again and the trail, plus everything it encloses, becomes yours. Your land, peak land, rank and eliminations show above the arena, with standings and a map of the whole arena on the board.",
          points: [
            "Steer with the arrow keys or WASD (hold two for diagonals), the mouse, or by dragging anywhere on a touch screen.",
            "If anyone crosses your exposed trail, or you cross your own, your run ends. Crossing a rival’s trail knocks them out, even inside your land.",
            "Head-on crashes outside your land knock out both pieces. Inside your own land you’re safe and the visitor is knocked out.",
            "The arena edge is safe: you slide along it. Areas fenced in only with the help of the edge aren’t captured.",
            "Score: your peak land (12.34% scores 1,234), plus 500 for each rival you knock out and 2,500 for claiming half the arena.",
            "Rivals are computer-controlled and always labelled CPU.",
          ],
          where: "Arcade → Minigames → Paper Trails",
          link: { href: "/arcade/paper-trails", label: "Play Paper Trails" },
        },
        {
          title: "Paper Trails shop",
          body: "Seven piece skins (your land takes their colour), seven land patterns, seven trail effects and four art styles. Art styles redraw the paper, land, trails and pieces and work with every other item; borders and trails stay easy to read in all of them, and rivals always pick colours unlike yours.",
          link: { href: "/arcade/paper-trails/shop", label: "Open the Paper Trails shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-detailed-worlds",
    date: "2026-11-20",
    title: "Richer worlds in The Descent and The Ascent",
    intro: "Every object in both worlds has been redrawn with far more detail: textures, shading, trim and small living touches, from the cottage garden’s flowers to the sealed door at the bottom of the fog.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "The Ascent", text: "Real garden flowers (sunflowers, daisies, tulips, poppies, bluebells, hollyhocks), veined leaves, a tiled stone cottage with roses, a cow with a bell, woolly cloud-sheep, a balloonist who waves, a riveted airship and a brick-and-pennant castle." },
      { kind: "improved", feature: "The Descent", text: "Brick tenements with sash windows, balconies and chimney pots, a clock tower with Roman numerals, illustrated tarot cards, a gilt mirror, a lighthouse and galleon in full rigging, kelp with air bladders, carved glyphs and a riveted, chained door." },
    ],
    details: {
      improved: [
        {
          title: "More detailed worlds",
          body: "Nothing about how either game plays has changed: the same scenery sits in the same places, only drawn with much more care. The beanstalk’s leaves now have veins and joints, and the Sanctum above the fog has banners, candelabra, a marble floor and fluted pillars.",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-the-ascent",
    date: "2026-11-20",
    title: "The Ascent",
    intro: "A new minigame that flips The Descent around: plant a magic bean, then give the answer you think most people would give. The more common your answer, the higher your beanstalk grows, from a cottage garden all the way to a giant’s castle in the clouds.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Think like everyone else", text: "Seven everyday questions, like a fruit, a sport or a colour. Common answers climb high; rare ones barely sprout. Each question has one crowd favourite worth a golden Giant’s Leap." },
      { kind: "new", feature: "A climb through the sky", text: "Your beanstalk grows through five zones: the Cottage Garden, the Whispering Canopy, the Cloud Meadows, the High Winds and the Giant’s Kingdom, with every answer grown in its own colours." },
      { kind: "new", feature: "Every answer celebrated", text: "The commonness meter fills, the points count up and the beanstalk surges. A crowd favourite erupts in golden beans and leaves." },
    ],
    details: {
      new: [
        {
          title: "The Ascent",
          body: "Each question gives you 3 seconds to read and 25 to answer, and wrong guesses can be retried until time runs out (or turn the clock off with Relaxed mode). Points: crowd favourite 100, very common 80, common 50, uncommon 20, rare 5. Every point grows the beanstalk 10 metres, so 700 reaches the Giant’s Kingdom. At the end you see your whole beanstalk, every answer with its commonness and points, and every accepted answer to each question, most common first.",
          points: [
            "Commonness is Amethyst’s own curated ranking of how readily people give each answer, not a measurement of how players answer. The crowd favourite is our pick for the single most common answer.",
            "It shares The Descent’s questions and answer checking, so spelling slips, plurals and alternative names are handled the same way.",
            "A personal record only: no Coins, leaderboards, streaks or Wagers. With reduced motion the beanstalk grows without animation.",
          ],
          where: "Arcade → Minigames → The Ascent",
          link: { href: "/arcade/the-ascent", label: "Play The Ascent" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-the-descent",
    date: "2026-11-20",
    title: "Blank Atlas becomes The Descent",
    intro: "The rare-answer minigame is now one continuous dive. Start in a sanctum floating above an endless gray fog, then sink through it question by question: every point takes you 10 metres deeper.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "A world below the fog", text: "Your lantern sinks through five zones as you score: the drowned rooftops and stopped clocks of the Gaslit City, the floating tarot cards and mirrors of the Spirit Tide, the Drowned Sea with its dark lighthouse and watching eye, the broken gods of the Fallen Kingdom, and the sealed door of the Nameless Floor at 7,000 m. Each zone frames the dive with its own walls, from lit tenement windows to kelp-hung rock and crimson-cracked stone; only your lantern lights the way, and fog drifts past in front. Crossing into a new zone announces it mid-plunge, and your final verdict is the zone you reach." },
      { kind: "improved", feature: "Questions anyone can answer", text: "30 everyday questions, like a fruit, a sport or a pizza topping, with up to 195 accepted answers each. Plurals and small typos are fine." },
      { kind: "improved", feature: "Hidden gems", text: "Every question hides one gem. Finding it stops time, then erupts in crimson and gold. Miss it and the result shows you what it was." },
      { kind: "improved", feature: "Against the clock", text: "Each question gives you 3 seconds to read and 25 to answer, with retries for wrong guesses. Relaxed mode turns the clock off." },
      { kind: "improved", feature: "Every answer is a moment", text: "Your answer slams in, the rarity meter climbs to its tier and bursts in its colour, the points count up, and the lantern plunges: gently for familiar answers, violently for the rarest." },
      { kind: "improved", feature: "The full log", text: "At the end, see your verdict, share your descent as a grid, and tap any question to see every answer that counted, rarest first." },
    ],
    details: {
      improved: [
        {
          title: "The Descent",
          body: "Begin above the fog, where seven chairs wait around a bronze table; each lights up in the colour of your answer. The questions are new and everyday: a fruit, a sport, a colour, a dog breed, a dessert, a capital city and 24 more, each with a long list of accepted answers, so everyone can answer and the skill is reaching past the obvious. Points and your best score are unchanged: Familiar 10, Uncommon 35, Rare 70 and Exceptional 100. Each question also hides one gem, a hand-picked deep answer such as rambutan for “a fruit”; finding it is an Extraordinary dive, worth the same 100 points but plunging hardest. Running out of time scores nothing, and a round in progress picks up where you left it.",
          points: [
            "Rarity is Amethyst’s own curated estimate, not measured from how players answer.",
            "With reduced motion, the world snaps to each depth instead of travelling; colours, the meter and all numbers still show every result.",
          ],
          where: "Arcade → Minigames → The Descent",
          link: { href: "/arcade/blank-atlas", label: "Play The Descent" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-blank-atlas",
    date: "2026-11-20",
    title: "Blank Atlas",
    intro: "A new Arcade minigame about rare answers. Seven questions make one expedition: familiar answers chart known land, while rarer ones uncover stranger places on your map.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Seven stops, one map", text: "Each answer adds a discovery to your route. After the seventh, the finished map appears next to your results, built from exactly what you answered." },
      { kind: "new", feature: "Rare answers score more", text: "Any correct answer charts a stop. Known land is worth 10, a side road 35, a strange shore 70 and uncharted ground 100, for up to 700 per expedition." },
      { kind: "new", feature: "Fair answers", text: "Every question has a complete list of correct answers. Small typos are forgiven, unclear answers ask for a little more, and wrong ones just let you try again." },
    ],
    details: {
      new: [
        {
          title: "Blank Atlas",
          body: "Type an answer for each of the seven stops, or leave one unmapped. Common answers stay close to the route; rarer ones lead out to hills, islands and far-off starred isles. The results list shows what each answer was read as, its rarity and its points, and your best expedition is saved as your record. An unfinished expedition is kept on this device, so you can pick it up where you left off.",
          points: [
            "Rarity is Amethyst’s own curated estimate of how readily people think of each answer. It isn’t measured from how players actually answer.",
            "29 questions on geography, space, science, history and the arts; each expedition picks seven of them.",
            "A personal record only: no Coins, leaderboards, streaks or Wagers.",
            "Works with keyboard and touch, and respects reduced motion.",
          ],
          where: "Arcade → Minigames → Blank Atlas",
          link: { href: "/arcade/blank-atlas", label: "Play Blank Atlas" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-arcade-polish",
    date: "2026-11-20",
    title: "A brighter Arcade and a cleaner look",
    intro: "Restore streaks without playing first, a redesigned Daily Tournament, livelier game shop covers, simpler filters, new stats and calmer, cleaner styling across Amethyst.",
    icon: "trophy",
    highlights: [
      { kind: "improved", feature: "Streak restores", text: "A streak that missed only yesterday can now be restored right away. You no longer have to finish a round first." },
      { kind: "improved", feature: "Daily Tournament", text: "A new layout with the day’s game front and centre, a live countdown, where you stand, a prize ladder and a week strip." },
      { kind: "improved", feature: "Bigger tournament prizes", text: "Daily Tournament Coin prizes are 100 times larger: 30,000 for 1st, 18,000 for 2nd, 12,000 for 3rd and 4,000 for 4th to 10th, starting with today’s tournament." },
      { kind: "improved", feature: "Wagers", text: "The game’s back button now leads to the match, the round info stays visible in fullscreen, and a button to return appears as soon as your round is in." },
      { kind: "improved", feature: "Filters and stats", text: "Inventory and Index filters fit in one compact row with dropdowns. Stats and Amethyst Stats now cover streaks, cases, tournaments, wagers and quests." },
      { kind: "improved", feature: "Look and feel", text: "Game shop covers glow in each game’s own colours, buttons like Cases or Shop have a raised look with a coloured icon badge, and all-caps labels and coloured edge stripes are gone." },
    ],
    details: {
      improved: [
        {
          title: "Restoring a streak",
          body: "If you missed only yesterday, the restore button works straight away until 00:00 UTC. The price and rules are unchanged, and playing today still extends the restored streak.",
          where: "Arcade, and each game’s screen",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
        {
          title: "Daily Tournament",
          body: "The day’s game is shown as a large lit banner with a countdown to the end (or start), one clear Join or Play button, your rank, best score and runs, and how far you are from the next place. Below it are a week strip with each day’s game, a leaderboard with a podium, a prize ladder, collapsible rules and your past results with medals.",
          link: { href: "/arcade/tournaments", label: "Open the tournament" },
        },
        {
          title: "Wager and tournament rounds",
          body: "While playing a round, the back button in the game’s header goes to the match (or the tournament) instead of the Arcade, and the round’s details sit inside the game frame, so they stay visible in fullscreen. When your result is in, a “Back to the match” button floats at the bottom of the screen.",
        },
        {
          title: "Inventory and Index filters",
          body: "Item types are a single slim row of tabs, and game, rarity, ownership and sort are dropdowns next to the search box, with a Clear button when anything is set.",
          where: "Inventory, Index",
        },
        {
          title: "Stats",
          body: "Stats adds days in the Arcade, your best and active streaks, restores, cases opened, tournaments and podium finishes, wagers played and won, and season quests. Amethyst Stats adds the matching totals across all accounts and a fresh codebase snapshot. New numbers are recorded from today; earlier days aren’t filled in.",
          where: "Settings → Stats, Settings → Amethyst Stats",
          link: { href: "/settings/stats", label: "Open Stats" },
        },
        {
          title: "Styling",
          body: "Game shop covers sit on a dark stage lit in the game’s own colour and catch a sheen on hover. Buttons with an icon and a label, such as Game Cosmetics, Cases, Shop, Home or Arcade, have a softly raised surface, and their icon sits in a small badge in the accent colour that lights up on hover (in games it takes the game’s colour). Small all-caps labels are now in normal case, and coloured stripes along the left edge of cards and menus are replaced by tinted borders.",
        },
      ],
    },
  },
  {
    id: "2026-11-20-arcade-fit-screen",
    date: "2026-11-20",
    title: "Games fit your screen",
    intro: "Opening a game on a phone or small window now shows the whole board straight away, without scrolling down to find the rest of it.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Whole board on screen", text: "Each game’s board sizes itself to the space left below the header and scores, and above the tab bar on phones, so it is fully visible as soon as the game opens." },
    ],
    details: {
      improved: [
        {
          title: "Game layout on small screens",
          body: "Boards used to take a fixed share of the screen height, so on phones the bottom half was cut off. They now fit the space that is actually left, and resize when the window does or when something above them changes. The frame around the game is also a little tighter on phones. Large screens look the same as before.",
          where: "Arcade → any game",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-collection-film-exit",
    date: "2026-11-20",
    title: "Smoother collection showcase",
    intro: "The collection showcase now flows from one entry into the next instead of pausing before each card leaves.",
    icon: "image",
    highlights: [
      { kind: "fixed", feature: "Collection showcase", text: "The camera no longer stops dead between entries. Its push towards each card carries straight into the flight to the next one, and the previous caption fades away instead of vanishing." },
    ],
    details: {
      fixed: [
        {
          title: "Transitions between entries",
          body: "Each entry used to land, push in, stop, and then start a separate move to leave, which felt like a stutter. The motion now keeps its momentum through the hand-off. Timing, pacing and the rest of the film are unchanged, and jumping to an entry still starts it from rest.",
          where: "Any collection → Play",
        },
      ],
    },
  },
  {
    id: "2026-11-20-spin-wheel",
    date: "2026-11-20",
    title: "Spin Wheel",
    intro: "A new tool for quick decisions: enter your own choices, spin, and let the wheel pick. Save wheels to reuse them on any device.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Your own wheels", text: "Type or paste choices (one per line), reorder them, pick a palette or color single slices, then spin." },
      { kind: "new", feature: "Saved wheels", text: "Name and save as many wheels as you like (up to 100). Reopen, spin, rename, duplicate or delete them from any device." },
      { kind: "new", feature: "Fair results", text: "Every choice has the same chance. The result is picked before the wheel moves; the animation only shows it. Remove the pick in one click, and undo it if needed." },
    ],
    details: {
      new: [
        {
          title: "Spin Wheel",
          body: "Open Tools → Utilities → Spin Wheel. Edits apply to the wheel immediately but are only kept when you press Save (or Ctrl/⌘+S); Discard returns to the saved version. Wheels are private to your account.",
          points: [
            "Up to 100 choices of 80 characters each. Blank lines and extra spaces are ignored, and duplicates are kept on purpose.",
            "Choose a palette, set a custom color per slice, and pick a Quick, Normal or Long spin.",
            "Works with keyboard, touch and screen readers. With reduced motion on, the result appears at once without the animation.",
            "Just for deciding things: no Coins, prizes or rewards are involved.",
          ],
          where: "Tools → Utilities → Spin Wheel",
          link: { href: "/spin-wheel", label: "Open Spin Wheel" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-todo-list-reorder",
    date: "2026-11-20",
    title: "Drag to reorder, fixed everywhere",
    intro: "Dragging by the six-dot handle now works all the way to where you drop it: To Do lists and groups, Home sections, the cover fan and Arrange collections.",
    icon: "tasks",
    highlights: [
      { kind: "fixed", feature: "Reliable dragging", text: "A drag no longer stops after the first step (or, in To Do, when moving a list into or out of a group). It ends only when you let go." },
      { kind: "improved", feature: "Smoother, more polished", text: "The row you hold lifts with a soft glow and follows your pointer. In Home, the cover fan and Arrange collections the other rows slide aside to make room above a marked landing spot; in To Do a glowing line glides to where it will land. On drop it springs into place, and rows also glide when you use the arrows. Supported phones give a light tap as you pick up and pass rows." },
      { kind: "improved", feature: "Touch and keyboard", text: "Handles are easier to grab on touch screens, lists scroll while you drag near their edge, Escape cancels, and the arrow keys and move buttons still work. Quick changes to Home’s section order no longer jump back for a moment." },
    ],
    details: {
      fixed: [
        {
          title: "Reordering",
          body: "Hold the six-dot handle and drag. In the To Do sidebar you can drop a list between others, into an open group, or out of a group by dragging toward the left edge below its last list. Changes save when you let go (Arrange collections saves with “Save order”).",
          where: "To Do sidebar, Customize Home (Sections and Cover fan), Arrange collections",
          link: { href: "/tasks", label: "Open To Do" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-streak-restore",
    date: "2026-11-20",
    title: "Lost streaks are easy to spot and restore",
    intro: "When you miss a day, the Arcade now tells you plainly which streak was lost and lets you restore it in two clicks.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Streak lost notice", text: "A labelled panel names the game, the streak you lost and the day you missed, at the top of the Arcade, on the game’s card and right below the game’s title bar." },
      { kind: "improved", feature: "Clear restore button", text: "The button says exactly what it costs (for example “Restore streak · 50 Coins”), with a countdown to 00:00 UTC when the offer ends. Before today’s first round it explains what unlocks it." },
      { kind: "improved", feature: "Safer confirmation", text: "The price is shown again before anything is spent, a double click can’t buy twice, and not having enough Coins or a changed price is explained right in the dialog." },
    ],
    details: {
      improved: [
        {
          title: "Restoring a streak",
          body: "The rules are unchanged: if you missed only yesterday, finish one round of that game today and you can buy yesterday back once, until 00:00 UTC. The price depends on the streak’s length.",
          where: "Arcade, and each game’s screen",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-streak-every-game",
    date: "2026-11-20",
    title: "A streak moment for every game",
    intro: "Each game’s streak now gets its own flame animation the first time you finish it each day, not just the first game you play.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Per-game celebrations", text: "Finish Snake, then Sudoku, then Queens: each one shows its own streak going up, once per game per day." },
    ],
    details: {
      improved: [
        {
          title: "Streak celebrations",
          body: "Streaks are kept separately for every game, and now so is the celebration. The first finished round of each game on a given day (UTC) plays the flame animation for that game’s streak.",
          where: "Arcade → any game, next to the title",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-password-reset-fix",
    date: "2026-11-20",
    title: "Password reset works again",
    intro: "The link in a password reset email now opens a page to choose your new password instead of the sign-in screen.",
    icon: "link",
    highlights: [
      { kind: "fixed", feature: "Reset links", text: "Opening the emailed link signs you in securely and shows the new-password form, with your new password checked as you type." },
      { kind: "improved", feature: "Clear outcomes", text: "You see when the change succeeded and continue straight into Amethyst. An expired or already-used link explains why and lets you send a fresh one right there." },
    ],
    details: {
      fixed: [
        {
          title: "Resetting your password",
          body: "Use “Forgot password?” on the sign-in page, then open the link from the email in the same browser. Choose and confirm a new password; you stay signed in afterwards. Sign-up confirmation and sign-in links use the same fixed route.",
          where: "Sign in → Forgot password?",
          link: { href: "/forgot-password", label: "Reset your password" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-button-shape",
    date: "2026-11-20",
    title: "Button Shape",
    intro: "Choose between soft, rounded buttons and a crisper, squarer look.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Button Shape", text: "Customization → Appearance → Interface. Soft keeps the familiar rounded corners; Square tightens them across the app." },
      { kind: "new", feature: "Everywhere at once", text: "Every button follows it: icon buttons, pills, tabs, menus, dialogs, the Arcade and the special page designs. Cards, artwork, game pieces, switches and checkboxes keep their shape." },
      { kind: "improved", feature: "Instant and synced", text: "The change applies the moment you pick it, follows your account to every device, and resets with the usual reset button." },
    ],
    details: {
      new: [
        {
          title: "Button Shape",
          body: "Pick Soft or Square from two live previews. Sizes, spacing, focus rings and hover effects stay exactly the same; only the corners change. Soft is the default.",
          where: "Customization → Appearance → Interface",
          link: { href: "/customization/appearance#button-shape-label-setting", label: "Open the setting" },
        },
      ],
    },
  },
  {
    id: "2026-11-20-who-am-i-table",
    date: "2026-11-20",
    title: "Who Am I?: a better table",
    intro: "Redrawn Gemfolk, a searchable question menu, a clear answer moment you continue from, and a look at your rival’s board.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Redrawn Gemfolk", text: "Every character has more personality, and every trait a card asks about (gem, hair, headwear, glasses, beard, earrings, smile, scarf, companion) is drawn the same bold way on everyone." },
      { kind: "improved", feature: "Question menu", text: "Questions sit in compact categories, with a search that filters as you type (try “hat”, “blue” or “smile”). Enter picks the first match and asks it on a second press." },
      { kind: "improved", feature: "Answer moment", text: "Your question and the Yes or No answer appear big, right next to the board, and stay until you press Continue. Only then does Prism take its turn." },
      { kind: "new", feature: "Their board", text: "Switch between your board and your rival’s to see who they have ruled out so far. It is view-only and never gives away your own card." },
      { kind: "improved", feature: "Effects", text: "New sounds and animations for asking, answering, crossing out, guessing and winning. Your effects and sound settings, and reduced motion, are respected." },
    ],
    details: {
      improved: [
        {
          title: "How a turn flows now",
          body: "Ask a card and Prism answers after a short beat. The answer gets its own moment with a Yes or No stamp (an icon and a word, not just a color) and how many characters still fit. Press Continue (or Enter) and Prism takes its turn. A wrong guess works the same way. In Wagers, the moment waits for you in the same way; if your rival asks in the meantime, you see that their question is waiting and how long you have.",
          points: [
            "Rules, question cards, custom questions, Wager clocks, stakes and escrow are unchanged",
            "Your rival’s board only uses your answers to them and their wrong guesses",
          ],
          where: "Arcade → Minigames → Who Am I?, and Arcade → Wagers",
          link: { href: "/arcade/who-am-i", label: "Play Who Am I?" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-who-am-i",
    date: "2026-11-19",
    title: "Who Am I?",
    intro: "A new turn-based deduction game: your rival can see your secret character, but you can't. Ask, cross out and guess who you are first.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Who Am I?", text: "Ask yes/no question cards about your hidden Gemfolk character, track who's left on the board and make your guess." },
      { kind: "new", feature: "Play the bot", text: "Prism the bot answers truthfully and deduces only from your answers. Pick Easy, Normal or Sharp." },
      { kind: "new", feature: "Wager duels", text: "Add Who Am I? to a Wager for a live, server-checked duel against a real player, with the usual stakes, escrow and best of five." },
    ],
    details: {
      new: [
        {
          title: "Who Am I?",
          body: "Both players get a different character from the same 24 original Gemfolk. On your turn, ask one question card about yourself or guess; your opponent answers. A correct guess wins, and a wrong one passes the turn. The board lets you cross people out, or cross out everyone your answers rule out in one tap.",
          points: [
            "Against the bot, your questions are answered truthfully and the bot only uses what it has learned",
            "In Wagers, each player's view comes from the server, which keeps your own character hidden from you and checks every answer, guess and turn",
            "Wager moves have 2 minutes each, and a missed card question is answered for you. Missing two moves in a row loses the round",
            "Custom typed questions are off by default. They're only enabled if both Wager players opt in, and their answers can't be verified",
          ],
          where: "Arcade → Minigames, and Arcade → Wagers",
          link: { href: "/arcade/who-am-i", label: "Play Who Am I?" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-front-wars-arsenal",
    date: "2026-11-19",
    title: "Front Wars: economy, navy and missiles",
    intro: "Front Wars grows into a full strategy game: Ports and Factories for gold, Warships at sea, Missile Silos with three kinds of bombs, SAM Launchers to stop them, a new sound palette, bigger conquests and a redesigned battle screen.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Economy", text: "Ports trade with other players' Ports for gold, and Factories lay railroads to your Cities, Ports and Factories, earning more for each link." },
      { kind: "new", feature: "Navy", text: "Warships launch from a Port and patrol where you tap: they sink boats landing on you and fight the ships and seize the trade of anyone at war with you." },
      { kind: "new", feature: "Missiles and defense", text: "A Missile Silo launches Atom Bombs, Hydrogen Bombs and MIRVs that destroy land, buildings, troops and ships and leave fallout; SAM Launchers shoot bombs down. Rivals use the same rules and prices, sparingly." },
      { kind: "improved", feature: "Conquests", text: "Conquering a rival collapses its last stand, sweeps a wave over the land you took, and shows a banner with what you gained, with its own drumroll. Several falls at once share one banner." },
      { kind: "improved", feature: "Battle screen and sound", text: "Resources sit on the map, orders sit in a dock under it with a card explaining the picked tool, and the panel has tabs. Every sound is new, and the setup screen keeps every option." },
    ],
    details: {
      new: [
        {
          title: "How to use the arsenal",
          body: "Pick a building, Warship, fleet order or bomb in the dock (or press its key), then tap the map. Placement turns green or red, a Factory shows its rail links, and a bomb shows its blast, flight time and any enemy SAMs covering the target before you launch.",
          where: "Arcade → Full Games → Front Wars",
          link: { href: "/arcade/front-wars", label: "Play Front Wars" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-front-wars-fronts",
    date: "2026-11-19",
    title: "Front Wars: aimed attacks and earned conquests",
    intro: "Attacks now open where you aim them, a strong push breaks through, conquering a rival gets its own moment, and rivals pick their fights instead of attacking nonstop.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Aimed attacks", text: "Hover a border to preview the stretch your attack opens; it pushes on from there instead of along your whole border. Clicking elsewhere on the same rival opens a second push." },
      { kind: "improved", feature: "Force matters", text: "Sending more troops at the same defender now takes land faster and loses far fewer troops per tile, while terrain, Defense Posts, counterattacks and an empty home still count." },
      { kind: "improved", feature: "Organic borders", text: "Land is taken in rounded, irregular shapes that favour easy ground, and borders and coastlines are drawn with rounded corners." },
      { kind: "new", feature: "Conquest", text: "When a rival falls, a wave of your color sweeps back over the land you took from it, its name is struck out, and a quiet drum marks the finish, once per fall." },
      { kind: "improved", feature: "Calmer rivals", text: "Bots and Nations open new wars less often, rest after a failed attack, only retry a target once their odds have improved, and don't all pile onto you. Hard picks better moments rather than attacking more." },
    ],
    details: {
      improved: [
        {
          title: "Fronts and combat",
          body: "Your top bar shows troops, cap, growth per second and the exact number you'll send; the Attack card also shows what stays home. Live counts stay white for your attacks and red for attacks on you, with stalling, reinforcement and retreat marked as before. Your setup options, maps and records are unchanged.",
          where: "Arcade → Full Games → Front Wars",
          link: { href: "/arcade/front-wars", label: "Play Front Wars" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-slim-amethyst",
    date: "2026-11-19",
    title: "Slim Amethyst",
    intro: "A faster, calmer mode of Amethyst: your archive, To Do and notes with the same look, and the heavy extras left out. Turn it on or off in Settings.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "One switch", text: "Settings → General → Slim Amethyst. It applies right away and follows your account to every device." },
      { kind: "new", feature: "Less to load", text: "Arcade (with Season Pass and Quests), Shop, Inventory and Cases, Index, Achievements, the Vault, the Lab, Admin, Version History, the Timeline and the Tour leave the menus, Home and search, and their code and data stop loading." },
      { kind: "new", feature: "Your things stay yours", text: "Owned and equipped frames, themes, decorations, badges and titles keep working and stay selectable. Nothing is deleted, and turning Slim off brings every area back." },
      { kind: "improved", feature: "Faster everywhere", text: "The Vault's and the Arcade games' styles and code no longer download with every page, so all of Amethyst starts a little lighter." },
    ],
    details: {
      new: [
        {
          title: "Slim Amethyst",
          body: "Slim Amethyst is a setting, not a separate app: your archive, To Do, notes, profile and customization keep their full design. Links into a hidden area explain where it went and how to turn Slim off. Your data, settings and cosmetics are never changed by switching.",
          where: "Settings → General → Slim Amethyst",
          link: { href: "/settings#slim-mode-label-setting", label: "Open Settings" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-workspace-themes",
    date: "2026-11-19",
    title: "Workspace Themes, reimagined",
    intro: "An entry's Workspace Theme now dresses the whole workspace, from the header to the explorer and the frame around your files, instead of tinting the page.",
    icon: "palette",
    highlights: [
      { kind: "improved", feature: "Full art direction", text: "All 20 themes have their own materials, seams and corner pieces that grip the workspace, plus themed explorer selection, file bar and header artwork." },
      { kind: "improved", feature: "Higanbana", text: "Black lacquer veined with red, bone-white thread seams, the explorer stitched to your files like a mask, and spider lilies holding the corners." },
      { kind: "new", feature: "Live previews", text: "The Workspace theme dialog shows each theme on a miniature of your workspace, with the entry's own cover, before you pick it." },
    ],
    details: {
      improved: [
        {
          title: "Workspace Themes",
          body: "Each theme now has a complete look: Amethyst's geode facets and gem clasps, Paper & Ink's margin rule and photo corners, Retro Terminal's CRT scanlines and block cursor, Neon Arcade's grid and neon tubes, Ocean Glass's frosted panels, Crimson Night's riveted steel, Soft Sakura's blossoms, Monochrome OLED's crop marks, Mint Paper's herbarium, Higanbana's lacquer and lilies, Koi Bridge's vermilion railing, Petal Diary's washi tape, Spring Sonata's staff and piano keys, Sabbath Neon's brush slash, Chrome Runner's hazard stripes, Menacing Gold's Art Deco fans, Hell Butterfly's embers, Quintet Bloom's five-colour ribbon and Snow Glam's frost. Decorations never cover content or catch clicks, text and focus rings keep their contrast, and the theme stays inside that entry's workspace.",
          where: "An entry → More actions → Workspace theme",
        },
      ],
    },
  },
  {
    id: "2026-11-19-ui-pass",
    date: "2026-11-19",
    title: "Clearer setup, shops and buttons",
    intro: "Front Wars shows every match option up front, the Shop puts its main cosmetics first, and buttons say more clearly what they do.",
    icon: "palette",
    highlights: [
      { kind: "improved", feature: "Front Wars setup", text: "Map, Bots, Nations and difficulty are always on screen, with a summary of your match next to Start. Presets now just fill in the options, and My setup brings your own combination back in one click." },
      { kind: "improved", feature: "Shop", text: "Cosmetics opens on the main shop. Every game's shop sits together under Game Cosmetics, with search and how much of each you own, and there's a Game Cosmetics card on the Shop home." },
      { kind: "improved", feature: "Game shops", text: "Each game shop shows its game and categories at the top, and a row of links jumps straight to any other game's shop." },
      { kind: "improved", feature: "Buttons", text: "Main, supporting and toolbar buttons now look distinct, and hovering no longer bounces or spins their icons." },
    ],
    details: {
      improved: [
        {
          title: "Front Wars setup",
          body: "Every option that was there before is still there and every combination can be started. Presets are shortcuts that fill in the options; changing any option makes it yours, and it's remembered as My setup, so trying a preset never overwrites it. The rules moved into a How to play section.",
          where: "Arcade → Front Wars",
          link: { href: "/arcade/front-wars", label: "Open Front Wars" },
        },
        {
          title: "Shop and Game Cosmetics",
          body: "Profile and artwork cosmetics come first on the Cosmetics page; the game shops follow under Game Cosmetics with search over games and item names. Every game shop, item, price and owned state is unchanged.",
          where: "Shop → Cosmetics",
          link: { href: "/shop/cosmetics", label: "Open Cosmetics" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-time-machine",
    date: "2026-11-19",
    title: "Amethyst Time Machine",
    intro: "A personal rewind of your whole archive or a single collection: pick a memory and watch it play back from today into the past, then return to the present.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "All archive or one collection", text: "Rewind everything, or pick one collection. A collection rewind only ever shows that collection's entries, artwork and facts, and its name stays on screen the whole time." },
      { kind: "new", feature: "Rewinds", text: "On This Day, one month ago, one year ago, any year, any date range or everything, each played as a full-screen story through a time tunnel while the clock rolls back to every date." },
      { kind: "new", feature: "Sound design", text: "An original, soft score made for the journey: a quiet bed, airy rolls back in time that land on a bell, gentle notes as memories appear and a warm chord home. Follows your Sound effects setting, with a mute button (M)." },
      { kind: "new", feature: "Back to the present", text: "The story ends back at today with Replay, another rewind, and links to every entry and collection it showed. Pause, skip chapters or leave any time." },
    ],
    details: {
      new: [
        {
          title: "Amethyst Time Machine",
          body: "First choose All archive or a collection, then a rewind. It plays like a short film: a title, then chapters from the most recent back to the earliest, each with its date on a rolling clock, then a return to today. Every date is when an entry was added, never a release date, shown in your time zone. Facts like your busiest month only appear when they're true, rewinds with nothing to show are not offered, and nothing is made up.",
          points: [
            "Space pauses, arrow keys or swipes skip chapters, R replays, M mutes, Esc goes back",
            "The chapter bar at the top jumps to any chapter",
            "Sound starts only after you choose a rewind; with reduced motion the story holds still and you step through it yourself",
            "Only the artwork for the next chapters is loaded while it plays",
          ],
          where: "Explore menu → Time Machine, or the Archive page",
          link: { href: "/time-machine", label: "Open the Time Machine" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-puzzle-levels",
    date: "2026-11-19",
    title: "Puzzle levels",
    intro: "Tango, Zip, Queens, Patches and Sumbreak are now endless level ladders: solve a puzzle to reach the next level, and the highest level you complete is your record.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Levels", text: "Every level is a new generated puzzle that grows gradually: bigger grids, fewer clues and trickier boards. Your level and puzzle are saved, so a reload never rerolls them. A solved level moves on by itself, or tap Next level on the board." },
      { kind: "new", feature: "Difficulties", text: "Pick Easy, Medium or Hard (Zip also has Expert). Each difficulty has its own run, highest level and leaderboard, and starts at a fair size rather than the smallest board." },
      { kind: "improved", feature: "Highest level", text: "Records, the Arcade cards and the leaderboards now show your highest level completed. Players on the same level share a rank." },
      { kind: "improved", feature: "New run", text: "Start again from Level 1 any time; your highest level is kept. Hints are limited to 2 per level and no longer cost time." },
    ],
    details: {
      new: [
        {
          title: "Level progression",
          body: "Practice mode is now Levels, with the difficulties back: each one starts at a sensible size and has its own level, record and leaderboard. Each solved puzzle opens the next level with a freshly generated one that is still guaranteed solvable. Difficulty rises gradually and the line under the board tells you what the level looks like and what changes next. Daily puzzles are unchanged and keep their own solve-speed scores and leaderboards.",
          points: [
            "Tango: 6×6 with clues thinning out until Level 12, then sparser puzzles",
            "Queens, Zip and Patches: grids grow from 4×4 or 5×5 up to 9×9 or 8×8, with fewer numbers or hidden shapes",
            "Sumbreak: 3×3, then 4×4 from Level 3 and 5×5 from Level 6, with trickier boards after that",
            "Your current level and puzzle are saved per difficulty on this device; New run from Level 1 keeps your highest level",
          ],
          where: "Arcade → Minigames",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
      improved: [
        {
          title: "Highest level records and leaderboards",
          body: "The record for these games is the highest level you completed in a row, shown as \"Highest level\" on the Arcade cards, in the game and on the leaderboards. Players tied on a level share the same rank. Older score-based practice records are kept but are not shown as levels. Each solved level still earns a few coins.",
          where: "Arcade → Leaderboards",
          link: { href: "/arcade/leaderboards", label: "View leaderboards" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-sumbreak",
    date: "2026-11-19",
    title: "Sumbreak",
    intro: "A new puzzle minigame: merge equal neighbours into their sum until a single tile is left.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Sumbreak", text: "Drag a number onto an equal neighbour above, below or beside it: they merge into their sum and leave a gap. Plan the order so no number is left without a partner." },
      { kind: "new", feature: "Daily and practice", text: "A daily puzzle for everyone plus Easy (3×3), Medium (4×4) and Hard (5×5) practice boards, each with its own record and leaderboard." },
    ],
    details: {
      new: [
        {
          title: "Sumbreak",
          body: "Every board is generated to have a solution. Drag a tile onto a matching neighbour or tap one tile and then the other; the sum lands where you dropped it and the tile you moved from stays empty, since nothing slides. Undo, Restart and Hint (+15 seconds) help when you get stuck: a hint steps back to a position that can still be solved and shows the next merge. Faster solves score more, like the other puzzles, and every scored solve is checked by the server.",
          points: [
            "Mouse, touch and keyboard: arrows move, Space picks a tile, an arrow merges it that way",
            "Daily puzzle, practice records, leaderboards, coins and Wagers work like the other puzzles",
          ],
          where: "Arcade → Minigames",
          link: { href: "/arcade/sumbreak", label: "Play Sumbreak" },
        },
      ],
    },
  },
  {
    id: "2026-11-19-front-wars-battles",
    date: "2026-11-19",
    title: "Front Wars: readable battles, smarter rivals",
    intro: "Every battle now shows on its front, attacks on you stay in view until they end, and rivals plan their wars instead of attacking nonstop.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Live fronts", text: "Troop counts sit on the front itself (white for your attacks, red for attacks on you), with troops streaming forward, tiles flashing as they fall, and clear marks for landings, clashes, stalls, retreats and conquests." },
      { kind: "new", feature: "Threats and battle log", text: "Attacks on you are listed by urgency with who, how strong, where and how it's going. Focus jumps to any front, Counter meets an attack head-on, and a battle log keeps the important events." },
      { kind: "improved", feature: "Strategic rivals", text: "Bots and Nations weigh cost against gain, keep a reserve, fortify, retreat from lost fights and spread their wars instead of piling onto you. Each has a personality you can see." },
      { kind: "new", feature: "Presets", text: "Quick Battle, Crowded World and Few Strong Rivals next to the unchanged Standard setup and your custom options." },
    ],
    details: {
      improved: [
        {
          title: "Battles you can read",
          body: "Everything on the map comes from the battle itself: the land each attack is about to take pulses, chevrons march toward it (faster when it's advancing, frozen amber when it's stalling) and captured tiles flash. Attacks show when they start, are reinforced, clash, land from a boat, falter, retreat, are held off or conquer. Other players' battles appear as you zoom in, so a map with hundreds of rivals stays readable.",
          points: [
            "Attacks on you that are off screen get an arrow at the edge of the map",
            "Your buildings an enemy front reaches get a red alarm ring",
            "Pick a battle (Focus, or T to step through fronts) for its troops, losses, pace and how long its troops will last",
          ],
          where: "Arcade → Full Games → Front Wars",
          link: { href: "/arcade/front-wars", label: "Play Front Wars" },
        },
        {
          title: "Rivals with a plan",
          body: "Bots and Nations now share one strategy: survey the border, manage running battles, defend, invest in Cities and Defense Posts, then expand or attack with what's left over a reserve, and sail only when a landing is worth it. They see exactly what you see (land, troops, terrain, buildings and attacks), never your gold. Expansionist, Defensive, Opportunist and Warlike rivals pick different fights; hover their land to see their personality and what they're doing.",
        },
        {
          title: "Difficulty for every rival",
          body: "Easy, Normal and Hard now change how Bots and Nations think: how often they decide, how well they read terrain and Defense Posts, how they size attacks, whether they retreat, counterattack and fortify in advance, and how far they look across the sea. Nations keep their smaller troop cap and growth below Hard, as before.",
        },
      ],
      new: [
        {
          title: "Match presets",
          body: "Quick Battle (a random continent, 100 Bots), Crowded World (400 Bots) and Few Strong Rivals (no Bots, Nations on Hard) sit beside Standard, which is still the default. Customize keeps every option.",
        },
      ],
    },
  },
  {
    id: "2026-11-18-front-wars",
    date: "2026-11-18",
    title: "Front Wars",
    intro: "A new Full Game: conquer the world against 84 real-country Nations and up to 400 Bots. Hold 72% of the land to win.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Front Wars", text: "Pick your spawn anywhere on Earth, flood outward across open land, then fight your neighbors border to border until you hold 72% of the world." },
      { kind: "new", feature: "Nations and Bots", text: "Real countries start in their homelands and expand, build, fortify and sail; hundreds of small Bots grab land everywhere and are annexed when surrounded." },
    ],
    details: {
      new: [
        {
          title: "Front Wars",
          body: "Play on the real world map or a random continent. Tap open land to push your whole border outward, or a neighbor to attack along your shared border; boats carry attacks across the sea. Troops grow fastest well below your cap, and land and Cities raise it; terrain and Defense Posts make land costlier to take; retreating costs 25% of an attack. Front Wars is solo only: it keeps your best score but has no Coin rewards, leaderboards, Tournaments or Wagers.",
          points: [
            "Choose the map, how many Bots (0–400), Nations on or off, and difficulty before each match",
            "Play with mouse, keyboard or touch: tap to act, drag to pan, pinch or scroll to zoom",
            "Pause any time; the match waits for you",
          ],
          where: "Arcade → Full Games",
          link: { href: "/arcade/front-wars", label: "Play Front Wars" },
        },
      ],
    },
  },
  {
    id: "2026-11-18-arcade-categories",
    date: "2026-11-18",
    title: "Arcade: Full Games and Minigames",
    intro: "The Arcade now has two tabs: Minigames for a quick break and Full Games for longer sessions.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Two categories", text: "Switch between Minigames and Full Games from the tabs beside the search; each tab shows its game count and the search counts matches on both." },
      { kind: "improved", feature: "Space Blaster", text: "Space Blaster is now a Full Game. Its link, records, streak, leaderboards, look and shop are unchanged." },
    ],
    details: {
      improved: [
        {
          title: "Full Games and Minigames",
          body: "Full Games are bigger games built for longer sessions; Minigames are the quick puzzles and casual games. Both keep the same records, streaks, leaderboards, Tournaments, Wagers and cosmetics as before.",
          where: "Arcade",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-18-admin-dashboard-flashy",
    date: "2026-11-18",
    title: "Flashy Admin Dashboard",
    intro: "The Admin Dashboard has a new Flashy design, Geode, next to the Standard one, with the same tools and checks.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Standard / Flashy", text: "Switch the dashboard’s design from its header. Standard stays the default, and your choice is saved to your account." },
      { kind: "new", feature: "Geode", text: "A dark cave lit by a gem you pick: a turning crystal, living motes that drift out of your pointer’s way, faceted glass panels that catch the light, and views that crystallize in behind a prism beam." },
      { kind: "new", feature: "Moments", text: "Every action earns its own celebration: coins rain or drain into a vortex, a crown lands for Premium and new owners, a gem rises for cosmetics, energy surges for boosters, slot reels spin to your queued line, a key forges for new admins, and glass cracks when something is taken away." },
    ],
    details: {
      new: [
        {
          title: "Flashy design: Geode",
          body: "Pick Amethyst, Sapphire, Emerald, Citrine or Rose quartz in the rail; the gem is saved to your account. Geode has its own crystal chimes (using your sound setting), follows your motion setting and reduced-motion preference, and needs no WebGL. Its Overview adds an admin roster, recent activity, what’s queued for you and two weeks of admin actions; Access and Audit get a summary panel beside them. Player lookup, overrides, admin access and the audit log work exactly as in Standard, with the same confirmations and access checks.",
          where: "Admin Dashboard → Standard / Flashy",
          link: { href: "/admin-dashboard", label: "Open the Admin Dashboard" },
        },
      ],
    },
  },
  {
    id: "2026-11-15-admin-player-tools",
    date: "2026-11-15",
    title: "Admin Dashboard player tools",
    intro: "Admins can look up a player and manage their Season Pass Premium, coins, cosmetics and luck boosters.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Player lookup", text: "Search a player to see their coins and recent coin history, Season Pass tier and Premium, cosmetics and boosters." },
      { kind: "new", feature: "Season Pass Premium", text: "Grant or revoke Premium for the running season, with an optional refund when it was bought." },
      { kind: "new", feature: "Coins, cosmetics and boosters", text: "Give or take coins with a required reason, give or take cosmetics, and give, take or end luck boosters." },
    ],
    details: {
      new: [
        {
          title: "Players panel",
          body: "Every change asks for confirmation, is safe to retry and is recorded in the audit log, which has a new Players filter. Revoking Premium keeps premium rewards already claimed. Taking a cosmetic also takes it off wherever it is worn. Coins can never go below zero.",
          where: "Admin Dashboard → Players",
        },
      ],
    },
  },
  {
    id: "2026-11-14-admin-dashboard-blockers",
    date: "2026-11-15",
    title: "Admin Dashboard with content blockers",
    intro: "The Admin Dashboard no longer goes blank in browsers with an ad or content blocker.",
    icon: "sparkles",
    highlights: [
      { kind: "fixed", feature: "Admin Dashboard", text: "Override pickers, admin access, history and the audit log stay visible instead of disappearing a moment after the page loads." },
    ],
    details: {
      fixed: [
        {
          title: "Admin Dashboard stays visible",
          body: "Content blockers mistook parts of the dashboard for ads and hid them shortly after loading, leaving only the stats. The page now renders fully on every device and browser. Its layout and behavior are unchanged.",
          where: "Admin Dashboard",
        },
      ],
    },
  },
  {
    id: "2026-11-12-mobile-fixes",
    date: "2026-11-12",
    title: "Admin Dashboard and Settings on phones",
    intro: "The Admin Dashboard works on phones, and Settings and Customization fit the screen again.",
    icon: "sparkles",
    highlights: [
      { kind: "fixed", feature: "Admin Dashboard on phones", text: "Queuing overrides and changing admin access work on phones, and the page fits the screen without overlapping numbers." },
      { kind: "fixed", feature: "Settings on phones", text: "Settings and Customization stack below each other on small screens instead of running off the edge." },
    ],
    details: {
      fixed: [
        {
          title: "Admin Dashboard on phones",
          body: "Actions failed in some mobile browsers before anything was sent. They now work everywhere, still with one request id per action so retries never apply twice. The page also no longer grows wider than the screen: the summary cards drop their icons on phones so the numbers have room, and the slot preview and buttons are sized for small screens.",
          where: "Account menu → Tools → Administration → Dashboard",
          link: { href: "/admin-dashboard", label: "Open the Admin Dashboard" },
        },
        {
          title: "Settings on phones",
          body: "The section strip at the top of Settings and Customization stretched the whole page to its own width, so options were cut off at the right. The strip now scrolls on its own and every setting stacks to the width of the screen.",
          where: "Settings and Customization",
          link: { href: "/settings", label: "Open Settings" },
        },
      ],
    },
  },
  {
    id: "2026-11-12-admin-dashboard",
    date: "2026-11-12",
    title: "Admin Dashboard",
    intro: "Admins get one place to manage admin access, test their own next Lootbox or Coin Slots result, and review an audit log of every change.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Admin access", text: "Owners grant, change and revoke admin access in the app, with a confirmation for every change and at least one owner always kept." },
      { kind: "new", feature: "Personal test outcomes", text: "Admins can queue one result for their own next case opening or slot spin. Nobody else’s odds change." },
      { kind: "new", feature: "Audit log", text: "Every access change and test outcome is recorded and can’t be edited or deleted." },
    ],
    details: {
      new: [
        {
          title: "Admin Dashboard",
          body: "Only admins can open the dashboard. Owners manage who has admin access; nobody can change their own role, and the last owner can’t be removed. Any admin can queue one outcome for their own next standard case opening (an item from that case’s pool) or Coin Slots spin (a reel outcome, paid by the normal paytable). It applies once, only to that admin, and expires after 24 hours if unused, and it can be cancelled before then. Case prices, drop rates, bets, the paytable and everyone else’s results are unchanged. The existing Code Admin panel is one click away.",
          where: "Account menu → Tools → Administration → Dashboard",
          link: { href: "/admin-dashboard", label: "Open the Admin Dashboard" },
        },
      ],
    },
  },
  {
    id: "2026-11-12-coin-slots-rework",
    date: "2026-11-12",
    title: "Coin Slots, reworked",
    intro: "Bet from 10 to 10,000 coins with no daily caps, on a brighter machine with sound effects, celebrations that grow with every rarer win, and far less text.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Bigger bets", text: "Bets run from 10 to 10,000 coins. The only limit is your balance." },
      { kind: "improved", feature: "No daily caps", text: "The 24-hour wager cap is gone, and slot wins no longer count toward the daily earning limit." },
      { kind: "new", feature: "New machine", text: "A neon cabinet, a marquee that counts up your win, glowing winning reels, and a flash and shake on big wins." },
      { kind: "improved", feature: "Less text", text: "A big Spin button with a +/− bet stepper and Min/Max, a compact paytable, and the exact odds tucked away." },
      { kind: "new", feature: "Sound and celebrations", text: "Every spin clicks, lands and pays out with sound, and the rarer the win, the bigger the fanfare, flash and coin shower." },
    ],
    details: {
      improved: [
        {
          title: "Bets and limits",
          body: "Choose a bet of 10, 50, 100, 250, 500, 1,000, 2,500, 5,000 or 10,000 coins. The 24-hour wager cap is gone, and slot wins no longer count toward the 600-coin daily earning limit, which now covers game rewards only. The odds, the paytable and the limit of 30 spins a minute are unchanged.",
          where: "Arcade → Coin Slots",
          link: { href: "/arcade/slots", label: "Open Coin Slots" },
        },
        {
          title: "Sharper reels",
          body: "Symbols stay crisp while the reels spin. The blur over moving reels is gone.",
          where: "Arcade → Coin Slots",
        },
      ],
      new: [
        {
          title: "A new machine",
          body: "The cabinet has a neon glow, a gold rim and two rows of lights that speed up while the reels spin and flash on a win. The marquee names the win and counts up the payout, and the winning reels glow. Big wins and jackpots add a screen flash, a short shake and a much bigger burst of coins. The paytable shows what each line pays at your current bet; the exact odds are under Odds and rules.",
        },
        {
          title: "Sound and bigger celebrations",
          body: "Coin Slots has a full set of sound effects: the lever, symbols clicking past, each reel thudding into place, coins counting up and a fanfare on every win. Wins come in five tiers (Win, Nice win, Big win, Mega win and Jackpot), and each rarer tier gets a longer fanfare, more coins and gems, faster lights and a bigger title. Big wins and up flash and shake the cabinet; Mega wins and jackpots add sparks, a second wave of coins and spinning light rays. When the first two reels match a paying symbol, the last reel holds on a little longer under a riser. That only depends on the two reels already showing, so the odds are unchanged.",
          points: [
            "Big wins, Mega wins and jackpots take over the machine with a giant title, the payout counting up and confetti. Tap to skip.",
            "Each reel that matches the ones before it lights up and chimes as it lands, and a light sweeps along the winning line.",
            "Two matching reels and a miss shows So close.",
            "Sound follows the machine’s sound button and SFX Volume.", "With animations off, the reels land instantly and the flashes, shakes and rays are skipped; sound still plays."],
          where: "Arcade → Coin Slots",
          link: { href: "/arcade/slots", label: "Open Coin Slots" },
        },
      ],
    },
  },
  {
    id: "2026-11-12-quality-of-life",
    date: "2026-11-12",
    title: "Quality-of-life update",
    intro: "An SFX Volume slider with louder sound effects, a collections dropdown, a separate sort for each To Do list, more room for tasks in entries and steadier profile badges.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "SFX Volume", text: "Set sound effects anywhere from muted to 100%. Every sound effect is also louder than before." },
      { kind: "new", feature: "Collections dropdown", text: "Switch collections from one dropdown in the top bar instead of a row of tabs." },
      { kind: "improved", feature: "Per-list sort", text: "Each To Do list remembers its own sort, so sorting one list no longer changes the others." },
      { kind: "improved", feature: "More room for tasks", text: "A more compact entry header lets notes and checklists start much higher on the page." },
      { kind: "fixed", feature: "Profile badges", text: "Selecting a profile badge shows just its name, so hovering badges no longer pushes the page around." },
    ],
    details: {
      new: [
        {
          title: "SFX Volume",
          body: "One level for every sound effect: Arcade games, interface sounds, Coin Slots, the Vault and Admin panel, and rare pull cutscenes. The slider plays a short preview while you drag it, and 0% mutes sound effects while leaving the Sound effects switch on. All sound effects are louder at 100% than they used to be.",
          where: "Settings → General → Notifications",
          link: { href: "/settings#sfx-volume-label-setting", label: "Open SFX Volume" },
        },
        {
          title: "Collections dropdown",
          body: "Choose Tabs (every collection in a row, as before) or Dropdown. The dropdown shows the current collection with its icon and colour and lists every collection in your saved order. Phones keep the bottom tab bar.",
          where: "Customization → Appearance → Library",
          link: { href: "/customization/appearance#collection-nav-label-setting", label: "Open the setting" },
        },
      ],
      improved: [
        {
          title: "Per-list sort",
          body: "The Sort menu applies only to the list you're viewing. Lists you haven't sorted use Custom order. Smart views such as My Day and Important keep their own sort.",
          where: "To Do → any list → Sort",
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Compact entry header",
          body: "The banner behind an entry is shorter on every screen size and the cover is a little smaller, so the first tasks of a checklist are visible without scrolling. Artwork, title, labels and progress are unchanged.",
          where: "Any entry workspace",
        },
      ],
      fixed: [
        {
          title: "Badge hover on profiles",
          body: "Hovering or selecting a profile badge now shows only its name. Longer descriptions used to resize the caption under the badges and push the page around, which made hovering very jumpy.",
          where: "Profile → Badges",
          link: { href: "/profile", label: "Open your profile" },
        },
      ],
    },
  },
  {
    id: "2026-11-10-tournaments-wagers",
    date: "2026-11-10",
    title: "Daily Tournaments and Wagers in the Arcade",
    intro: "The Arcade has two ways to compete: a free Daily Tournament on a rotating game, and Coin wagers where two players face off in a best-of-five.",
    icon: "trophy",
    highlights: [
      { kind: "new", feature: "Daily Tournament", text: "One game a day (UTC), rotating through Flutter, Snake, Fruit Slice and Tower Stacker. Free to enter; your best run counts, and the top ten win Coins, with exclusive flair for the podium." },
      { kind: "new", feature: "Wagers", text: "Stake 10 to 10,000,000 Coins on a best-of-five against another player, on any of the 12 minigames with the settings you choose. Both stakes are held until the match ends and the winner takes the pot." },
      { kind: "new", feature: "Custom rounds", text: "Build a match from up to five rounds and tune each one: Snake's mode, size, fruit and speed, Sudoku's size and difficulty, 2048's board and more. Puzzle and Sudoku rounds give both players the same puzzle." },
      { kind: "new", feature: "Tournament flair", text: "The Daybreak Cup and Podium badges and the Daily Champion title can only be won in Daily Tournaments." },
    ],
    details: {
      new: [
        {
          title: "Daily Tournament",
          body: "Each UTC day has one tournament on a set game and settings, shown in a week-long schedule. Join for free and play as often as you like; your best run that started and finished inside the day is your score, and equal scores rank by who set them first. Results are final a few minutes after midnight UTC and stay viewable for every past day.",
          points: [
            "1st: 300 Coins, the Daybreak Cup badge and the Daily Champion title",
            "2nd: 180 Coins and the Podium badge; 3rd: 120 Coins and the Podium badge",
            "4th to 10th: 40 Coins each",
            "Rewards need at least two ranked players and are claimed once on the tournament page",
          ],
          where: "Arcade → Daily Tournament",
          link: { href: "/arcade/tournaments", label: "Open Daily Tournament" },
        },
        {
          title: "Wagers",
          body: "Open a challenge with a stake and one to five games, or accept someone else's. Each round both players get one run of the round's game, and the first to three round wins takes both stakes. Open challenges can be cancelled for a refund and expire after 48 hours; accepted matches can't be cancelled. Rounds have 24 hours: a missing result loses the round by forfeit, two empty rounds in a row abandon the match with refunds, and a match still level after nine rounds is a draw with refunds.",
          points: [
            "Stakes from 10 to 10,000,000 Coins, set with a slider, quick presets or an exact amount",
            "Every minigame can be a round; pick a game tile, then choose its settings on the round card",
            "Zip, Patches, Tango and Queens rounds deal both players the same puzzle",
            "Sudoku rounds share one puzzle too: the faster solve wins, hints are off and the clock keeps running while paused",
            "Match pages show a live scoreboard, round-win pips and a round-by-round timeline",
          ],
          where: "Arcade → Wagers",
          link: { href: "/arcade/wagers", label: "Open Wagers" },
        },
      ],
    },
  },
  {
    id: "2026-11-10-vault-admin-colours",
    date: "2026-11-10",
    title: "New colours for the Vault and the Admin panel",
    intro: "The Vault and the Admin panel each offer six new colour variants: Purple, Blue, Orange, Yellow, Light Blue and Rose. Each keeps its own choice, saved to your account.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Vault colours", text: "Next to Dark and Crimson, the Vault's colour picker now offers Purple, Blue, Orange, Yellow, Light Blue and Rose, recolouring the 3D chamber, the console glass, the seal and the controls." },
      { kind: "new", feature: "Admin colours", text: "For admins, the Admin panel's header has a colour menu with Crimson and the same six variants, chosen separately from the Vault's." },
      { kind: "improved", feature: "Readable in every colour", text: "Error and status colours stay as they were, and buttons on the brighter Yellow and Light Blue use dark text." },
    ],
    details: {
      new: [
        {
          title: "Vault colour variants",
          body: "Pick a swatch in the Vault's header; its name shows next to the swatches. The 3D chamber, console glass, seal, buttons and panels switch to the colour, and so does the plain Vault when Special page designs are off. The status, code field and headline for rejected and locked codes keep their red warning. Your current Dark or Crimson choice stays selected until you change it.",
          where: "The Vault, colour picker in the header",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Admin panel colour variants",
          body: "Admins can open the colour menu in the Admin panel's header and choose Crimson, Purple, Blue, Orange, Yellow, Light Blue or Rose. The 3D scene, panels and dialogs follow it; with Special page designs off, the standard dashboard uses it as its accent colour. The choice is separate from the Vault's, and Crimson stays the default.",
          where: "Admin panel, colour menu in the header (admins only)",
        },
      ],
    },
  },
  {
    id: "2026-11-09-performance",
    date: "2026-11-09",
    title: "Faster loading and smoother visuals",
    intro: "Pages load faster, the Flashy Home stage does far less drawing work per frame, and the 3D scenes adapt to slower devices without giving up their look.",
    icon: "home",
    highlights: [
      { kind: "improved", feature: "Faster loading", text: "Pages download much less script (about a third less on Home), the featured image loads first, and on phones the greeting shows up right away instead of after the artwork." },
      { kind: "improved", feature: "Flashy Home", text: "The aurora, sparkles, glowing title and collection pills no longer redraw heavy blur effects every frame, and pointer parallax and card tilt touch only the pieces that move." },
      { kind: "fixed", feature: "Scrolling in Firefox", text: "Fading cards and headers measure the page once per frame instead of once per card, so scrolling long pages no longer stutters." },
      { kind: "improved", feature: "Smoother 3D scenes", text: "Vault, Admin, Version History and the profile pedestal lower their rendering resolution only while frames run slow, and return to full sharpness as soon as the device keeps up." },
      { kind: "new", feature: "Vault tilt on touch", text: "On touch screens, holding a finger on the Vault's glass now tilts the scene the way a mouse does." },
    ],
    details: {
      improved: [
        {
          title: "Faster page loads",
          body: "Home's selected featured image loads eagerly with high priority, while decorative backdrops stay lazy-loaded. The update log, the full icon catalog and unused validation translations are no longer downloaded with every page; the icon catalog now loads only when a collection icon picker or arrange list opens. On phones the Flashy Home skips its backdrop artwork wall, which was almost fully hidden behind the shading there, and the greeting no longer starts invisible, so it appears with the first paint. Signed-in pages also no longer keep the browser busy while artwork is still loading, and Try again on an error page now reloads the page's data. In Firefox the top bar no longer blurs the page behind it, which made scrolling heavier there.",
          where: "Every signed-in page, especially Home on phones",
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "Flashy Home performance",
          body: "The animated backdrop, sparkles and title glow now animate without repainting large blurred areas on every frame, and the greeting slides in without a heavy glow filter. The avatar ring spins without being redrawn, and the title shine pauses between sweeps. The pointer parallax updates only the artwork wall and fan, and only the card under the pointer tilts in 3D.",
          where: "Home with the Flashy style",
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "Adaptive 3D resolution",
          body: "The Vault, Admin, Version History and profile pedestal scenes watch their own frame times. When a device can't keep up they render at a slightly lower resolution, one step at a time, and step back up to full sharpness once frames are fast again. Fast devices never leave full quality, and oversized drawing buffers on very high-resolution screens are capped.",
          where: "Vault, Admin, Version History and profiles",
          link: { href: "/vault", label: "Open the Vault" },
        },
      ],
      new: [
        {
          title: "Vault tilt on touch screens",
          body: "Pressing and moving a finger on the Vault's glass tilts the scene like hovering with a mouse. Touches on buttons and fields behave as before.",
          where: "Vault on touch screens",
          link: { href: "/vault", label: "Open the Vault" },
        },
      ],
      fixed: [
        {
          title: "Scrolling in Firefox",
          body: "Browsers without scroll-driven animations, such as Firefox, animate fading cards and headers with a script. It now measures all of them first and only updates cards whose progress changed, instead of forcing a page layout for every card while scrolling.",
          where: "Home and collection pages in Firefox",
        },
      ],
    },
  },
  {
    id: "2026-11-08-home-favorited-task-pages",
    date: "2026-11-08",
    title: "Browse all favorited tasks from Home",
    intro: "The Favorited tab now pages through every open task you’ve starred.",
    icon: "tasks",
    highlights: [
      { kind: "improved", feature: "Favorited Tasks", text: "Browse all your open starred tasks in pages of eight, instead of seeing only the first few." },
    ],
    details: {
      improved: [
        {
          title: "Favorited task pages",
          body: "The Favorited tab under Upcoming tasks on Home now includes every open checklist task you’ve starred, with Previous and Next controls to move through pages of eight.",
          where: "Home → Upcoming tasks → Favorited",
          link: { href: "/", label: "Open Home" },
        },
      ],
    },
  },
  {
    id: "2026-11-07-guest-mode-quick-nav-sounds",
    date: "2026-11-07",
    title: "Guest mode, one-click navigation and more sound",
    intro: "Play the Arcade without an account, jump between the main areas in one click, and hear more of the app.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Guest mode", text: "Choose “Continue as guest” on the sign-in page to play the Arcade without an account. Everything else stays tied to an account." },
      { kind: "new", feature: "Area switcher", text: "Archive, To Do, Arcade and Shop now sit side by side in the top bar, one click away from anywhere." },
      { kind: "improved", feature: "Tools menu", text: "Tools now has Arcade, Library, Shop, Explore and Utilities sections, with Season Pass, Quests, Leaderboards, Quick Notes, Cases and more." },
      { kind: "improved", feature: "Account menu", text: "The account menu now links straight to Archive, To Do and Arcade; Index and Inventory moved to Tools → Library." },
      { kind: "new", feature: "Sound effects", text: "To Do, the Shop, case openings, the Season Pass, streaks and Arcade coin rewards now have their own sounds, with a single switch in Settings." },
    ],
    details: {
      new: [
        {
          title: "Guest mode",
          body: "The sign-in page has a “Continue as guest” button. Guests can play every Arcade game, earn coins and check the leaderboards. Collections, To Do, the Shop, the Season Pass, Inventory, achievements, the profile and Settings need an account; opening them explains why and offers to sign in or create one. A bar under the top bar shows you’re a guest. Guest progress isn’t moved to a new account and is discarded when you end the guest session.",
          where: "Sign-in page",
          link: { href: "/login", label: "Open the sign-in page" },
        },
        {
          title: "Area switcher",
          body: "The top bar shows Archive, To Do, Arcade and Shop as one row of buttons, with the current area highlighted and named. On wide screens every button shows its name.",
          where: "Top bar",
        },
        {
          title: "Sound effects",
          body: "Short, synthesized sounds now play across the app:",
          points: [
            "To Do: completing or reopening a task or step, and adding tasks.",
            "Shop: buying cosmetics, game cosmetics, cases and boosters, equipping cosmetics, activating boosters, and failed purchases.",
            "Case opening: the case cracking open, a tick for every item passing the marker, a landing sound pitched by rarity and a chime when rewards are claimed.",
            "Season Pass: claiming rewards and quests, a pop for each revealed reward (higher for rarer ones), unlocking Premium and buying tier skips.",
            "Streaks: the daily flame celebration and recovering a streak.",
            "Arcade: a coin chime when a run pays out.",
          ],
          where: "Settings → General → Sound effects",
          link: { href: "/settings#notifications", label: "Open sound settings" },
        },
      ],
      improved: [
        {
          title: "Tools menu",
          body: "The Tools part of the account menu is now grouped into Arcade (Season Pass, Quests, Leaderboards, Achievements), Library (Quick Notes, Index, Inventory), Shop (Cosmetics, Cases, Boosters), Explore (Tour, Version History, What’s New) and Utilities (Lab, Vault).",
          where: "Account menu → Tools",
        },
        {
          title: "Account menu shortcuts",
          body: "The account menu lists Archive, To Do and Arcade right under My Profile. Index and Inventory are still one step away in Tools → Library.",
          where: "Account menu",
        },
        {
          title: "One sound switch",
          body: "Settings has a Sound effects switch. It is the same setting as the sound button inside Arcade games, so muting one mutes both.",
          where: "Settings → General",
          link: { href: "/settings#notifications", label: "Open Settings" },
        },
      ],
    },
  },
  {
    id: "2026-11-07-season-pass-polish-streak-fix",
    date: "2026-11-07",
    title: "Clearer Season Pass, sturdier streak flame, nicer scrollbars",
    intro: "The Season Pass track is easier to read, the daily streak celebration no longer goes missing, and scrollbars match your theme.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Season Pass", text: "Claiming rewards now pops each one onto the screen with a burst in its rarity colour, rarest first." },
      { kind: "improved", feature: "Season Pass", text: "Bigger reward cards with items standing on a glowing pedestal that lift out of the card on hover. Ready, claimed, locked and Premium rewards each have their own badge, your current tier is highlighted and the track can jump to your first unclaimed reward." },
      { kind: "fixed", feature: "Streak celebration", text: "The flame now reliably plays after your first finished game of the day, even if the connection hiccups, and shows the right count." },
      { kind: "improved", feature: "Scrollbars", text: "Slim, rounded scrollbars in your theme's colours that brighten on hover. Touch screens keep their usual scrolling." },
    ],
    details: {
      new: [
        {
          title: "Reward reveal",
          body: "When you claim Season Pass rewards, each one pops onto the screen with a burst and sparks in its rarity colour, rarest first, along with any coins for items you already owned. A button takes you straight to your Inventory. With reduced motion the rewards simply appear.",
          where: "Season Pass",
          link: { href: "/arcade/season", label: "Open the Season Pass" },
        },
      ],
      improved: [
        {
          title: "Season Pass track",
          body: "Reward cards are larger, with items on a glowing pedestal instead of shrunk into a box; they lift out of the card on hover, and ready rewards gently float. The pass shows how much XP is left to the next tier, a key for reward states, a highlighted column for your current tier and a shortcut to the first reward you can claim. The arrows dim at either end of the track. Prices, rewards, progress and claiming work exactly as before.",
          where: "Season Pass",
          link: { href: "/arcade/season", label: "Open the Season Pass" },
        },
        {
          title: "Scrollbars",
          body: "Scrollbars across Amethyst use a slim thumb tinted by your theme, light or dark, and turn to your accent colour while you drag. Firefox uses the same colours on its own scrollbar, and phones and tablets keep their native ones.",
        },
      ],
      fixed: [
        {
          title: "Daily streak celebration",
          body: "If the streak was still loading or a request briefly failed, the celebration could be used up without ever showing. It now waits for the streak, retries briefly and appears once, after your first finished game of the UTC day, with the updated count. With reduced motion it fades in and the new number is highlighted in colour instead of popping.",
          where: "Any Arcade game",
          link: { href: "/arcade", label: "Go to the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-07-lab-redesign",
    date: "2026-11-07",
    title: "The Lab gets a new look",
    intro: "The Lab now looks like its own simple website: clean white pages with blue accents and a workbench for every experiment.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "Experiment index", text: "The Lab opens straight onto numbered experiment cards with search." },
      { kind: "improved", feature: "Workbench", text: "Each experiment has a side list of all experiments, an Easy mode switch, Reset and Exit, plus Previous and Next links." },
      { kind: "new", feature: "Little celebrations", text: "Catching the Shy Button, finishing a cancellation, beating the Password Gauntlet or pushing the volume to the top sets off a short burst, and shredding a password scatters its letters." },
      { kind: "new", feature: "More things to cancel", text: "Cancel Anything now has eight made-up subscriptions, each with its own flow: hold music, a sad ghost, double-negative checkboxes, quizzes and ever-better duck offers. The Mystery Box takes a full 22 steps to escape." },
    ],
    details: {
      improved: [
        {
          title: "A redesigned Lab",
          body: "Every experiment works exactly as before and still never touches your account, settings or coins. Effects are short, never block what you're doing, and are skipped when reduced motion is on.",
          where: "Menu → Utilities → The Lab",
          link: { href: "/lab", label: "Visit the Lab" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-site-refresh",
    date: "2026-11-06",
    title: "A fresh look across Amethyst",
    intro: "The card style from the Inventory and the case shop now runs through the whole app.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "Page headers", text: "Pages open with a glowing icon and title." },
      { kind: "improved", feature: "Settings and Customization", text: "Each settings group sits in its own card, and choices, themes and frames are picked from cards that lift and glow." },
      { kind: "improved", feature: "Shop, Arcade and Leaderboards", text: "Shop departments, game shops, the Arcade hub, leaderboards and the Season Pass use the new cards, tabs and badges." },
      { kind: "improved", feature: "Collections, Notes, Lab and What’s new", text: "Collection cards, notes, experiments and update notes share the same style." },
    ],
    details: {
      improved: [
        {
          title: "One visual style everywhere",
          body: "Cards, panels, tabs, badges and empty states now use the same style as the Inventory: soft tinted glows, cards that lift on hover, and segmented tabs. Nothing moved and every feature works as before. Games, the Trophy Room, Home and To Do keep their own looks.",
          link: { href: "/settings", label: "Open Settings" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-minigame-shops",
    date: "2026-11-06",
    title: "Shops for six more Arcade games",
    intro: "Gem Chase, Space Blaster, Zip, Patches, Tango and Queens now have their own cosmetic shops. Every item is visual only.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Six new game shops", text: "Buy and equip skins, boards, symbols and effects with coins, and preview each one live before you buy." },
      { kind: "new", feature: "Art styles", text: "Redraw Gem Chase as Pixel, Cartoon, Paper Cut or Wireframe art, Space Blaster as Pixel, Retro CRT, Comic Book or Hyperglow, and Zip, Patches, Tango and Queens as Pixel, Sketchbook, Soft Clay or Frosted Glass." },
      { kind: "new", feature: "Solve celebrations", text: "Zip, Patches, Tango and Queens can play confetti, petals, stars, ripples, hearts, bubbles, fireworks or snowfall when you solve a puzzle." },
      { kind: "improved", feature: "Game shop design", text: "Every game shop now matches the Inventory: category cards show how many items you own, and item cards lift and glow like inventory tiles." },
    ],
    details: {
      new: [
        {
          title: "Gem Chase and Space Blaster shops",
          body: "Gem Chase sells gem skins, maze materials, collection effects, shade palettes and four art styles (Pixel, Cartoon, Paper Cut and Wireframe) that redraw the whole maze. Space Blaster sells ship hulls, engine trails, laser effects, sector and boss looks, and four art styles (Pixel, Retro CRT, Comic Book and Hyperglow). Hitboxes, speeds, scared shades, power-up colors and the boss's enraged red don't change.",
          where: "Arcade → Gem Chase / Space Blaster → Shop",
          link: { href: "/arcade/gem-chase/shop", label: "Open the Gem Chase shop" },
        },
        {
          title: "Zip, Patches, Tango and Queens shops",
          body: "Zip sells path colors, board surfaces, checkpoint markers and completion effects. Patches sells patch fills, paper, clue badges and placement effects. Tango sells symbol pairs, board themes, placement effects and completion effects. Queens sells crowns, region colors, board frames and placement effects. All four also sell the same four art styles (Pixel, Sketchbook, Soft Clay and Frosted Glass), which reshape the board, cells and pieces while keeping your other colors. Clues, regions and rules don't change, and every look keeps strong contrast.",
          where: "Arcade → Zip / Patches / Tango / Queens → Shop",
          link: { href: "/arcade/zip/shop", label: "Open the Zip shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-queens-patches-polish",
    date: "2026-11-06",
    title: "Queens and Patches get a makeover",
    intro: "Queens now has golden crowns and drag-to-erase, and Patches looks like a stitched quilt with live size previews.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Drag to erase in Queens", text: "Start a drag on a × to wipe every mark you sweep over." },
      { kind: "improved", feature: "Patches previews", text: "While you draw, a size label appears and the outline turns green when the patch fits its clue." },
    ],
    details: {
      new: [
        {
          title: "Drag to erase marks in Queens",
          body: "Dragging from an empty cell still marks × across the board. Dragging from a × now clears every × it passes over instead.",
          where: "Arcade → Queens",
          link: { href: "/arcade/queens", label: "Play Queens" },
        },
      ],
      improved: [
        {
          title: "Queens looks and feels better",
          body: "Crowns are gold and drop into place with a rising chime as you place more of them. A row of crowns under the board counts your progress. Clashing crowns turn red after a short pause instead of right away. Solving sends a shimmer across the board while the crowns bounce.",
          where: "Arcade → Queens",
          link: { href: "/arcade/queens", label: "Play Queens" },
        },
        {
          title: "Patches looks and feels better",
          body: "Patches look like stitched fabric and pop into place, while wrong patches shake. Shape icons on clues are larger and easier to read. While you draw, a size label shows the patch's dimensions, and the outline turns green with a soft tick when the patch fits a clue. A bar under the board fills as you cover the grid, and solving makes every patch bounce in turn.",
          where: "Arcade → Patches",
          link: { href: "/arcade/patches", label: "Play Patches" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-puzzle-hints",
    date: "2026-11-06",
    title: "Hints for Zip, Tango, Queens and Patches",
    intro: "Stuck on a puzzle? Each logic puzzle now has a Hint button that shows you the next step.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Puzzle hints", text: "Tap Hint to fix a mistake or reveal one more correct step. Each hint adds 15 seconds to your time." },
    ],
    details: {
      new: [
        {
          title: "Puzzle hints",
          body: "Hint fixes a mistake first if you've made one, otherwise it reveals a correct step. In Zip it extends your path by up to three cells. In Tango it fills one sun or moon, in Queens it places one crown, and in Patches it draws one patch. The changed cell or patch glows, and each hint adds 15 seconds to your time, so hint-free solves still score highest. The result shows how many hints you used.",
          where: "Arcade → Zip, Tango, Queens or Patches",
          link: { href: "/arcade/zip", label: "Try Zip" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-tango-polish",
    date: "2026-11-06",
    title: "Tango glows up, and puzzle grids stay square",
    intro: "Tango feels livelier to play, and the Tango, Queens and Patches boards no longer stretch or shift as you fill them in.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Tango feel", text: "Suns spin in, moons swing in, cells take on warm or cool tints, and finishing a correct row or column lights it up with a chime." },
      { kind: "fixed", feature: "Square grids", text: "Tiles in Tango, Queens and Patches are now always square and stay put while you play." },
    ],
    details: {
      improved: [
        {
          title: "A more satisfying Tango",
          body: "Placing a sun or moon now pops it in with its own sound, and its cell takes on a soft sun or moon tint. Completing a valid row or column flashes it with a rising chime. A rule break now waits until you pause before it buzzes, shakes the tile and turns the broken signs red, so quickly tapping through sun and moon stays quiet. Hovering an empty cell previews a faint sun, and a bar under the board fills as you go. Solving sends a wave across the grid. The = and × signs are easier to read, and animations follow your motion setting.",
          where: "Arcade → Tango",
          link: { href: "/arcade/tango", label: "Play Tango" },
        },
      ],
      fixed: [
        {
          title: "Uneven puzzle tiles",
          body: "Rows in Tango, Queens and Patches could grow or shrink depending on what was in them, so tiles weren't square and the board shifted as you played. Patches could also draw your rectangles slightly off the grid. Every row is now the same height.",
        },
      ],
    },
  },
  {
    id: "2026-11-06-zip-difficulties",
    date: "2026-11-06",
    title: "Zip difficulties and a juicier trail",
    intro: "Zip now has four practice difficulties, each with its own best score and leaderboard, and drawing the path feels a lot more rewarding.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Zip difficulties", text: "Easy (5×5), Medium (6×6), Hard (7×7) and Expert (8×8) practice puzzles, with fewer numbers the harder you go." },
      { kind: "improved", feature: "Zip feel", text: "A color-shifting trail, a glowing path head, numbers that pop when you reach them, a progress bar and a wave of light when you solve it." },
      { kind: "fixed", feature: "No more page jump", text: "Finishing a puzzle in Zip, Patches, Tango or Queens no longer scrolls the page to the bottom." },
    ],
    details: {
      new: [
        {
          title: "Zip difficulties",
          body: "Pick Easy, Medium, Hard or Expert above the board in Practice. Bigger boards start with fewer numbers, so you'll lean on walls and logic more. Each difficulty keeps its own best score and leaderboard; Medium keeps your existing records. The Daily puzzle is unchanged.",
          where: "Arcade → Zip",
          link: { href: "/arcade/zip", label: "Play Zip" },
        },
      ],
      improved: [
        {
          title: "A more satisfying Zip",
          body: "The trail now shifts from orange to pink as it grows, cells fill with its color, and the end of your path pulses. Reaching a number pops it with a rising chime, a bar below the board fills as you cover cells, and solving sends a wave of light along your path. Animations follow your motion setting. New puzzles also generate faster.",
        },
      ],
      fixed: [
        {
          title: "Page jumping after a game",
          body: "Finishing a Zip, Patches, Tango or Queens puzzle used to jump the page down to the result. The page now stays put. The same fix applies to pause and upgrade screens in Gem Chase and Space Blaster.",
        },
      ],
    },
  },
  {
    id: "2026-11-06-gem-chase-polish",
    date: "2026-11-06",
    title: "Gem Chase gets some sparkle",
    intro: "Gem Chase looks more like a crystal maze now, with glowing walls, twinkling glimmers and more lively shades.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Gem Chase visuals", text: "Glowing maze walls, twinkling glimmers, spinning prisms, a faceted Gem with a sparkle trail and glowing shades." },
      { kind: "improved", feature: "Prism timer", text: "A bar under the score shows how long the shades stay scared, and flashes when it's about to run out." },
    ],
    details: {
      improved: [
        {
          title: "A more detailed Gem Chase",
          body: "The maze walls glow and flash when you clear a board. Glimmers twinkle, prisms spin with a halo, and the Gem leaves a sparkle trail. Shades are shaded and glow, and look scared with a wobbly mouth when a prism is active. Collecting, catching shades and getting caught all burst into sparks. A timer bar under the score shows how long a prism lasts. Particles and flashes follow your motion setting.",
          where: "Arcade → Gem Chase",
          link: { href: "/arcade/gem-chase", label: "Play Gem Chase" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-space-blaster-roguelite",
    date: "2026-11-06",
    title: "Space Blaster, rebuilt as a roguelite",
    intro: "Space Blaster now runs in waves: clear one, pick an upgrade and take on a tougher wave, with a Mothership boss every fifth. It also looks brand new.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Upgrades", text: "After every wave, choose one of three: faster fire, more lasers at once, harder hits, piercing, missiles, drones, shields and more." },
      { kind: "new", feature: "Tougher waves and bosses", text: "Enemies gain armor and numbers each wave, new enemy types join, and a Mothership attacks every fifth wave." },
      { kind: "improved", feature: "Hull", text: "Your ship takes three hits instead of one, with repairs and overdrive pickups along the way." },
      { kind: "improved", feature: "Visuals", text: "A new ship, glowing lasers, nebula backdrop, shaded rocks, explosions and screen shake (which follows your motion setting)." },
    ],
    details: {
      new: [
        {
          title: "Roguelite runs",
          body: "Each wave has a set amount of enemies to clear. When it's cleared you get a bonus (more if you took no damage) and choose one of three upgrades with a click or the 1, 2 and 3 keys. Upgrades stack, so a run builds up as it goes: Rapid Cyclers, Extra Laser (up to five at once), Focused Beams, Piercing Rounds, Afterburners, Reinforced Hull, Deflector shield, Seeker Missiles and Wingman Drones. Field Repair shows up when you're damaged.",
          where: "Arcade → Space Blaster",
          link: { href: "/arcade/space-blaster", label: "Play Space Blaster" },
        },
        {
          title: "Enemies and bosses",
          body: "Enemies get tougher every wave and come in larger numbers. Raiders start shooting back from wave 2, divers lock on and dash at you from wave 3, armored gunships fire spreads from wave 4, and molten rocks appear from wave 6. Every fifth wave a Mothership arrives with rings, aimed volleys, spirals and reinforcements, and it gets angrier at half health.",
        },
      ],
      improved: [
        {
          title: "A better-looking, fairer game",
          body: "Your hull takes three hits, with a short safety window after each one. Destroyed enemies can drop repairs and Overdrive (faster fire for a few seconds). The game has a new look throughout: ship, enemies, lasers, explosions, a scrolling nebula and a boss health bar. Screen shake and particles follow your motion setting.",
        },
      ],
    },
  },
  {
    id: "2026-11-06-other-settings-cutscene-archive",
    date: "2026-11-06",
    title: "Replay every cutscene version",
    intro: "A new Other tab in Settings keeps older versions of replaced features, starting with every version of the rare pull cutscenes.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Other settings", text: "A home for older versions of things that have since been replaced." },
      { kind: "new", feature: "Cutscene archive", text: "Play all three versions of the rare pull cutscenes for any rarity: the first burst, the crystal shatter and today's unique scenes." },
    ],
    details: {
      new: [
        {
          title: "Cutscene archive",
          body: "Pick a version and a rarity to play that scene full screen. Version 1 is the original burst of rays, rings and a vortex, Version 2 the crystal that every rarity shared, and Version 3 the current unique scenes with sound. Previews give you nothing and can be skipped like any cutscene. They need motion turned on.",
          where: "Settings → Other",
          link: { href: "/settings/other", label: "Open Other" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-six-new-minigames",
    date: "2026-11-06",
    title: "Six new Arcade games",
    intro: "Two action games and four logic puzzles join the Arcade: Gem Chase, Space Blaster, Zip, Patches, Tango and Queens.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Gem Chase", text: "Collect every glimmer in a crystal maze while four shades hunt you; prisms turn the tables." },
      { kind: "new", feature: "Space Blaster", text: "Dodge and shoot rocks and raiders, grab power-ups, and survive ever tougher waves. One hit ends the run." },
      { kind: "new", feature: "Zip, Patches, Tango and Queens", text: "Generated logic puzzles with live rule feedback, undo, a practice mode and a shared daily puzzle." },
      { kind: "new", feature: "Records and coins", text: "All six keep personal bests, count toward Arcade streaks, appear on the leaderboards and pay coins like the other games." },
    ],
    details: {
      new: [
        {
          title: "Gem Chase",
          body: "Guide the Gem through a maze with the arrow keys, WASD or swipes. Glimmers score 10 and prisms 50; a prism makes the four shades flee for a few seconds, and catching them scores 200, 400, 800 and 1,600. Clear a maze for a bonus and move to the next board, where the shades get faster. You have three lives and earn an extra one at 10,000 points.",
          where: "Arcade → Gem Chase",
          link: { href: "/arcade/gem-chase", label: "Play Gem Chase" },
        },
        {
          title: "Space Blaster",
          body: "Your ship fires on its own; move it with the arrow keys, WASD or by dragging. Big rocks split into smaller ones, and raiders weave across the screen and later shoot back. Power-ups give rapid fire, a spread shot or thrusters for 10 seconds. A new wave arrives every 30 seconds, and one hit ends the run.",
          where: "Arcade → Space Blaster",
          link: { href: "/arcade/space-blaster", label: "Play Space Blaster" },
        },
        {
          title: "Zip",
          body: "Draw one path from 1 through every number in order, filling every cell without crossing walls. Wrong moves flash, and you can undo or reset.",
          where: "Arcade → Zip",
          link: { href: "/arcade/zip", label: "Play Zip" },
        },
        {
          title: "Patches",
          body: "Split the grid into rectangles by dragging. Each rectangle holds exactly one clue, which gives its size and shape (square, wide, tall or any). Patches that don't fit are striped.",
          where: "Arcade → Patches",
          link: { href: "/arcade/patches", label: "Play Patches" },
        },
        {
          title: "Tango",
          body: "Fill the grid with suns and moons: each row and column holds equal numbers of both, no three alike sit in a line, = joins matching cells and × joins opposite ones. Broken rules are highlighted.",
          where: "Arcade → Tango",
          link: { href: "/arcade/tango", label: "Play Tango" },
        },
        {
          title: "Queens",
          body: "Place one crown in every row, column and colored region, with no two crowns touching, not even diagonally. Tap to mark × or place a crown, or drag to mark several cells; conflicting crowns are highlighted.",
          where: "Arcade → Queens",
          link: { href: "/arcade/queens", label: "Play Queens" },
        },
        {
          title: "Daily puzzles, records and coins",
          body: "Zip, Patches, Tango and Queens each have a Practice mode with endless new puzzles and a Daily puzzle that is the same for everyone. The clock starts on your first move and a faster solve scores more. All six games save personal bests, count toward Arcade streaks, rank on the leaderboards and pay coins within the usual daily limit.",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-rarities-and-rare-pulls",
    date: "2026-11-06",
    title: "New rarities and rare pull cutscenes",
    intro: "Three rarities above Secret, much stronger luck for the rarest tiers, cheaper 10-case Luck Boosters, and a full-screen cutscene when you pull something Secret or rarer.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Prismatic, Exalted and Amethyst", text: "Three new rarities above Secret, each with a case-exclusive banner and title in the Release Case. Amethyst is extremely rare." },
      { kind: "new", feature: "Rare pull cutscenes", text: "Secret and higher pulls play a skippable scene, and every rarity has its own: a decryption lock, a rainbow prism, a golden ascension and a shattering crystal, each with its own soundtrack. Pick which rarities play it in Settings." },
      { kind: "improved", feature: "Luck Boosters", text: "Each booster now covers 10 case openings at about a tenth of the old price, and luck matters most for the rarest tiers." },
      { kind: "improved", feature: "Shop and Inventory", text: "A cleaner Shop landing with three big sections and new Inventory tabs." },
    ],
    details: {
      new: [
        {
          title: "Three rarities above Secret",
          body: "Prismatic, Exalted and Amethyst sit above Secret. The Release Case now holds a case-exclusive banner theme and profile title for each; they can't be bought in the Shop. Duplicates refund 85%, 95% and 100% of the case price.",
          where: "Shop → Cases",
          link: { href: "/shop/cases", label: "Open Cases" },
        },
        {
          title: "Rare pull cutscenes",
          body: "When an opening lands on a Secret or rarer item, a full-screen scene plays before the reward, and each rarity has its own. Secret decrypts a lock: glyphs rain down, cipher rings snap into place and an eye opens and blows them apart. Prismatic sends white light through a spinning prism that fans into rainbows and then shatters into a turning kaleidoscope with aurora ribbons. Exalted lowers a heaven beam onto a rune circle, forms a halo and unfurls golden wings as feathers drift down. Amethyst pulls light out of a black hole into a crystal that cracks and shatters into shards and shockwaves. The rarity name then slams in letter by letter. Every scene has its own synthesized sound (data chatter and lock clicks, glass pings and a shatter, a choir swell with bells, a heartbeat and a double shockwave) that follows the Arcade sound switch and fades out when you skip. Skip any scene with the Skip button, a click, or Esc. Scenes don't play when motion is off.",
          where: "Settings → General → Notifications",
          link: { href: "/settings", label: "Choose rarities" },
        },
      ],
      improved: [
        {
          title: "Luck Boosters",
          body: "A booster now boosts 10 case openings and costs 1,000 (2x), 5,000 (5x) or 20,000 (10x) Coins. Luck now grows with rarity: Uncommon gains the least, Secret and above gain the most, so a 10x booster makes Secret about 30 times and Amethyst about 180 times as likely. Boosters never guarantee a reward.",
          points: [
            "The Boosters page shows the boosters first, then an odds chart for each luck level; details sit in info tooltips instead of on the cards.",
          ],
          where: "Shop → Luck Boosters",
          link: { href: "/shop/boosters", label: "Open Luck Boosters" },
        },
        {
          title: "Shop and Inventory",
          body: "The Shop landing shows Cosmetics, Cases and Luck Boosters as three large tiles with less text, and the Inventory tabs became a full-width switch with a sliding highlight.",
          link: { href: "/shop", label: "Open the Shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-season-pass-and-quests",
    date: "2026-11-06",
    title: "Season Pass and Quests",
    intro: "Arcade quests now earn Season XP and Coins, and Season XP climbs a 30-tier reward track of cosmetics, with an optional Premium track and tier skips bought with Coins.",
    icon: "trophy",
    highlights: [
      { kind: "new", feature: "Quests", text: "Three daily quests (reset at 00:00 UTC), three weekly quests (reset Monday 00:00 UTC) and longer season quests, all tracked from your finished Arcade runs." },
      { kind: "new", feature: "Season 1: First Light", text: "A sideways reward track of 30 tiers, each with a free reward and a Premium cosmetic; claim rewards and skip tiers right on the track. Earned rewards never expire." },
      { kind: "new", feature: "Premium and tier skips", text: "Upgrade to Premium for 2,500 Coins (retroactive for tiers you've reached, with a celebration to match) or skip tiers for 150 Coins each." },
      { kind: "new", feature: "In the top bar", text: "Open the Season Pass from its button in the top bar; Quests are a tab inside it." },
    ],
    details: {
      new: [
        {
          title: "Quests",
          body: "Quests ask you to finish runs, reach a score in a specific game, play several different games, or play on several different days. Progress updates from your finished runs, and a completed quest is claimed for Season XP and Coins.",
          points: [
            "Daily quests reset every day at 00:00 UTC; weekly quests every Monday at 00:00 UTC; season quests last until the season ends.",
            "Runs that earn Coins count, and so do runs after you've reached the daily Coin limit.",
            "Completed quests stay claimable after they reset, and each quest can only be claimed once.",
          ],
          where: "Top bar → Season Pass → Quests",
          link: { href: "/arcade/season?tab=quests", label: "Open Quests" },
        },
        {
          title: "Season Pass",
          body: "Season 1: First Light has 30 tiers of 1,200 Season XP each, laid out as one sideways track: Premium rewards above, free rewards below (cosmetics at key tiers, Coins in between). Ready rewards glow; select one, or Claim on the pass, to collect everything you've reached. Items you already own pay half their value in Coins instead.",
          where: "Top bar → Season Pass",
          link: { href: "/arcade/season", label: "Open the Season Pass" },
        },
        {
          title: "Premium and tier skips",
          body: "Premium costs 2,500 Coins and unlocks the Premium reward on every tier, including tiers you've already reached, with a full-screen unlock celebration (calm with reduced motion). Tier skips cost 150 Coins per tier; select an upcoming tier on the track to skip straight to it. Both show the exact cost and your balance before you confirm and are only charged once. Rewards are cosmetic only.",
        },
      ],
    },
  },
  {
    id: "2026-11-06-luck-boosters",
    date: "2026-11-06",
    title: "Luck Boosters",
    intro: "Buy 2x, 5x and 10x Luck Boosters with Coins in the Shop, activate them from your Inventory, and your next case openings roll rarer rarities more often.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Boosters in the Shop", text: "A Boosters section sells 2x, 5x and 10x Luck charges for Coins, with the exact odds effect shown before you buy." },
      { kind: "new", feature: "Boosters in the Inventory", text: "Activate any number of owned charges; each charge boosts one case opening, across every case type." },
      { kind: "new", feature: "Stacking luck", text: "Active tiers add up (2x + 5x = 7x, up to 17x), and the boosted odds show on each case and before you open." },
      { kind: "new", feature: "Lucky reveals", text: "Boosted openings get a soft four-leaf-clover backdrop in the booster's color." },
    ],
    details: {
      new: [
        {
          title: "Buying boosters",
          body: "The Shop has a Boosters section next to Cosmetics and Cases. Each booster charge costs Coins and boosts one case opening. The confirmation shows the quantity, total cost, your balance before and after, and how many boosted openings you get.",
          where: "Shop → Boosters",
          link: { href: "/shop/boosters", label: "Open Boosters" },
        },
        {
          title: "How luck works",
          body: "Common keeps its weight and every rarer rarity's weight is multiplied by your luck; chances are then recalculated and split evenly between each rarity's items. Luck improves rarity chances but never guarantees a specific reward or rarity.",
          points: [
            "Active tiers stack additively: 2x + 5x is 7x, and all three tiers together give the 17x maximum.",
            "Activating more charges of an active tier adds boosted openings instead of raising luck.",
            "Each opened case uses one charge from every active tier; charges are only used when results are saved, never twice on a retry.",
            "Duplicate refunds, secure rolls and the exact odds lists work exactly as before.",
          ],
        },
        {
          title: "Activating boosters",
          body: "A Boosters tab in the Inventory shows owned and active charges per tier, your total luck and remaining boosted openings. Activate any number of owned charges; they apply to your next case openings of any case type.",
          where: "Inventory → Boosters",
          link: { href: "/inventory?tab=boosters", label: "Open Inventory Boosters" },
        },
        {
          title: "Boosted odds and reveals",
          body: "While luck is active, case pages and the opening dialog show boosted chances for every rarity and item next to the base chances. Boosted reveals get a subtle four-leaf-clover backdrop and a luck badge in the tier's color: green for 2x, blue for 5x, gold for 10x, with stacked totals in the highest tier's color. Reduced motion stops the drifting clovers.",
        },
      ],
    },
  },
  {
    id: "2026-11-06-shop-and-case-refunds",
    date: "2026-11-06",
    title: "The Shop and case refunds",
    intro: "The Shop is now its own space for cosmetics and cases, duplicate case rewards refund Coins, and the Inventory splits Items and Cases into tabs.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Shop", text: "A separate Shop space on Home with Cosmetics and Cases sections, apart from the Arcade games." },
      { kind: "new", feature: "Duplicate refunds", text: "A case reward you already own refunds 5% to 75% of the price you paid for that case, depending on its rarity." },
      { kind: "improved", feature: "Inventory tabs", text: "Items and Cases have their own tabs, each with a count." },
      { kind: "improved", feature: "Bigger purchases", text: "Buy up to 1,000 cases at once." },
    ],
    details: {
      new: [
        {
          title: "The Shop",
          body: "Spending Coins has moved out of the Arcade into its own Shop, listed on Home next to the Archive, To-do and Arcade. Shop home shows your balance and leads to Cosmetics (the cosmetics shop and every game shop) and Cases. The Arcade now focuses on games and earning Coins. Old Arcade shop and Lootboxes links open the matching Shop page.",
          where: "Home → Shop",
          link: { href: "/shop", label: "Open the Shop" },
        },
        {
          title: "Duplicate refunds",
          body: "When a case gives a cosmetic you already own (or already won in an unclaimed opening), you get Coins back instead: a share of the price you actually paid for that case, rounded down. The rates are listed on each case in the Shop and before you open. Each reward shows its refund, and the summary shows the total refunded. Refunds are credited once, when rewards are claimed, and never exceed what the case cost.",
          points: ["Common 5%, Uncommon 10%, Epic 20%, Legendary 35%, Mythic 50%, Secret 75%.", "Cases keep the price you paid, so a later price change doesn’t change their refunds."],
          where: "Shop → Cases",
          link: { href: "/shop/cases", label: "See the refund rates" },
        },
      ],
      improved: [
        {
          title: "Inventory tabs",
          body: "The Inventory has an Items tab (with search, filters, sorting and item details) and a Cases tab (owned cases, opening and saved rewards waiting to be revealed). Each tab shows a count and has its own address, so links from the Shop open the Cases tab directly.",
          where: "Inventory → Items or Cases",
          link: { href: "/inventory?tab=cases", label: "Open your cases" },
        },
        {
          title: "Up to 1,000 cases per purchase",
          body: "The case quantity now goes up to 1,000, with a ×100 shortcut. The total and your balance after are still confirmed before anything is charged, and a retried purchase is never charged twice.",
          where: "Shop → Cases",
          link: { href: "/shop/cases", label: "Buy cases" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-index",
    date: "2026-11-06",
    title: "The Index",
    intro: "A collection guide listing every item in Amethyst, which ones you own, and how to get the rest.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Index", text: "Browse every frame, avatar decoration, banner theme, profile frame, badge, title and game cosmetic, owned or not, with your collected count." },
      { kind: "new", feature: "Find what’s missing", text: "Filter by owned or missing, item type, game and rarity, or search by name." },
      { kind: "new", feature: "How to get it", text: "Open any item to see its shop price, achievement, Lootbox case odds or Vault origin, with a link to each." },
    ],
    details: {
      new: [{
        title: "The Index",
        body: "The Index lists every collectible item, including ones you don’t own yet. Each type shows how many you’ve collected, and missing items are marked Missing with slightly quieter artwork, but all their details stay visible. Select any item for its artwork, type, description and rarity, plus every current way to get it: the shop and price, the achievement that awards it, or the Lootbox cases it drops from with its exact chance. Secret Vault items say they come from secret codes, since active codes aren’t announced, and anything that can’t currently be obtained says so.",
        where: "Account menu → Index, or the Index button in the Inventory",
        link: { href: "/collection-index", label: "Open the Index" },
      }],
    },
  },
  {
    id: "2026-11-06-lootboxes",
    date: "2026-11-06",
    title: "Lootboxes",
    intro: "Buy cases with Coins, open them in your Inventory and win cosmetics, with every reward’s exact odds shown up front.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Lootboxes shop", text: "Buy Release Cases with Coins in any quantity, with the total and your balance after shown before you confirm." },
      { kind: "new", feature: "Case opening", text: "Open cases from your Inventory, one to ten at a time, with a rolling reel and a showcase of every reward. Larger amounts run in batches you can stop." },
      { kind: "new", feature: "Rarities", text: "Every cosmetic now has a rarity: Common, Uncommon, Epic, Legendary, Mythic or Secret, shown in the Inventory and the Lootboxes shop." },
    ],
    details: {
      new: [
        {
          title: "The Lootboxes shop",
          body: "The Lootboxes shop lists every case on sale with its price, the rewards it can give and their exact chances. The Release Case costs 150 Coins and contains frames, avatar decorations, banner themes, profile frames, badges, titles and game cosmetics. Choose a quantity, check the total, and confirm; Coins are taken once, even if you retry after a connection problem. Cases are bought with Coins only.",
          points: [
            "Odds per rarity for the Release Case: Common 45%, Uncommon 30%, Epic 17%, Legendary 6%, Mythic 1.5%, Secret 0.5%.",
            "Each item in a rarity has an equal share of that rarity’s chance, and every item’s chance is listed.",
            "Secret items stay hidden in the list until you own them.",
          ],
          where: "Shop → Cases",
          link: { href: "/shop/cases", label: "Open the Lootboxes shop" },
        },
        {
          title: "Opening cases",
          body: "Cases you own appear at the top of your Inventory. Pick 1, 3, 5, 10 or a custom amount up to what you own. Each batch of up to ten is rolled and saved the moment it opens, then a reel lands on each reward. Skip the reel to go straight to the rewards, step through them with Previous and Next, or skip the showcase and claim them all. Amounts above ten open in batches one after another with the remaining count shown, and you can stop before the next batch starts. If you leave or lose your connection, opened rewards are kept and waiting in your Inventory to be revealed and claimed. With reduced motion, rewards are shown without the rolling reel.",
          where: "Inventory → Cases",
          link: { href: "/inventory", label: "Open Inventory" },
        },
        {
          title: "Rarities and duplicates",
          body: "Every cosmetic has one of six rarities, each with its own color in the Lootboxes shop, the case opening and the Inventory. Cosmetics are owned once: a reward you already own is marked “Already owned” and doesn’t add a second copy or anything else.",
        },
      ],
    },
  },
  {
    id: "2026-11-06-inventory",
    date: "2026-11-06",
    title: "Your Inventory",
    intro: "One place to see every item you own, from artwork frames to game cosmetics.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Inventory", text: "Browse everything you’ve bought, earned or unlocked, and select any item for a large preview." },
      { kind: "new", feature: "Find items", text: "Filter by type or game, search by name, and sort by newest, A–Z or type." },
    ],
    details: {
      new: [{
        title: "The Inventory",
        body: "The Inventory lists only items you own: artwork frames, avatar decorations, banner themes, profile frames, badges, titles and game cosmetics. Type tiles count what you have and filter the list, game cosmetics can be narrowed to one game, and search matches names and descriptions. Selecting an item opens a large preview (frames on your own artwork, live previews for game cosmetics) with the date you got it and a link to where you can use it. The Inventory is view-only; equipping still happens where it did before.",
        where: "Account menu → Inventory",
        link: { href: "/inventory", label: "Open Inventory" },
      }],
    },
  },
  {
    id: "2026-11-06-tools-menu",
    date: "2026-11-06",
    title: "A tidier account menu",
    intro: "The account menu groups The Tour, Version History, The Lab, The Vault and Admin into one Tools panel.",
    icon: "shapes",
    highlights: [
      { kind: "new", feature: "Tools", text: "Open Tools in the account menu for a grouped grid: Explore, Utilities and, for admins, Administration." },
      { kind: "improved", feature: "Account menu", text: "Shorter list: My Profile, Settings, Tools and Sign out." },
      { kind: "improved", feature: "Moved entries", text: "What’s new stays on the megaphone button; Customization is reached through Settings." },
    ],
    details: {
      new: [{
        title: "The Tools panel",
        body: "Choosing Tools in the account menu swaps the menu for a compact grid of icon links. Explore holds The Tour and Version History, Utilities holds The Lab and The Vault, and Administration holds Admin for administrators only. It works with the keyboard and screen readers, a Tools back row returns to the account menu, and choosing a link closes the menu.",
        where: "Account menu → Tools",
      }],
      improved: [{
        title: "Fewer rows in the account menu",
        body: "The separate Tour, Version History, Lab, Vault, Admin, What’s new and Customization rows were removed. What’s new remains on the megaphone button in the top bar, and Customization remains in the Settings sidebar. Every page keeps its address and access rules.",
        link: { href: "/settings", label: "Open Settings" },
      }],
    },
  },
  {
    id: "2026-11-06-scene-performance",
    date: "2026-11-06",
    title: "Less work, the same scenes",
    intro: "Focused performance improvements for Version History, Flashy Home, Admin, Vault and Profile, without simplifying their visuals.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "Rendering", text: "Avoid redundant GPU resizing, timeline color uploads and repeated animation allocations. Vault measures layout only when it changes." },
      { kind: "improved", feature: "Hidden scenes", text: "Vault and Profile avoid hidden draws, Flashy Home pauses offscreen hero effects, and reflection resources are released on exit." },
      { kind: "improved", feature: "Visual quality", text: "Slow frames no longer automatically lower scene resolution or effects, and window width no longer selects rendering quality." },
    ],
    details: {
      improved: [{
        title: "Focused scene optimizations",
        body: "Version History, Admin and Vault avoid redundant rendering-buffer resizes. Vault caches layout measurements until resize, scroll, content or font changes. Version History uploads timeline colors only when they change; Admin reuses token data and Profile skips unchanged viewpoint calculations. Flashy Home batches pointer measurements and pauses looping hero effects while offscreen. Vault and Profile avoid hidden draws, and reflection render targets and Admin postprocessing passes are cleaned up on exit. Existing scene details, effects, animation cadence and reduced-motion behavior are retained, with automatic slow-frame quality reductions removed.",
        link: { href: "/version-history", label: "Open Version History" },
      }],
    },
  },
  {
    id: "2026-11-06-home-default-order",
    date: "2026-11-06",
    title: "A tidier Home order",
    intro: "Home's default layout puts Upcoming tasks and Quick Notes ahead of Your collections.",
    icon: "home",
    highlights: [
      { kind: "improved", feature: "Home order", text: "After Welcome and Your spaces: Featured, Pinned favorites, Upcoming tasks, Quick Notes, then Your collections." },
      { kind: "improved", feature: "Existing sections", text: "Recently opened follows Your collections, My Day stays opt-in, and Achievements stays at the bottom." },
      { kind: "improved", feature: "Saved layouts", text: "Existing section orders and visibility preferences are unchanged. Reset layout uses the new default." },
      { kind: "improved", feature: "Update Log", text: "Same-date changes are grouped together, with original dates, feature details and links retained." },
    ],
    details: {
      improved: [{
        title: "The new default, not a reset",
        body: "Home starts with Welcome and Your spaces, followed by Featured, Pinned favorites, Upcoming tasks, Quick Notes and Your collections. Recently opened remains visible after Your collections, My Day remains opt-in, and Achievements stays last. The default applies to both Normal and Flashy Home and to Reset layout in Customize Home. Your saved arrangement, hidden sections and other preferences are preserved.",
        link: { href: "/", label: "Open Home" },
      }, {
        title: "A more concise Update Log",
        body: "Updates from the same calendar date are now grouped together. Their original dates, feature details and links are retained, and previous release links still open the grouped update.",
      }],
    },
  },
  {
    id: "2026-11-06-everyday-polish",
    date: "2026-11-06",
    title: "Small everyday fixes",
    intro: "A few refinements to search, keyboard navigation and Quick Notes, with Amethyst's existing design intact.",
    icon: "sparkles",
    highlights: [
      { kind: "fixed", feature: "Settings search", text: "Opening results with Arrow Down selects the first match; Arrow Up selects the last. Touch and pen selections keep search focused until you choose a result." },
      { kind: "improved", feature: "Quick Notes", text: "Dates sit below note titles on small screens, and list borders follow your theme." },
      { kind: "fixed", feature: "Catalog search", text: "Long unmatched searches wrap instead of overflowing, and search regions have screen-reader labels." },
      { kind: "fixed", feature: "To Do search", text: "Clearing search keeps the field focused. Escape clears only the search and respects text composition." },
      { kind: "improved", feature: "Keyboard navigation", text: "Skip to content has a focusable main-content target without adding an extra tab stop." },
    ],
    details: {
      fixed: [{
        title: "Search refinements",
        body: "Settings search no longer skips the first match when you reopen results with Arrow Down. Arrow Up starts at the last match. Touch and pen input now preserve focus when choosing a result, just like mouse input. Catalog search fields can shrink in tight layouts, long empty-state queries wrap, and each search region is labelled for assistive technology.",
        link: { href: "/settings", label: "Open Settings" },
      }, {
        title: "Keep typing after clearing To Do search",
        body: "The clear button returns focus to the search field. Escape clears the query without bubbling to other keyboard handlers, and is ignored during text composition.",
        link: { href: "/tasks", label: "Open To Do" },
      }],
      improved: [{
        title: "More room for note titles",
        body: "Quick Notes places the updated date on a second line on small screens while keeping the existing single-row layout on larger screens. List dividers and empty-state borders now use the theme's border color.",
        link: { href: "/notes", label: "Open Quick Notes" },
      }, {
        title: "Skip straight to content",
        body: "The main-content target can now receive keyboard focus through Skip to content, while staying out of the regular tab order.",
      }],
    },
  },
  {
    id: "2026-11-06-streak-flame",
    date: "2026-11-06",
    title: "A livelier streak flame",
    intro: "Minigame streaks now have a fixed spot next to the game's name and a flame that celebrates your first win of the day.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Streak placement", text: "The streak flame now sits right after the game's name in every minigame, on desktop and mobile." },
      { kind: "improved", feature: "Living flame", text: "Once you've played a game today, its flame flickers. Under reduced motion it stays still." },
      { kind: "new", feature: "Daily celebration", text: "After your first finished game of the day, the page dims, a flame rises, counts up your streak and flies into its place." },
    ],
    details: {
      new: [{
        title: "Once a day, after a real finish",
        body: "The celebration plays once per account and UTC day, after the first game the server confirms as finished (a recorded score, or a solved Sudoku). Retries, other tabs and later games that day do not replay it. With reduced motion it simply fades in, swaps the number and fades out. Streak rules, coins and recoveries are unchanged.",
        where: "Any minigame → the flame next to the game's name",
        link: { href: "/arcade", label: "Open the Arcade" },
      }],
    },
  },
  {
    id: "2026-11-06-stats-evolution",
    date: "2026-11-06",
    title: "Stats over time",
    intro: "See how your Stats and Amethyst's totals change by date.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Evolution graphs", text: "Every stat has a date-based graph with values you can inspect by pointer or keyboard. Dots mark value changes only." },
      { kind: "new", feature: "Stat history", text: "View more opens the full graph and an exact date-and-value table." },
      { kind: "improved", feature: "Older Stats", text: "Recover older totals from retained dated records, with reconstructed history clearly distinguished from observed snapshots." },
    ],
    details: {
      new: [
        {
          title: "Date-based Stats",
          body: "Stats and Amethyst Stats now show the latest 30 recorded dates beneath each value. View more opens the full recorded history. Cosmetics granted counts all account–cosmetic ownerships, including shop purchases. Older collection, entry, note, task, reward and activity totals are reconstructed from retained dated records where possible. Deleted records/accounts and earlier status changes cannot be recovered, so reconstructed totals are labelled separately from observed snapshots. Progress and checklist completion use snapshots only. Personal history stays private; Amethyst history contains only aggregate totals. Snapshots are captured daily and when Stats is opened. Code history comes from actual Git snapshots. Missing dates are never filled in.",
          where: "Settings → Stats or Amethyst Stats",
          link: { href: "/settings/stats", label: "Open Stats" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-flashy-update",
    date: "2026-11-06",
    title: "The Flashy update",
    intro: "A bolder way to see your Home, and a cinematic showcase that plays through a whole collection.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Flashy Home", text: "Switch Home to a bold presentation with a drifting wall of your artwork, depth and motion." },
      { kind: "new", feature: "Collection showcase", text: "Play a full-screen 3D film of every entry in a collection, with an opening and a finale." },
    ],
    details: {
      new: [
        {
          title: "Flashy Home",
          body: "Customize Home now has a Presentation choice: Normal (the default) or Flashy. Flashy shows the same greeting, featured art, cover fan, sections, tasks, Quick Notes, My Day and collection links, with a moving wall of your covers, a jump bar to your collections and livelier sections.",
          points: [
            "Your section order and visibility apply in both presentations.",
            "Choose what drifts on the artwork wall: automatic, whole collections, or up to 36 hand-picked entries.",
            "Below the stage, cards rise into view as you scroll, posters tilt toward your pointer and collection cards catch a soft light.",
            "With reduced motion, or animations off, Flashy stays still.",
          ],
          where: "Home → Customize Home → Presentation → Artwork wall",
          link: { href: "/", label: "Go to Home" },
        },
        {
          title: "Collection showcase",
          body: "Press Play next to Showcase on a collection to watch every entry, in order and regardless of search or filters, fly past in a 3D film. Entries without artwork get a title card. It never starts on its own.",
          points: [
            "Pause, previous, next and a progress bar you can click or use with the keyboard.",
            "Entries keep their artwork frame on stage, ornaments included, lit like in the 3D viewer.",
            "Each entry lands, holds for a moment and glides off smoothly as the next one arrives.",
            "Keyboard: Space or K pauses, arrow keys or J and L step, Home and End jump, Esc closes. Swipe on touch screens.",
            "With reduced motion, animations off or no 3D support, a still slideshow you step through yourself.",
          ],
          where: "Any collection → Play",
          link: { href: "/collections", label: "Open your collections" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-profile-banners-frames",
    date: "2026-11-06",
    title: "Banner themes and profile frames",
    intro: "Two new kinds of showcase cosmetics: colour themes for your profile’s backdrop and ornamental frames around its edge.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Banner themes", text: "Recolour your showcase’s backdrop, lighting and details with Tidepool, Verdant, Nocturne, Rosewood or Aurum." },
      { kind: "new", feature: "Profile frames", text: "Gilded filigree, Silver deco, Bronze briar and Rune ward frame the outside of your showcase." },
      { kind: "improved", feature: "Saved looks", text: "Each saved look remembers its banner theme and frame." },
    ],
    details: {
      new: [
        {
          title: "Banner themes",
          body: "A banner theme changes the colours, light and pattern of your profile showcase. The rest of the site keeps your own theme. The Original backdrop stays free and remains the default.",
          points: [
            "Five themes in the Arcade shop, each with its own palette and pattern.",
            "Names, titles and badges stay readable in light and dark site themes.",
          ],
          where: "Arcade → Shop → Banner themes",
          link: { href: "/arcade/shop", label: "Open the shop" },
        },
        {
          title: "Profile frames",
          body: "Ornamental corners and a fine edge drawn around your showcase. The showcase makes room for them, so they never cover your name, badges, artwork, centerpiece or buttons.",
          points: ["Four frames in the Arcade shop.", "Frames are separate from artwork frames and don’t change your covers."],
          where: "Arcade → Shop → Profile frames",
          link: { href: "/arcade/shop", label: "Open the shop" },
        },
      ],
      improved: [
        {
          title: "Choose them while arranging your showcase",
          body: "Arrange showcase now has Banner theme and Profile frame pickers with a live preview. Items you don’t own yet are shown locked. Each saved look keeps its own theme and frame. Equipping one in the shop adds it to the look you’re wearing.",
          where: "Your profile → Arrange showcase",
          link: { href: "/profile", label: "Go to your profile" },
        },
      ],
    },
  },
  {
    id: "2026-11-06-snake-blender-unranked",
    date: "2026-11-06",
    title: "Blender stays off the rankings",
    intro: "Snake leaderboards cover individual modes and daily challenges, without separate boards for every Blender mix.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Snake rankings", text: "Blender runs no longer create leaderboard entries or appear in ranked setup lists." },
      { kind: "improved", feature: "Personal play", text: "Blender gameplay, personal records, coins and achievements are unchanged." },
    ],
    details: { improved: [{
      title: "Fewer boards, clearer competition",
      body: "Blender is now unranked, including mixes with just one selected mode. Existing mixed leaderboard boards are no longer browsable, while personal bests remain saved. Individual Snake modes and daily challenges keep their rankings.",
      link: { href: "/arcade/leaderboards?game=snake", label: "View Snake rankings" },
    }] },
  },
  {
    id: "2026-11-05-forge-publish-sequence",
    date: "2026-11-05",
    title: "The Admin Panel - Forging a Code",
    intro: "For administrators, publishing a code in the Forge is now a full forging sequence: the rewards are drawn into the core and beaten into the code's seal, which is stamped onto the plate the moment the code is ready.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "Publishing", text: "Energy gathers as the hold completes, the reward tokens spiral into the core one by one, and a glowing seal is hammered into shape while the server answers." },
      { kind: "improved", feature: "The reveal", text: "The finished seal is stamped onto the plate and the new code appears on that beat, then the seal cools and settles back into the core." },
      { kind: "improved", feature: "Failures", text: "If publishing fails, the seal cracks apart, the tokens return to the plate and the error is shown; nothing celebrates a code that wasn't made." },
    ],
    details: {
      improved: [
        {
          title: "A forging sequence for every published code",
          body: "Holding the Forge seal to publish now starts a sequence in the 3D scene, with matching sound when sound is on. The code itself is never shown before the server has created it.",
          points: [
            "The core spins up and the camera leans in as the hold completes.",
            "Each reward token spirals into the core with its own chime, and a seal is beaten into shape behind the code plate.",
            "When the server confirms the code, the seal is stamped onto the plate with a burst of sparks and the code is revealed on that beat; then it cools and sinks back into the core.",
            "If publishing fails, the seal cracks and fades, the tokens fly back to their loop and the error appears as before; your choices stay as they were.",
            "Press any key or click to skip ahead to the reveal.",
            "With Motion set to Subtle the sequence is shorter and calmer; with Motion off, reduced motion or plain pages, publishing shows a short status line instead.",
          ],
          where: "Admin panel → Forge (administrators only)",
          link: { href: "/admin/new", label: "Open the Forge" },
        },
      ],
    },
  },
  {
    id: "2026-11-05-profile-showcase",
    date: "2026-11-05",
    title: "Your profile, as a display case",
    intro: "Profiles are now a curated showcase of who you are and what you love in Amethyst.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Display styles", text: "Present your profile as a Gallery wall, Trophy cabinet or Collector’s desk." },
      { kind: "new", feature: "Pinned achievements", text: "Set up to three earned medals on display, in the order you choose." },
      { kind: "new", feature: "Featured artwork", text: "Feature up to four entry covers or collection covers from your Archive, with or without their titles." },
      { kind: "improved", feature: "Profile page", text: "Your avatar, decoration, title, motto and badges now form one arranged identity." },
      { kind: "new", feature: "Living display", text: "Your avatar tints the room, featured pieces tilt and catch the light, medals glint and each style lights up its own way. Calmer with reduced motion." },
      { kind: "new", feature: "Centerpiece pedestal", text: "Stand one collectible you own on a lit 3D pedestal — game cosmetics play their live preview on it." },
      { kind: "new", feature: "Saved looks", text: "Save up to five arrangements and switch, rename or delete them, with a live preview while you edit." },
      { kind: "new", feature: "Section order and ambience", text: "Choose the order of your sections and an ambient effect — motes, glints, aurora or off." },
      { kind: "new", feature: "Opening reveal", text: "Profiles open with a short, skippable glass reveal at full motion; it never plays with reduced motion." },
    ],
    details: {
      new: [{
        title: "Arrange your showcase",
        body: "Open your profile and choose Arrange showcase. The display updates live while you pick a style, the title, decoration and badges you own, up to three earned achievements and up to four pieces from your Archive. Reorder or remove anything, then save. Until you add something, your profile shows the Gallery wall with your identity front and centre.",
        where: "Account menu → My Profile → Arrange showcase",
        link: { href: "/profile", label: "Open my profile" },
      }, {
        title: "Saved looks",
        body: "In Arrange showcase, Save as new look keeps the current style, section order, featured pieces, centerpiece and ambient effect under a name. Pick a look to preview it, save it to wear it, or rename and delete it. Deleting the look you’re wearing asks you to choose another look or the default first.",
        where: "My Profile → Arrange showcase → Saved looks",
        link: { href: "/profile", label: "Open my profile" },
      }],
      improved: [{
        title: "Private by default",
        body: "Profiles remain visible only to signed-in members, and only you can change yours. Nothing from your Archive appears unless you feature it. For featured pieces, others see the artwork and, if you allow it, its title or collection name; never notes, tasks, other entries, your email or coins.",
      }],
    },
  },
  {
    id: "2026-11-05-arcade-streaks",
    date: "2026-11-05",
    title: "Daily Arcade streaks",
    intro: "Every minigame now counts the UTC days in a row you play it.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Play streaks", text: "Each game keeps one current and best streak, whatever mode, size or daily challenge you play." },
      { kind: "new", feature: "Streak overview", text: "Arcade cabinets and every game's header show your streak, today's status and the next 00:00 UTC reset." },
      { kind: "new", feature: "Streak recovery", text: "Missed a single day? Play that game the next day, then spend coins to bring the streak back." },
    ],
    details: { new: [{
      title: "Keep the flame going",
      body: "A day counts when a game round actually starts, or when a Sudoku move or note is saved. Opening a page does not count. Playing again on a later UTC day extends the streak, and missing a day ends it, while your best streak is kept. If you missed exactly one day, play that game the following day and you can recover it once. The price is 25 coins plus 5 per streak day, up to 300 coins, and it is shown before you confirm. Streaks pay no coins and don't change rewards, records or leaderboards. Streak days are rebuilt from the runs and Sudoku solves already on record, so a streak can't be longer than you really played.",
      where: "Arcade → a cabinet's streak line, or the flame button in any game",
      link: { href: "/arcade", label: "Open the Arcade" },
    }] },
  },
  {
    id: "2026-11-05-sudoku-sizes",
    date: "2026-11-05",
    title: "Sudoku in three sizes",
    intro: "Choose Mini 4×4, Normal 9×9 or XXL 16×16 in the Arcade.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Puzzle sizes", text: "Mini and XXL join Normal, with Easy, Medium and Hard puzzles at every size." },
      { kind: "improved", feature: "Separate progress", text: "Each size keeps its own unfinished puzzle, pencil notes and fastest times." },
      { kind: "improved", feature: "Size-aware rankings", text: "Leaderboards separate each size and difficulty. Daily puzzles remain Normal." },
    ],
    details: { new: [{
      title: "From Mini to XXL",
      body: "Choose a size before starting a regular puzzle. Mini uses 1–4 and 2×2 regions; Normal keeps 1–9 and 3×3 regions; XXL uses 1–9 plus A–G and 4×4 regions. XXL supports letter keys, full pencil notes and a scrollable board on narrow screens. Every generated puzzle has one solution. Mini and XXL difficulty tiers increase the number of blanks; Normal retains its existing difficulty ratings. Existing saves and records stay with Normal, and daily puzzle identities and results are unchanged. Hints, server-verified completion, coins and achievements work at every size.",
      link: { href: "/arcade/sudoku", label: "Play Sudoku" },
    }] },
  },
  {
    id: "2026-11-05-snake-daily",
    date: "2026-11-05",
    title: "Snake Daily Challenge",
    intro: "A shared Snake challenge every UTC day, alongside your regular setup.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Daily Snake", text: "Play the same daily rules, board and seeded fruit sequence as everyone else." },
      { kind: "new", feature: "Daily records", text: "Keep a separate daily best and compete on daily leaderboards." },
      { kind: "improved", feature: "Midnight continuity", text: "Finish a run for its original date after midnight; regular setup, records and coin rules are unchanged." },
    ],
    details: { new: [{
      title: "One challenge, every day",
      body: "Choose Daily in Snake to see the challenge date, fixed rules, daily best and countdown to the next 00:00 UTC reset. Daily rounds use the same seeded board and spawned items for everyone. A run started before midnight keeps its original challenge date, while the next run uses the new day. Regular play retains your saved setup and separate records. Daily runs use the existing verification, achievements and coin eligibility without extra rewards.",
      link: { href: "/arcade/snake", label: "Play Snake Daily" },
    }] },
  },
  {
    id: "2026-11-05-visible-achievements",
    date: "2026-11-05",
    title: "Every achievement in view",
    intro: "All achievements are visible in the Trophy Room before you earn them.",
    icon: "trophy",
    highlights: [
      { kind: "improved", feature: "Trophy Room", text: "See every achievement's real name, description, icon, goal, progress and reward from the start." },
      { kind: "improved", feature: "Reward discovery", text: "Search all achievements and rewards, filter by reward type, and follow reward links directly to their achievement." },
      { kind: "improved", feature: "Same milestones", text: "Earning requirements and one-time rewards are unchanged; Vault codes and secret cosmetics remain secret." },
    ],
    details: { improved: [{
      title: "No concealed milestones",
      body: "Light Sculptor and Seal Breaker now show their full details even at zero progress, just like every other achievement. Their rewards appear in search and reward filters, and reward links open the corresponding achievement. Progress, earning conditions, earned history, reward grants and celebrations are unchanged.",
      link: { href: "/achievements", label: "Open the Trophy Room" },
    }] },
  },
  {
    id: "2026-11-05-vault-redemption-fix",
    date: "2026-11-05",
    title: "Vault redemption fixes",
    intro: "Vault code submission works reliably on the 3D console and HTTP connections.",
    icon: "box",
    highlights: [
      { kind: "fixed", feature: "Code redemption", text: "Fixed request-ID generation on browsers where randomUUID is unavailable, preserving safe retries in both Vault views." },
      { kind: "fixed", feature: "3D console clicks", text: "Fixed pressed-button hit testing in the high-quality console so redemption clicks reach the form, without changing its appearance or motion." },
    ],
    details: { fixed: [{
      title: "Redemption without a stuck verification state",
      body: "The high-quality console's form now has its own stacking context inside the 3D panel. Pressing the redemption button no longer redirects hit testing to the surrounding layout, preserving its native click and submit behavior. Its layout, styling and motion are unchanged. Both Vault views also generate secure request IDs when the browser does not expose randomUUID, and handle request setup failures.",
      link: { href: "/vault", label: "Open the Vault" },
    }] },
  },
  {
    id: "2026-11-05-early-history-previews",
    date: "2026-11-05",
    title: "Five more early Archives snapshots",
    intro: "Explore five more snapshots from the oldest usable Archives history, without signing in.",
    icon: "notebook",
    highlights: [
      { kind: "new", feature: "Five public previews", text: "Open 4cd98fc, a33650c, 41c0112, bb14398 and 8969276 directly from Version History." },
      { kind: "new", feature: "The earliest workspace", text: "Try the original unified library and Markdown write/preview editor, before the launch-era live editor." },
      { kind: "improved", feature: "Historical fidelity", text: "Each snapshot uses its own library markup, navigation, checklist controls and CSS, including square game covers and always-visible Other navigation in the later snapshot." },
      { kind: "improved", feature: "Separate local samples", text: "Edits and resets stay isolated to each commit in your browser; no account or demo server is required." },
    ],
    details: { new: [{
      title: "The next five usable snapshots, oldest first",
      body: "The retired catalog-sync prototypes are skipped. The earliest personal-workspace commit 4cd98fc is now playable, followed by a33650c's interaction polish and square game covers, the deployment snapshot 41c0112, the package-registry snapshot bb14398, and 8969276's always-visible Other navigation and New-entry menu option. Previously, Other appeared in navigation only when it contained entries. The two configuration-only commits intentionally share the preceding UI. Each preview has fixed sample content, editable notes and checklist progress, and its own local reset. Creation, deletion, uploads and account actions remain disabled.",
      link: { href: "/version-history", label: "Explore the early snapshots" },
    }] },
  },
  {
    id: "2026-11-05-launch-preview",
    date: "2026-11-05",
    title: "Try the original Archives",
    intro: "Explore the launch-era Amethyst Archives in a public browser-only demo with a sample workspace.",
    icon: "notebook",
    highlights: [
      { kind: "new", feature: "Launch preview", text: "Try the original fixed libraries, early navigation, poster cards, explorer and Markdown/checklist editors from commit 3c27ef5." },
      { kind: "new", feature: "Local sandbox", text: "Edit the sample note and checklist in your browser, then reset the demo without an account or demo server." },
      { kind: "improved", feature: "Safe sample workspace", text: "Creation, deletion, uploads and account actions are unavailable; the demo never reads or changes your real workspace." },
      { kind: "fixed", feature: "Historical effects", text: "Restored the original staggered library entrances and unclipped poster hover glow, keeping image zoom, title highlights and scroll-linked fades. Fixed missing artwork styles and hover effects suppressed by touch-capable browser detection." },
    ],
    details: { new: [{
      title: "The launch-era preview",
      body: "This limited sandbox uses the launch commit's original interface with a fixed sample entry. Its library filters, file explorer, live Markdown editor and checklist run in the browser. Temporary edits are stored locally for this preview only, and Reset Demo restores the sample. Account management, artwork uploads and structural creation/deletion are unavailable. Other historical milestones retain their existing demo availability.",
      link: { href: "/demos/3c27ef5", label: "Try the original Archives" },
    }], fixed: [{
      title: "The original motion and hover effects",
      body: "The launch preview keeps the original library's staggered entrances, poster zoom and amethyst hover glow, title and border highlights, and scroll-linked exits. A conflicting modern CSS utility no longer clips the poster glow. Reduced-motion preferences are respected.",
      link: { href: "/demos/3c27ef5", label: "Open the launch preview" },
    }] },
  },
  {
    id: "2026-11-05-public-version-history",
    date: "2026-11-05",
    title: "Version History for everyone",
    intro: "Explore Amethyst's full commit catalog, release notes and available historical demos without an account.",
    icon: "link",
    highlights: [
      { kind: "improved", feature: "Public catalog", text: "Browse Version History, search and filter commits, and read linked release notes without signing in." },
      { kind: "new", feature: "Sign-in page link", text: "Open Version History directly from the sign-in page." },
      { kind: "improved", feature: "Isolated demos", text: "Available demos use temporary visitor workspaces, with reset confirmation on the demo itself." },
    ],
    details: {
      improved: [{
        title: "Public Version History",
        body: "Version History and its release notes are open to everyone. Launch available historical demos without an Amethyst account; each visitor gets an isolated temporary workspace. Reset confirmation takes place on the demo's own page and affects only that visitor's workspace. Your normal Archive, To Do, Arcade and account pages remain private.",
        link: { href: "/version-history", label: "Explore Version History" },
      }],
    },
  },
  {
    id: "2026-11-05-multiple-badges",
    date: "2026-11-05",
    title: "Wear up to five badges",
    intro: "Show off more of your collection: equip up to five profile badges at once and choose their order.",
    icon: "medal",
    highlights: [
      { kind: "new", feature: "Multiple badges", text: "Pick up to five owned badges in Customization → Profile and arrange them with Move earlier, Move later and Remove." },
      { kind: "improved", feature: "Member profiles", text: "Your profile page shows every badge you wear in its banner; hover or focus one to see its name." },
      { kind: "improved", feature: "Equipping rewards", text: "Equipping a badge from Achievements adds it next to the ones you already wear instead of replacing them." },
    ],
    details: {
      new: [
        {
          title: "Multiple badges",
          body: "Choose up to five badges you own and put them in the order you like; the first one leads wherever your name appears. Your title stays a single choice. Badges you already wore are kept as your first badge.",
          where: "Customization → Profile",
          link: { href: "/customization/profile", label: "Choose badges" },
          points: [
            "The picker shows how many of the five slots you're using, and each badge can only be worn once.",
            "Home and your profile page show all your badges; the compact account menu shows three and a +N count for the rest.",
            "When all five slots are full, equipping another badge from Achievements asks you to remove one first.",
          ],
        },
      ],
    },
  },
  {
    id: "2026-11-05-special-page-designs",
    date: "2026-11-05",
    title: "Special page designs toggle",
    intro: "Choose whether Version History, Achievements, the Vault and the Admin panel use their bespoke designs or the standard page layout.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Special page designs", text: "A new Appearance setting switches Version History, Achievements, the Vault and the Admin panel between their bespoke designs and the standard page layout." },
      { kind: "improved", feature: "The Vault", text: "The code panel tilts toward your mouse and catches a glare and a sliding beam of light on hover, as Admin Panels do, in the standard look and whenever the 3D chamber can't run." },
      { kind: "fixed", feature: "The Vault", text: "In the 3D chamber, the glow behind the code panel no longer shows as a box around it, and the hover glare is a clean beam of light instead of a grey film over the text." },
      { kind: "improved", feature: "The Vault", text: "Access Request now has a gentler hover tilt in both layouts, matching the Admin panel's restrained movement." },
    ],
    details: {
      new: [
        {
          title: "Special page designs",
          body: "Version History (the chronometer), Achievements (the Trophy Room), the Vault (the 3D chamber) and the Admin panel (the Crimson Sanctum) keep their bespoke designs by default. Turn Special page designs off to show them in Amethyst's standard page layout instead; content, links and actions stay the same, and you can switch back at any time.",
          where: "Customization → Appearance",
          link: { href: "/customization/appearance", label: "Open Appearance" },
          points: ["The standard Vault skips the 3D scene: enter a code, get a clear answer and see your rewards as cards.", "The standard Admin panel is a responsive dashboard with every view, draft, publish and confirmation step."],
        },
      ],
    },
  },
  {
    id: "2026-11-05-member-profiles",
    date: "2026-11-05",
    title: "Profile pages",
    intro: "Every member now has a profile page showing their name, avatar, motto and equipped flair. Open yours from the account menu.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "My Profile", text: "A profile page with your avatar and decoration, display name, motto, equipped badge and title, and the month you joined." },
      { kind: "new", feature: "Member profiles", text: "Other signed-in members can open your profile page by its link; it's never visible to visitors who aren't signed in." },
      { kind: "improved", feature: "Customization → Profile", text: "A View my profile button, and Edit profile on your own profile page, link the two." },
    ],
    details: {
      new: [
        {
          title: "Profile pages",
          body: "Your profile page shows how you appear to other Amethyst members: your avatar with its decoration, display name, motto, the badge and title you have equipped, and when you became a member. Each member's page has a permanent address based on their account, so renaming yourself never breaks a link.",
          points: [
            "Only signed-in Amethyst members can open profile pages.",
            "Profiles never show your email, coins, collections, notes, tasks or settings.",
            "Change what's shown with Edit profile, which opens Customization → Profile.",
          ],
          where: "Account menu → My Profile",
          link: { href: "/profile", label: "Open My Profile" },
        },
      ],
    },
  },
  {
    id: "2026-11-05-arcade-leaderboards",
    date: "2026-11-05",
    title: "Arcade Leaderboards",
    intro: "See how your best runs rank against other players in every Arcade game. Display names are now unique and appear on the boards.",
    icon: "medal",
    highlights: [
      { kind: "new", feature: "Arcade → Leaderboards", text: "Top 25 players for each game and mode, with your own placement even when you're outside the list." },
      { kind: "new", feature: "Ranks button", text: "Every game's header opens the leaderboard for the mode you're playing." },
      { kind: "new", feature: "Unique display names", text: "Leaderboards show your display name (never your email). Names are unique, so no two players share one; without a name you appear as an arcade name like \"Velvet Otter 42\"." },
    ],
    details: {
      new: [
        {
          title: "Leaderboards for every Arcade game",
          body: "2048, Flutter, Snake, Sudoku, Fruit Slice and Tower Stacker each have ranked boards. Each mode ranks separately, so different board sizes, modes, Snake setups, Sudoku difficulties and each day's daily challenge are never mixed. Highest score ranks first; Sudoku ranks the fastest solve first, with fewer hints breaking a tie. Only runs the server timed and checked count, one best per player, and boards start fresh with runs played from now on. Viewing leaderboards earns no coins or achievements.",
          points: [
            "Pick a game, then a mode or a daily challenge from the last seven days.",
            "Snake lets you pick any mode, size, fruit count and speed, jump back to your own setup, or choose from setups someone has ranked on.",
            "Your own row is highlighted, and shown below the list when you're outside the top 25.",
            "Players appear under their display name; emails are never shown. Display names are now unique (ignoring upper/lower case), and players without one appear under an anonymous arcade name.",
          ],
          where: "Arcade → Leaderboards, or Ranks in any game's header",
          link: { href: "/arcade/leaderboards", label: "Open Leaderboards" },
        },
      ],
    },
  },
  {
    id: "2026-11-05-arcade-trophy-door",
    date: "2026-11-05",
    title: "Trophy Room entrances",
    intro: "The Achievements links on Home and in the Arcade are now gold-framed doorways into your trophy cabinet, and Home drops its separate Earned achievements list.",
    icon: "trophy",
    highlights: [
      { kind: "improved", feature: "Home → Achievements", text: "The Achievements card at the bottom of Home is a lit trophy alcove with your medal count and a gold sill that fills as you earn medals." },
      { kind: "improved", feature: "Arcade → Achievements", text: "The header link has a gold frame, a trophy medal and a soft light sweep on hover." },
      { kind: "improved", feature: "Home sections", text: "The Earned achievements section is gone from Home and Customize Home; your medals live on the Achievements page." },
    ],
    details: {
      improved: [
        {
          title: "Trophy Room entrances",
          body: "The Achievements card at the bottom of Home and the Achievements link beside Home in the Arcade header have a gold-framed, lit look. On Home, the medal sits in an arched alcove, the card shows how many medals you've earned, and the gold line along its bottom fills to match. Hovering or focusing either one sends a light across the frame; the glow and the sweep follow your motion setting.",
          where: "Home (bottom of the page) and Arcade → Achievements",
          link: { href: "/achievements", label: "Open Achievements" },
        },
        {
          title: "Earned achievements removed from Home",
          body: "The optional Earned achievements section and its Customize Home toggle were removed. Every medal you've earned is on the Achievements page, reachable from the card at the bottom of Home.",
          where: "Home",
          link: { href: "/achievements", label: "View your medals" },
        },
      ],
    },
  },
  {
    id: "2026-11-05-quick-notes-and-stats",
    date: "2026-11-05",
    title: "Quick Notes, Favorited Tasks & Stats",
    intro: "Jot things down from Home into Quick Notes, keep starred tasks one tab away, see your own numbers in Stats and browse platform-wide totals in Amethyst Stats.",
    icon: "notebook",
    highlights: [
      { kind: "new", feature: "Quick Notes", text: "A notes space that isn't tied to any entry: capture a thought from Home, then open, edit, rename or delete it under Quick Notes." },
      { kind: "new", feature: "Favorited Tasks", text: "Home's Upcoming tasks has a Favorited tab listing open checklist tasks you've starred, with or without a due date." },
      { kind: "new", feature: "Stats", text: "A Settings page with your own totals: entries and progress, notes, checklist and To Do tasks, coins, games, achievements and cosmetics." },
      { kind: "new", feature: "Amethyst Stats", text: "A Settings page with live totals across all accounts and a snapshot of the codebase, each with a plain definition." },
    ],
    details: {
      new: [
        {
          title: "Quick Notes",
          body: "Quick Notes are standalone Markdown notes that belong to you rather than to an entry. Capture one from Home: the first line becomes its name. The full Quick Notes page lists every note, newest first, and opens each one in the same editor as entry notes.",
          points: [
            "Ctrl + Enter (Cmd + Enter on Mac) saves a capture without leaving the keyboard.",
            "Notes save automatically as you type; if the note changed in another tab, you're asked which version to keep.",
            "Rename a note by editing its title, or delete it from the note page.",
            "Up to 1,000 quick notes per account.",
          ],
          where: "Home → Quick Notes, or the Quick Notes page",
          link: { href: "/notes", label: "Open Quick Notes" },
        },
        {
          title: "Favorited Tasks",
          body: "The Upcoming tasks section on Home now has two tabs. Upcoming lists open tasks by due date as before; Favorited lists open checklist tasks you've starred in any entry, soonest due first and undated ones last.",
          where: "Home → Upcoming tasks → Favorited",
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "Stats",
          body: "A new Settings page shows numbers about your own account: entries split into completed, in progress and not started, overall progress, collections and pinned entries, notes and checklists. It also covers checklist and To Do tasks (including the last 7 days), your coin balance with coins received and spent, Arcade games played and your most played game, personal records, daily Sudokus, Slot spins, achievements, cosmetics and Vault codes.",
          points: [
            "Only you can see your stats.",
            "Figures come from what's saved now, so there is no history or trend over time.",
          ],
          where: "Settings → Stats",
          link: { href: "/settings/stats", label: "Open Stats" },
        },
        {
          title: "Amethyst Stats",
          body: "A new Settings page shows totals across everyone using Amethyst: collections, entries, archive checklist tasks, To Do tasks, coins awarded by source, successful code redemptions and cosmetics granted. A codebase section shows lines and characters of source code and the number of commits, from a snapshot with its commit and date.",
          points: [
            "Only aggregate totals are shown, never accounts, emails, codes or individual activity.",
            "Every figure explains exactly what it counts and what it leaves out.",
          ],
          where: "Settings → Amethyst Stats",
          link: { href: "/settings/amethyst-stats", label: "Open Amethyst Stats" },
        },
      ],
      improved: [
        {
          title: "Customize Home",
          body: "Quick Notes is a Home section you can move or hide like the others. It starts directly below Upcoming tasks, including on layouts you've already arranged. The At a glance section is gone; your totals now live in Settings → Stats.",
          where: "Home → Customize",
        },
      ],
    },
  },
  {
    id: "2026-11-05-version-history-chronometer",
    date: "2026-11-05",
    title: "Version History - The Chronometer",
    intro: "Version History now opens with a brass chronometer that winds itself up beside the heading, and launching a playable demo travels back through time to that commit's date before the old version opens.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "The chronometer", text: "A brass and iron time machine wakes up as the page opens: its lamp flickers on, its month, day and commit rings turn to today and it settles beside the heading." },
      { kind: "new", feature: "Time travel", text: "Launching a playable demo turns the rings to the commit's date, dives through the lens and races down a tunnel of the archive's commits, counting the days back until the demo opens." },
      { kind: "improved", feature: "Version History", text: "Riveted iron and brass throughout the top of the page: the overview counts are pressure gauges and each milestone demo is an archive panel with a status lamp." },
    ],
    details: {
      new: [
        {
          title: "The chronometer",
          body: "When you open Version History, the chronometer's lamp flickers on, its gears and steam start up, the month, day and commit rings sweep round and lock onto today, and the machine settles beside the heading as the page appears. Commits with a playable demo glow on its commit ring.",
          points: [
            "The full opening plays once per session; later visits get a shorter version.",
            "Skip intro, any key or a click ends it at once, and it never replays when you filter, search or change pages.",
            "Subtle motion plays the short version; Motion off and reduced motion go straight to the page.",
            "Without 3D graphics, a drawn dial takes the machine's place.",
          ],
          where: "Version History",
          link: { href: "/version-history", label: "Open Version history" },
        },
        {
          title: "Time travel to a demo",
          body: "Launch on a playable demo now plays a short journey first: the chronometer turns its rings to the commit's date, the camera dives into its lens and races down a tunnel lined with plates for the archive's commits, while a readout counts back to the destination date and shows the commit's short SHA, milestone and title. Then the demo opens exactly as before.",
          points: [
            "Arrive now skips ahead; Stay here or Escape cancels and keeps you on the page.",
            "Ctrl-, Cmd-, Shift- and middle-clicks still open the demo straight away in a new tab or window.",
            "Subtle motion plays a shorter trip; Motion off and reduced motion open the demo directly.",
            "Demos still run in their own isolated environment with your separate demo workspace.",
          ],
          where: "Version History → Milestone demos → Launch",
          link: { href: "/version-history", label: "Open Version history" },
        },
      ],
      improved: [
        {
          title: "A steampunk Version History",
          body: "The page now sits on riveted iron plates under a brass heading. The overview counts (cataloged commits, available demos, not prepared and unavailable) are pressure gauges, and each milestone demo is an archive panel with its date, SHA, milestone, a status lamp that is lit when the demo is online and hazard-striped when it is offline, Launch and Reset.",
          where: "Version History",
          link: { href: "/version-history", label: "Open Version history" },
        },
      ],
    },
  },
  {
    id: "2026-11-04-vault-unlock",
    date: "2026-11-05",
    title: "The Vault - The Unlock and Crimson",
    intro: "Breaking a seal now plays out as a full unlock, the Vault opens with the Admin Panel's ignition, its console is now a floating Admin Panel that tilts toward your pointer, and a new Crimson option gives the whole chamber the Admin Panel's red.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "The unlock", text: "The rings and dial lock one by one, the bolts draw back, pressure vents from the seams and the door swings open before your rewards fly out of the core." },
      { kind: "new", feature: "The opening", text: "The Admin Panel's seal holds the dark, then the vault ignites: its sigil traces, the rings spin up, the core flashes and the camera pulls back as the console's glass flies together." },
      { kind: "new", feature: "Dark or Crimson", text: "Switch the Vault between its dark steel colours and the Admin Panel's deep red. Your choice is saved to your account." },
      { kind: "improved", feature: "Vault console", text: "Now a floating Admin Panel: glass over a dark slab that tilts and lifts toward your pointer, catches a glare and ripples when pressed." },
      { kind: "improved", feature: "Access Log", text: "An Admin-style panel whose entries read as an activity feed, each marked with a lit diamond." },
    ],
    details: {
      new: [
        {
          title: "A cinematic unlock",
          body: "When a code is accepted, the core flashes and the console answers, then the two outer rings and the dial lock into place one after another, each with a click, the eight bolts retract in turn, vapour and light escape from the door's seams and the door opens with a heavy swing, a shockwave and sparks, before the reward cards leave the core.",
          points: [
            "The console's lock register lights each ring and bolt in step with the vault, and its bar fills until the cards appear.",
            "A matching sound follows every stage if sound is on.",
            "Subtle motion plays a shorter version; Motion off and reduced motion go straight to the open vault and the cards, with no flashes or shaking.",
          ],
          where: "The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "The Admin Panel's opening",
          body: "The Vault now opens like the Admin Panel. Its spinning seal holds the dark while the chamber loads, then the vault's sigil traces itself, the rings spin up faster and faster, the core flashes with a shockwave and the camera pulls back from the door as the console's glass flies together from shards. The header and the console's text then decode from glyphs.",
          points: [
            "The full opening plays once per visit; coming back plays a shorter one.",
            "Any key or press skips it, and typing goes straight into the code field.",
            "Subtle motion plays the short version; Motion off and reduced motion skip it.",
          ],
          where: "The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Dark or Crimson colours",
          body: "A Dark / Crimson switch next to the Vault's status lets you choose its colours. Dark keeps the obsidian and steel; Crimson gives the chamber, the vault's metal and light, the console and the Access Log the Admin Panel's crimson-black and red. The choice is saved to your account.",
          points: [
            "Switching breaks the console's glass away and rebuilds it in the new colours while a wave of light runs across the vault's engravings.",
            "Subtle motion blends the colours without breaking the glass; Motion off and reduced motion switch instantly.",
          ],
          where: "The Vault, top right",
          link: { href: "/vault", label: "Open the Vault" },
        },
      ],
      improved: [
        {
          title: "An Admin Panel console",
          body: "The Access Request console is now a floating Admin Panel: tinted glass over a dark slab, with a glowing rim, an inner frame line and lit corners, a small kicker over a Cinzel title, an Admin-style code field and Admin red buttons.",
          points: [
            "With a mouse, the console tilts toward your pointer, lifts toward you and catches a glare that follows it; it levels out while you type.",
            "Pressing on it sends a ring of light across the glass.",
            "The code field keeps its charge line that fills as you type, with the Admin Panel's red focus ring.",
            "The header carries the Admin sigil, and the status chip, colour switch and sound toggle are Admin-style pills.",
          ],
          where: "The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Access Log and chamber",
          body: "The Access Log is an Admin-style panel with a Cinzel title, a status pill and entries that read as an activity feed, each with a lit diamond and a thread to the next. The chamber's haze and light follow the colours you choose.",
          where: "The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
      ],
    },
  },
  {
    id: "2026-11-04-vault-transmission",
    date: "2026-11-04",
    title: "The Vault - Transmission",
    intro: "Speaking a code to the Vault now plays out as a transmission into the seal, the Vault's console and Access Log got a calmer glass finish, and the Admin Panel's red is a little softer.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Code transmission", text: "Your code lifts off the field, races down a lit link into the seal and charges the core while the Vault checks it." },
      { kind: "improved", feature: "Distinct answers", text: "Wrong, dormant, already claimed, locked and lost codes each end the transmission in their own way." },
      { kind: "improved", feature: "Vault console", text: "Thinner, quieter rims, a glass Access Log and a more even chamber, with the Break the Seal button as the brightest thing on the panel." },
      { kind: "improved", feature: "Admin Panel", text: "A slightly deeper red and lighter glows, with full-bright red kept for active and primary controls." },
    ],
    details: {
      new: [
        {
          title: "Codes travel into the seal",
          body: "While the Vault checks a code, its characters stream out of the field to the console's port, run down the link as a bright packet and strike the seal, which spins up and charges until the answer arrives.",
          points: [
            "A wrong code is thrown back down the link and lands in the field with a jolt.",
            "An already claimed code is handed back gently in pale light; a dormant code gutters out in grey; a locked vault cuts the link; a lost connection breaks it halfway.",
            "The answer shows as soon as it arrives, after a short minimum so the transmission can land.",
            "Subtle motion plays a shorter version and Motion off skips the travelling effects; a matching sound plays if sound is on.",
          ],
          where: "The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
      ],
      improved: [
        {
          title: "A calmer Vault console",
          body: "The console's frame glows less, the field, buttons and status chip have a layered glass look, and the Access Log now sits on a glass panel with a lit rim, so the Break the Seal button stands out as the main action.",
          where: "The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Softer red in the Admin Panel",
          body: "The Admin Panel uses a slightly deeper red with lighter glows on headings, tabs, meters and selected options, and a gentler bloom in the 3D scene. Layout and behaviour are unchanged.",
          where: "Admin panel (administrators only)",
          link: { href: "/admin", label: "Open the admin panel" },
        },
      ],
    },
  },
  {
    id: "2026-11-04-tour-transitions",
    date: "2026-11-04",
    title: "The Tour - Scenes in Motion",
    intro: "The Tour now flies between scenes instead of jumping: each scene breaks apart as you leave and the next one assembles around the camera, while the text arrives and leaves in step with the picture.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "Scene transitions", text: "Leaving a scene sends its pieces flying past the camera, and the next scene streams in from around you and builds itself." },
      { kind: "improved", feature: "Alive while you scroll", text: "While you read a chapter, scrolling slowly circles the camera around the scene, and faster scrolling stretches the view." },
      { kind: "improved", feature: "Into the games", text: "From the Arcade, the camera dives through the 2048 cabinet's screen straight into the game." },
    ],
    details: {
      improved: [
        {
          title: "Smoother journey through the Tour",
          body: "The flight between chapters takes more scrolling and every step of it has something happening, so fast scrolling no longer skips straight to the next scene.",
          points: [
            "Each chapter's heading, text, tags and link fade in one after another as the camera arrives, and leave before it sets off.",
            "Scenes play their moment on their own while you pause: To Do ticks its tasks off with sparkles, and the Arcade's sign and screens switch on before a coin drops in.",
            "Very long jumps, such as picking a chapter from the side rail, cut there with a short fade instead of racing through every scene.",
            "Motion: Subtle tones everything down; Motion: Off and reduced motion still show composed, still scenes.",
          ],
          where: "The Tour",
          link: { href: "/tour", label: "Take the tour" },
        },
      ],
    },
  },
  {
    id: "2026-11-03-ten-more-frames",
    date: "2026-11-03",
    title: "Ten More Frames & Richer Ornaments",
    intro: "Ten new illustrated artwork frames in the Arcade shop, and the ten existing illustrated frames redrawn with sculpted mouldings and larger ornaments.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Ten new frames", text: "Ten new illustrated frames for 450–650 coins, each drawn in 2D and sculpted in 3D in Showcase." },
      { kind: "improved", feature: "Illustrated frames", text: "The existing illustrated frames gained raised mouldings, patterned trim running round the band and bigger, more detailed ornaments." },
    ],
    details: {
      new: [
        {
          title: "Ten new frames",
          body: "Each frame has its own mouldings, trim and ornaments on the corners and edges, kept clear of the artwork on square and portrait covers.",
          points: [
            "450 coins: Sakura storm, Bridal bouquet and Lavender north.",
            "550 coins: Summer fireworks, Stained prelude, Kagune coil and Hollow fang.",
            "650 coins: Fallen halo, Afterimage and Zipper rush.",
          ],
          where: "Arcade → Shop",
          link: { href: "/arcade/shop", label: "Open the Arcade shop" },
        },
      ],
      improved: [
        {
          title: "Richer illustrated frames",
          body: "Koi rail, Pressed diary, Spider lily, Sonata keys, Demon wing, Moonshot, Golden arrow, Sword guard, Five ribbons and Frost glam keep their names, prices and ownership, with a fuller look.",
          points: [
            "Raised inner and outer mouldings and a patterned trim running all the way round, such as keys, rhinestones, ribbons, rivets and hilt wrapping.",
            "Larger and more detailed ornaments, including a sword guard with an enamelled butterfly and cord knot, a lotus, jewelled wings, a sunburst and a lily crest.",
            "The thicker band appears in collection cards, the frame picker, the artwork viewer and Showcase.",
            "Ornaments on every illustrated frame are larger, inked with crisp outlines, cast soft shadows, and polished metal catches a bright highlight; glowing details slowly breathe and the frame leans toward your mouse. In Showcase they're sculpted as solid pieces that cast real shadows on the band and art.",
            "New centrepieces across the illustrated frames: a breaking wave on Koi rail, a wax seal and pressed cherry spray on Pressed diary, a treble clef on Sonata keys, devil bat wings on Demon wing, a rocket on Moonshot, the Stand Arrow with menacing ゴゴゴ on Golden arrow, a sheathed katana on Tsuba guard, headphones, a bunny-ear ribbon and a wedding bell on Five ribbons, a crystal tiara on Frost glam, paper lanterns on Summer fireworks, a blossoming bough and omikuji fortunes on Sakura storm, torn-open zips on Zipper rush, lavender bundles and a fox by a snow globe on Lavender north, a rose window on Stained prelude and a chevron visor on Afterimage.",
          ],
          where: "Customization → Artwork frames",
        },
        {
          title: "An easier frame picker",
          body: "The frame list in Change artwork frame and the artwork viewer now scrolls on its own with larger previews, so the search, your cover preview and Save stay in view, and it opens scrolled to the frame you're using.",
          where: "Entry → More entry actions → Change artwork frame, or the frame button in the artwork viewer",
        },
      ],
    },
  },
  {
    id: "2026-11-03-themes-frames-and-polish",
    date: "2026-11-03",
    title: "New Themes, Frames & a Polished Feel",
    intro: "Ten new themes with matching illustrated frames, a theme for each workspace, frames on your collection covers, bigger banners and a tactile feel across the whole app.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Ten themes & frames", text: "Ten new light and dark themes, each with a matching illustrated frame in the Arcade shop for 300–500 coins, sculpted in 3D in Showcase." },
      { kind: "new", feature: "Workspace themes", text: "Give one entry its own theme while the rest of Amethyst keeps your app theme." },
      { kind: "new", feature: "Collection frames", text: "A frame you choose for an entry now surrounds its collection card, and the frame picker shows every option as a picture." },
      { kind: "improved", feature: "Banners & cover fan", text: "Collection and entry banners show more of the artwork, and Home's cover fan is larger with calmer hover feedback." },
      { kind: "improved", feature: "Tactile feedback", text: "Buttons, cards, filter chips, shop items, game controls and To Do rows lift on hover and press in smoothly, honoring reduced motion." },
    ],
    details: {
      new: [
        {
          title: "Ten new themes",
          body: "Each theme has its own colors, heading font and a quiet background flourish, such as ripples and a koi, ruled diary lines, a music staff, neon splashes, scanlines, Art Deco rays, a butterfly or falling snowflakes.",
          points: ["Light: Koi Bridge, Petal Diary, Spring Sonata, Quintet Bloom and Snow Glam.", "Dark: Higanbana, Sabbath Neon, Chrome Runner, Menacing Gold and Hell Butterfly."],
          where: "Settings → Themes",
          link: { href: "/settings/themes", label: "Open Themes" },
        },
        {
          title: "Ten matching frames",
          body: "Every theme has a frame drawn to match it, with patterned bands and ornaments on the corners and edges. Buy them with Arcade coins, then use one as your default frame or on single entries.",
          points: ["300 coins: Koi rail, Pressed diary and Frost glam.", "400 coins: Sonata keys, Five ribbons, Spider lily and Sword guard.", "500 coins: Demon wing, Moonshot and Golden arrow."],
          where: "Arcade → Shop",
          link: { href: "/arcade/shop", label: "Open the Arcade shop" },
        },
        {
          title: "A theme for each workspace",
          body: "Open More entry actions → Workspace theme to change the entry header, explorer, notes, checklists and workspace controls. Use app theme removes the override. Your navigation, other entries, editor preferences and custom heading colors stay unchanged.",
          where: "Entry → More entry actions → Workspace theme",
          points: ["Search themes by name or description. A wider entry actions menu keeps its options readable."],
        },
        {
          title: "Your chosen frames on collection covers",
          body: "An entry’s explicitly selected frame now surrounds its cover in the normal collection view, including its decorative ornaments. Collection cards do not inherit the account-wide Showcase frame.",
          points: [
            "An explicit frame choice appears on the collection card and in Showcase.",
            "Following the account default leaves the collection card unframed while Showcase uses that default.",
            "Choosing No frame explicitly removes the frame in both views.",
          ],
        },
      ],
      improved: [
        {
          title: "Clearer banners and a larger Home cover fan",
          body: "Collection and entry banners have a more prominent presentation, with matching treatment on Home previews. Uploaded artwork and editing behavior are unchanged.",
          points: [
            "Banner artwork stays visible behind readable titles and actions, with collection accents tying the presentation together.",
            "Home’s cover fan is larger on desktop and mobile, with a small hover lift, fixed card order and stable pointer targets instead of shuffling neighboring cards.",
            "Keyboard focus gets equivalent feedback, and motion respects your settings and system reduced-motion preference.",
          ],
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "Change frames where you view your artwork",
          body: "Use Change artwork frame in an entry’s three-dot menu, or the separate Artwork frame control beside Showcase look in the artwork viewer.",
          points: [
            "Frame changes update the artwork viewer and collection card without changing Showcase lighting, glow or motion settings.",
            "The frame picker is no longer part of entry creation or Edit details. New entries inherit the account default in Showcase and remain unframed in collections until you choose a frame for them.",
            "Existing frame ownership and unlock requirements still apply.",
          ],
          where: "Entry actions and the artwork viewer",
        },
        {
          title: "See frames before you pick",
          body: "The frame picker for a single entry shows a tile for each frame you own, drawn around that entry's cover, including your default frame. It works the same in the entry menu and in the artwork viewer.",
          where: "Entry → More entry actions → Change artwork frame, or the frame button in the artwork viewer",
        },
        {
          title: "Framed header actions and smoother buttons",
          body: "Shared buttons now combine a slight hover scale and lift with a springy icon response and a crisp press compression, while keeping destructive actions restrained.",
          points: [
            "Achievements and Home in the Arcade header, Arcade in the shop header, and game navigation, sound and fullscreen buttons now use framed outline buttons instead of plain ghost text.",
            "My Day and Earned achievements on Home, Customize Home, and All experiments in the Lab use framed outline buttons as well.",
            "Switches, checkboxes, tabs, select triggers and reset icon buttons now respond on hover and press.",
          ],
          where: "Across the app",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
        {
          title: "Profile flair, themes, frames and appearance cards",
          body: "Every choice card in Customization and Settings now gives immediate visual and tactile feedback.",
          points: [
            "Avatar decoration cards, profile badges and titles lift and glow on hover, compress on press, and use theme-aware borders so they read clearly on light themes too.",
            "Theme cards, artwork frame cards and appearance choice cards highlight their radio indicator on hover and respond with a tactile press.",
            "Shortcut recorders, time-zone selectors and settings navigation tabs share the same hover and press treatment.",
          ],
          where: "Customization → Profile, Themes, Artwork frames & Appearance",
          link: { href: "/customization/profile", label: "Open Profile customization" },
        },
        {
          title: "Arcade shops, games and To Do controls",
          body: "Catalog filters, shop cards, game controls and task lists now communicate hover, active preview, locked and pressed states consistently.",
          points: [
            "In the Arcade shop and per-game shops, the card currently in the preview pane keeps an In preview badge visible, Equipped items sit in a matching pill, and locked buttons use a dashed border.",
            "Filter chips across the shops, Customization, Achievements and Version History show hover elevation, active count highlights and press scaling, and empty searches offer a framed Clear button.",
            "Sudoku's number pad, Snake's setup tiles, Coin Slots' bet pills and Spin button, and To Do's task rows, checkboxes and sidebar lists all respond smoothly to hover and press while respecting Motion: Off and reduced motion.",
          ],
          where: "Arcade shop, games & To Do",
          link: { href: "/arcade/shop", label: "Visit the Arcade shop" },
        },
      ],
    },
  },
  {
    id: "2026-11-02-product-tour",
    date: "2026-11-02",
    title: "The Tour - Amethyst in 3D",
    intro: "A new scrolling 3D tour walks through everything Amethyst does, from the Archive and To Do to every Arcade game, Coin Slots, the Vault, the Lab and customization. Anyone can watch it, signed in or not.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "The Tour", text: "Scroll through a 3D trailer with one scene per feature, each with a short explanation and a link to try it." },
      { kind: "new", feature: "Every Arcade game", text: "2048, Flutter, Snake, Sudoku, Fruit Slice and Stacker each get their own scene, followed by Coin Slots." },
      { kind: "new", feature: "Easy to find", text: "Open it from The Tour in the account menu, or from the sign-in page before you have an account." },
    ],
    details: {
      new: [
        {
          title: "A 3D tour of Amethyst",
          body: "Scrolling moves the camera from scene to scene; nothing takes over your scroll wheel. Each stop has a heading, a short description and a link to the feature.",
          points: [
            "The Archive: cover art fanning out like a shelf.",
            "To Do: a My Day list that checks itself off as you scroll.",
            "The Arcade: a row of cabinets, then one scene per game - 2048 tiles merging, Flutter flying through crystal pillars, Snake eating, Sudoku filling in, Fruit Slice cutting and Stacker trimming its tower.",
            "Coin Slots: the reels spin and land on a win.",
            "The Vault and the Lab: the vault door unlocks and the Lab's experiments play out.",
            "Customization and achievements: the cover viewer steps through every theme, and a hidden achievement flips to reveal itself.",
            "Administrators also see a link to the admin panel in its scene.",
            "The side rail jumps to any chapter; the tour ends with a button to open Amethyst or sign in.",
            "Your Motion setting is respected: with reduced motion the tour shows still scenes, and without 3D support each chapter shows an icon instead.",
          ],
          where: "Account menu → The Tour, or the sign-in page",
          link: { href: "/tour", label: "Take the tour" },
        },
      ],
    },
  },
  {
    id: "2026-11-02-forge-in-steps",
    date: "2026-11-02",
    title: "The Admin Panel - Forge in Steps",
    intro: "For administrators, the Forge now walks through one step at a time beside the always-visible code plate, panel text no longer spills out of its cards, and the 3D scene shows up reliably on desktop.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "The Forge", text: "Code name, rewards and the seal are separate steps, followed by a final Forge step to review and publish; everything fits on screen without scrolling." },
      { kind: "fixed", feature: "Panel text", text: "Large numbers shrink to fit their counters, and scrolling panels fade out inside their frames instead of running past the cut corners." },
      { kind: "fixed", feature: "Desktop display", text: "The scene no longer stays black on some desktop graphics cards; the opening plays again and buttons show clear hover, focus and pressed states." },
    ],
    details: {
      improved: [
        {
          title: "The Forge, one step at a time",
          body: "The code plate stays in view while a single panel beside it shows the current step: 1. Code name, 2. Rewards, 3. Seal (who, when and how often) and 4. Forge, the review with the hold-to-publish seal.",
          points: [
            "Reward tokens fly out of the Rewards step and float on a loop around the code plate, always in view; when you publish they sink into the phrase.",
            "The phrase on the plate updates live as you type.",
            "Back and Next buttons move between steps; Next checks the current step and points out what's missing, and the numbered step markers jump to any step and turn amber when a step needs attention.",
            "The review lists every remaining problem with a link to its step.",
            "The draft status and Discard draft now sit under the code plate; drafts still save automatically.",
          ],
          where: "Admin panel → Forge (administrators only)",
          link: { href: "/admin/new", label: "Open the Forge" },
        },
      ],
      fixed: [
        {
          title: "Text stays inside its cards",
          body: "Overview counters size long numbers to fit and switch to two rows when four in a row would be too narrow. Panels that scroll fade their content out within the frame, and the code plate scales its text to its width.",
          where: "Admin panel (administrators only)",
          link: { href: "/admin", label: "Open the admin panel" },
        },
        {
          title: "Reliable 3D scene on desktop",
          body: "On some desktop graphics cards the scene stayed black. It now renders everywhere, the opening plays, and HUD links, buttons and code rows show clear hover, focus and pressed states.",
          where: "Admin panel (administrators only)",
        },
      ],
    },
  },
  {
    id: "2026-10-31-amethyst-text-cleanup",
    date: "2026-10-31",
    title: "Amethyst Text Cleanup",
    intro: "Redundant explanatory copy is trimmed across What’s New, Arcade and Version History while release details, game controls, shop actions and demo access stay intact.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "What’s New", text: "Release titles, dates, notices, highlights and full notes now lead without repeated intro paragraphs." },
      { kind: "improved", feature: "Arcade", text: "Shop and minigame surfaces keep balances, controls, cosmetic state and purchase actions with less helper copy." },
      { kind: "improved", feature: "Version History", text: "Playable milestones are condensed while the complete commit catalog and demo actions remain." },
    ],
    details: {
      improved: [
        {
          title: "Less repeated copy",
          body: "What’s New, Arcade and Version History now emphasize release information, game controls, shop state and demo actions without repeating explanatory prose.",
          points: [
            "Historical release intro data remains stored, but release pages no longer render those paragraphs.",
            "Arcade coin balances, cosmetic search, ownership, purchase confirmations, game input and demo routing are unchanged.",
            "Version History retains its full commit catalog, filters, launch behavior and reset confirmation.",
          ],
          where: "What’s new, Arcade and Version history",
        },
      ],
    },
  },
  {
    id: "2026-10-31-sculpted-frames-beta",
    date: "2026-10-31",
    title: "Sculpted 3D Frames (Beta)",
    intro: "The first step toward truly sculpted artwork frames: in the 3D Showcase, Amethyst filigree's ornaments are now real 3D objects instead of painted lines. This is a beta and only the beginning, with far bolder frames to come.",
    icon: "palette",
    highlights: [
      { kind: "improved", feature: "Curled corners", text: "Amethyst's corner filigree is raised metal scrollwork around a faceted gem, reaching slightly past the frame's edge." },
      { kind: "improved", feature: "Crest", text: "The top crest is a faceted amethyst in a metal setting with curling wings, rising above the frame." },
      { kind: "improved", feature: "Real depth", text: "The ornaments catch the light and keep their shape as you turn the card, on portrait and square artwork alike." },
    ],
    details: {
      improved: [
        {
          title: "Amethyst filigree, sculpted",
          body: "In the 3D Showcase, Amethyst filigree's decoration is now built as real 3D ornaments that match its look in the frame picker.",
          points: [
            "Each corner curls into raised metal scrollwork with a faceted violet gem.",
            "The crest is a faceted amethyst with a metal setting, curling wings and beads, and it rises above the top of the frame.",
            "The ornaments stay dimensional at any angle, and the card is framed so they are never cut off.",
            "Your Motion setting is respected; the flat 2D view is unchanged.",
          ],
          where: "Customization → Artwork frames, then open an artwork in Showcase",
          link: { href: "/customization/frames", label: "Choose a frame" },
        },
      ],
    },
  },
  {
    id: "2026-10-31-crimson-sanctum",
    date: "2026-10-31",
    title: "The Admin Panel - Crimson Sanctum",
    intro: "For administrators, the Vault code panel is rebuilt as a real-time 3D sanctum: a huge vault sigil turns in a crimson void, and the panels float around it as true 3D objects, with a full overview, complete code management and a new Forge for creating codes.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Crimson Sanctum", text: "A live 3D scene with fog, light rays, drifting embers and a reflective floor; panels tilt toward the pointer, and moving between views is a camera flight." },
      { kind: "new", feature: "Overview and management", text: "Live counters, a 30-day redemption timeline, expiring and nearly used-up codes, an activity feed, and full editing of existing codes with their redemption history and audit log." },
      { kind: "new", feature: "The Forge", text: "Rewards become 3D tokens that fly into the core; drafts save automatically, and publishing is a hold-to-confirm charge that ends in a shockwave and the code decoding on its plate." },
    ],
    details: {
      new: [
        {
          title: "A real-time 3D dashboard",
          body: "The admin panel is now one 3D scene. Panels are real page elements placed in 3D, so text stays sharp and every field works with the keyboard and screen readers, while glass, frames, glow and light are drawn around them.",
          points: [
            "The first visit in a session plays the full opening: the sigil ignites, the ring spins up and the panels assemble from shards. Later visits play a short version, and any key or click skips it.",
            "Overview, Codes and the Forge are stations around the core; switching views flies the camera between them while panels dissolve out and in.",
            "Panels and code tablets lean toward the pointer, lift on hover and press in on click, and hold still while you type or scroll.",
            "Optional sound follows the panel's sound switch. Reduced motion and the in-app motion setting keep a still, lit scene; devices without 3D graphics get a styled flat layout with every feature.",
          ],
          where: "Admin panel (administrators only)",
          link: { href: "/admin", label: "Open the admin panel" },
        },
        {
          title: "Overview and code management",
          body: "The overview counts active codes, redemptions, coins granted and this week's redemptions, shows the last 30 days as a timeline, and lists codes that expire soon or are nearly used up, next to a live activity feed.",
          points: [
            "Codes are searchable, filterable by status and sortable. Each status has its own look: active codes pulse crimson, scheduled ones glow dimly, expired ones turn ashen, used-up ones crack and disabled ones go dark.",
            "A code's page shows its full setup, who redeemed it and when, and its audit log.",
            "Label, start, expiry, limits, audience and rewards can be edited; changes only affect future redemptions. Codes can be disabled and re-enabled, and cloned into the Forge. Drafts can be deleted after a confirmation.",
          ],
          where: "Admin panel (administrators only)",
          link: { href: "/admin/codes", label: "Open the codes" },
        },
        {
          title: "Forging and publishing codes",
          body: "The Forge collects rewards (coins, cosmetics including secret ones, and achievements), then the limits, audience, schedule and code type: a phrase, a random code or custom text.",
          points: [
            "Every reward appears as a token (a coin stack, a cosmetic card or an achievement medallion) that flies into the core; removing it ejects it again.",
            "Drafts save automatically. The review shows the most coins the code can pay out.",
            "Publishing is a hold-to-confirm charge. Only after the server confirms does the core implode and the real code decode on its plate, with a prominent Copy button; it's shown only then.",
            "If publishing fails, the core glitches, a clear message appears, and every value stays in place.",
          ],
          where: "Admin panel (administrators only)",
          link: { href: "/admin/new", label: "Open the Forge" },
        },
      ],
    },
  },
  {
    id: "2026-10-31-system-vault-console",
    date: "2026-10-31",
    title: "The Admin Panel",
    intro: "For administrators, the Vault code panel is now a single floating System window in the Vault's crimson: it unfolds from a thin strip of light, leans toward your pointer in real depth and decodes its text into place.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "System window", text: "A dark translucent window with layered crimson framing, a framed title strip and glowing bars above and below, tilting with the pointer and steadying while you type, press or scroll." },
      { kind: "improved", feature: "Builder steps", text: "Each builder step folds the window to a strip and unfolds the next one, keeping every value, selection and focus." },
      { kind: "improved", feature: "Publishing", text: "The code is revealed only after the server confirms it: the frame flares crimson, then the real code decodes with a clear Copy button." },
    ],
    details: {
      improved: [
        {
          title: "A crimson System window",
          body: "Creating and reviewing Vault codes happens in one System window: a narrow strip expands into the window, the frame lights up, a brief distortion passes and the text decodes from scrambled fragments. Every form and list on it is still a regular, accessible page element.",
          points: [
            "The first visit in a session plays the full opening, later visits a shorter one, and any key, click or the Skip button ends it. Leaving the panel from inside folds the window back into a strip.",
            "The frame, the glass and the bars sit at different depths and catch the light as the window leans toward the pointer. It steadies while you type, press or scroll; on phones it keeps its depth without hover.",
            "The window grows to fit what it shows; long lists scroll inside while the title and actions stay in place.",
            "Optional sound follows the panel's mute switch. Reduced motion and the in-app motion setting keep everything still, and devices without 3D graphics get a drawn window instead.",
          ],
          where: "Admin panel (administrators only)",
        },
        {
          title: "Building and publishing codes",
          body: "The builder keeps its steps (rewards, values and selections, eligibility and limits, review, publish); each step is its own state of the window rather than a card inside it.",
          points: [
            "Searches, filters, cosmetic previews, achievement picks, coins, permissions, dates and limits all carry over between steps.",
            "Publishing sends the request right away. Only after the server confirms does the frame flare and the real code decode on its plate, with a prominent Copy button.",
            "If publishing fails, every value stays in place and the error stays readable; nothing is celebrated and retries never create a second code.",
          ],
          where: "Admin panel (administrators only)",
        },
      ],
    },
  },
  {
    id: "2026-10-30-vault-code-rules",
    date: "2026-10-30",
    title: "The Vault Rework",
    intro: "Secret codes in the Vault can now unlock achievements alongside coins and cosmetics, open on a set date, and be meant for specific members — and a retried redemption never counts twice.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Achievement codes", text: "A code can unlock achievements, complete with their own rewards and notifications, shown in the Vault’s reveal and access log." },
      { kind: "new", feature: "Scheduled codes", text: "Some codes open on a set date; until then the seal stays dormant." },
      { kind: "improved", feature: "Safer redemptions", text: "If your connection drops mid-redemption, trying again picks up the original result instead of redeeming twice." },
    ],
    details: {
      new: [
        {
          title: "Codes can unlock achievements",
          body: "When a code includes an achievement, redeeming it unlocks that achievement for you, with its usual one-time reward and unlock notification. The reveal and your access log list it next to any coins and cosmetics.",
          points: [
            "Achievements you already have stay exactly as they were, with their original unlock date; nothing is granted twice.",
            "Cosmetics you already own are kept and the code still opens.",
            "Coins from codes never count toward the 600-coin daily earning limit.",
          ],
          where: "The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Scheduled and limited codes",
          body: "A code may open on a specific date, close on another, or be meant for certain members only. A few codes can even be redeemed more than once per account.",
          where: "The Vault",
        },
      ],
      improved: [
        {
          title: "Retries never redeem twice",
          body: "Each redemption attempt carries its own identifier. If the answer gets lost and you try the same code again, the Vault shows the original result instead of granting it a second time.",
        },
      ],
    },
  },
  {
    id: "2026-10-30-achievement-rewards",
    date: "2026-10-30",
    title: "Achievement Rewards",
    intro: "Every achievement in your cabinet now grants a one-time reward: coins for ordinary milestones, and exclusive artwork frames, avatar decorations, profile badges and titles for major feats.",
    icon: "trophy",
    highlights: [
      { kind: "new", feature: "Milestone rewards", text: "Ordinary achievements grant 30–75 coins; significant milestones grant 100–150 coins and 13 achievement-exclusive frames, decorations, badges and titles." },
      { kind: "new", feature: "Hidden milestones", text: "Secret achievements stay masked in your cabinet and search until you discover and unlock them." },
      { kind: "improved", feature: "Coordinated celebrations", text: "Unlock notifications reveal the medal alongside its coin payout and real cosmetic artwork, with a one-click Equip action and a grouped summary for backfilled milestones." },
      { kind: "improved", feature: "Reward & source filters", text: "Filter achievements by reward type, and filter Artwork frames, Profile decorations, Badges & titles and the Arcade shop to achievement-exclusive items." },
    ],
    details: {
      new: [
        {
          title: "Coins and exclusive cosmetics for every achievement",
          body: "Each achievement now grants a deliberate one-time reward verified by the server. Ordinary milestones award 30–75 Arcade coins, while capstone challenges across 2048, Flutter, Snake, Hard Sudoku, Fruit Slice, Tower Stacker, your Archive and Discovery unlock 13 exclusive items — including the Obsidian relic and Celestial prism artwork frames, the Archivist’s plume and Champion’s halo avatar decorations, four profile badges and five profile titles.",
          points: [
            "Every achievement reward is granted at most once per account and recorded in your wallet ledger as an Achievement transaction.",
            "Milestone coins are exempt from the 600-coin daily play and Coin Slots limit: reaching the daily play cap never clips an achievement reward, and achievement coins don’t reduce your daily play room.",
            "If you already own a reward item when a milestone is granted, ownership is preserved without duplicate grants or synthetic coin compensation.",
            "Previously unlocked achievements are automatically backfilled so existing accounts receive their full historical coins and cosmetics.",
          ],
          where: "Home → Achievements",
          link: { href: "/achievements", label: "Open Achievements" },
        },
        {
          title: "Hidden discovery achievements",
          body: "Secret milestones stay genuinely hidden — their name, goal, icon and reward are masked on cards, detail views and search until you meet their reveal condition.",
          where: "Achievements → Discovery",
          link: { href: "/achievements", label: "Explore your cabinet" },
        },
      ],
      improved: [
        {
          title: "Coordinated reward reveal & one-click Equip",
          body: "When you earn an achievement, the celebration reveals both the medal and its granted coins or cosmetic artwork, with a button to equip a newly unlocked frame, decoration, badge or title on the spot. Multiple backfilled milestones are grouped into a single summary notification instead of playing back-to-back.",
          where: "Achievements → select any earned medal",
          link: { href: "/achievements", label: "View your medals" },
        },
        {
          title: "Reward filters and achievement-exclusive views",
          body: "Narrow the achievement cabinet by Coins, Frames & decorations or Badges & titles alongside status, group, game and search. In Customization (Artwork frames and Profile) and the Arcade shop, a dedicated Achievements filter lets you browse and equip milestone-exclusive cosmetics.",
          where: "Customization → Profile, Customization → Artwork frames, and Arcade → Shop",
          link: { href: "/customization/profile", label: "Open Profile customization" },
        },
      ],
    },
  },
  {
    id: "2026-10-30-version-history",
    date: "2026-10-30",
    title: "Version History & Demos",
    intro: "Browse every retained commit in Amethyst’s history and step into five prepared historical milestones as isolated, fresh-account demos.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Commit catalog", text: "All 60 retained commits across branches and tags, with search, pagination, milestone labels, full SHAs and commit dates distinguished from verified release dates." },
      { kind: "new", feature: "Milestone demos", text: "Five prepared eras of Amethyst run their original interfaces and database schemas in isolated environments." },
      { kind: "new", feature: "Fresh accounts & reset", text: "Each visitor gets a separate demo workspace per enabled commit that persists for 24 hours and can be reset with confirmation at any time." },
      { kind: "improved", feature: "Clear demo states", text: "Every commit is marked Available Demo, Not Prepared or Unavailable with the reason why." },
    ],
    details: {
      new: [
        {
          title: "Complete commit catalog",
          body: "Version history lists every retained commit reachable from the repository’s branches and tags, deduplicated by its full 40-character SHA. Search by SHA, title, milestone, release or schema migration, filter by demo state or milestones, and page through the history.",
          points: [
            "Commit dates are shown alongside verified production release dates and link to the corresponding release notes when available.",
            "Each commit is explicitly marked Available Demo, Not Prepared or Unavailable with a short explanation. Listing a commit never implies it has a playable demo.",
          ],
          where: "Account menu → Version history, or What’s new → Version history",
          link: { href: "/version-history", label: "Open Version history" },
        },
        {
          title: "Five playable historical milestones",
          body: "Five milestones are prepared as interactive demos running their original code and matching database migrations: the original Amethyst Archives launch (3c27ef5), User-Created Collections (7ec9aa4), the first Home Dashboard & Five Themes (03070fc), Readable URLs, 3D Showcase & the Arcade Hall (3882439), and the Tasks Workspace with the Archive | Tasks switcher (688565d).",
          points: [
            "Each enabled demo runs on its own origin with its own database schema, scoped cookies and isolated local storage.",
            "External artwork and account emails are safely contained inside the demo environment, and demos never touch your real account, private files or coin balance.",
            "A compact demo bar in the corner shows the commit SHA, retention period, Reset Demo and a direct link back to current Amethyst.",
          ],
          where: "Version history → Playable historical milestones",
          link: { href: "/version-history", label: "Explore milestone demos" },
        },
        {
          title: "Fresh-account workspaces and Reset Demo",
          body: "Opening an enabled milestone gives you a fresh demo account starting with that version’s own defaults. Create collections, entries, folders, notes, checklists or tasks wherever that version supported them, and your changes stay across navigation and reloads for 24 hours.",
          points: [
            "Reset Demo asks for confirmation first and clears only your demo workspace for that specific commit.",
            "Other visitors, other historical versions and your real Amethyst account are never affected.",
          ],
          link: { href: "/version-history", label: "Open Version history" },
        },
      ],
    },
  },
  {
    id: "2026-10-30-vault-forged",
    date: "2026-10-30",
    title: "The Vault, forged in 3D",
    intro: "The Vault is now a real 3D artifact: a black-metal seal with crimson light in its seams, an iris door that physically opens and an access console you type into directly.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "Summoning", text: "The vault rises out of the dark while its access console flies together piece by piece and powers on. Any key or tap skips straight in." },
      { kind: "improved", feature: "Access console", text: "The code panel is part of a physical console that leans toward your pointer, holds still while you type and is linked to the vault." },
      { kind: "improved", feature: "Unlocking", text: "A correct code lines up the rings, pulls back the locks and swings the iris open before your rewards fly out of its core." },
      { kind: "improved", feature: "Answers", text: "Wrong codes jam the dial, dormant codes leave the vault grey, lockdowns slam the locks shut and lost connections fill the screen with static." },
    ],
    details: {
      improved: [
        {
          title: "Summoning the Vault",
          body: "Arriving at the Vault now builds it in front of you: smoke and embers gather, the seal rises and turns into place, and the access console assembles its frame around the code panel before its screen lights up.",
          points: [
            "The full entrance plays once per visit, later visits get a short one, and nothing replays after an answer.",
            "Optional sound follows the entrance step by step and respects your Arcade sound setting and the switch on the page.",
          ],
          where: "Account menu → The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "The access console",
          body: "The code field and buttons sit on the console's screen and move with it, so they stay exactly where the console is. They are still the page's own controls, so the keyboard, screen readers and password managers work as before.",
          points: [
            "On desktop the console leans toward your pointer and edges closer when you reach for it. On phones it keeps a steady view with a gentle drift, with no hover or motion permission needed.",
            "While you check a code, the dial ratchets, the scanner sweeps the screen and energy runs down the link into the vault.",
          ],
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Opening the vault",
          body: "Once the server accepts a code, the console steps aside, the rings disengage and the iris door swings open. Your rewards then come forward out of the light as cards you can inspect, and Continue brings the console back with the result.",
          points: [
            "Rewards are only shown after the server confirms them, and a skipped or interrupted animation never hides or repeats one.",
            "Reduced motion and Motion: Off show every state at rest. Browsers without 3D graphics get the drawn seal instead.",
          ],
          link: { href: "/vault", label: "Open the Vault" },
        },
      ],
    },
  },
  {
    id: "2026-10-30-vault-rework",
    date: "2026-10-30",
    title: "The Vault, resealed",
    intro: "The Vault is now a 3D chamber you summon: a heavy red-lit vault rises out of the dark, opens for the right code and hands you what you’ve earned. Codes can now be real words.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "The Vault", text: "A 3D vault rises out of the dark when you arrive, with its code panel projected beside it. Any key or tap skips straight in." },
      { kind: "improved", feature: "Reward reveal", text: "Correct codes break the seals, open the doors and send each reward out as a card you can inspect, shown on your own avatar and covers." },
      { kind: "new", feature: "Word codes", text: "Codes can be words or phrases such as SHADOW. Letter case and extra spaces don’t matter." },
      { kind: "improved", feature: "Clear answers", text: "Wrong, expired, already-claimed, rate-limited and interrupted attempts each get their own answer." },
    ],
    details: {
      improved: [
        {
          title: "Summon the Vault",
          body: "Opening the Vault calls it up: the chamber stirs, a red aura gathers over a sigil on the floor and a thick, layered vault rises into place, its code panel locking in beside it. The full sequence plays once per visit; after that it settles in quickly, and any key, tap or Skip intro jumps straight to the code field.",
          points: [
            "The vault follows your pointer slightly on desktop and stays steady on touch screens.",
            "Optional sound: a low hum while the vault is on screen, plus mechanical sounds for each answer. It follows your Arcade sound setting and the switch on the page.",
            "Reduced motion and Motion: Off show the vault at rest with no entrance. Browsers without 3D graphics get the drawn seal instead.",
          ],
          where: "Account menu → The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Opening the vault",
          body: "Your code is sent the moment you submit it. Once the server accepts it, the seals part, the doors swing open and light floods out as each reward leaves the vault as a card. Choose a card to see it up close: decorations on your own avatar, frames around your own covers, titles on your name. Continue keeps the result on the panel, and View rewards brings the cards back.",
          points: [
            "Nothing is shown as yours until the server confirms it, and interrupting the animation never hides or repeats a reward.",
            "Wrong and expired codes, codes you’ve already claimed, too many tries and connection problems each have their own reaction, and none of them replays the unlock.",
          ],
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "Clearer answers",
          body: "The vault now tells you whether a code is wrong, whether it exists but has expired or run out, or whether your account already claimed it, without revealing anything about other codes.",
          points: [
            "If your connection drops mid-attempt, the vault checks your access log instead of asking twice. Rewards are never granted twice.",
            "Your access log lists every seal you’ve broken and what it held.",
          ],
          link: { href: "/vault", label: "Open the Vault" },
        },
      ],
      new: [
        {
          title: "Codes made of words",
          body: "Secret codes can now be words or short phrases, such as SHADOW or OPEN THE VAULT. Letter case doesn’t matter and extra spaces are ignored, so “open  the vault” works too. Codes you already have keep working exactly as before.",
          link: { href: "/vault", label: "Speak a code" },
        },
      ],
    },
  },
  {
    id: "2026-10-30-vault-lab-slots",
    date: "2026-10-30",
    title: "The Vault, the Lab and Coin Slots",
    intro: "Three hidden corners of Amethyst: a vault that opens for secret codes, a lab of ridiculous interface experiments and a slot machine for the coins you’ve earned.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "The Vault", text: "Found a secret code? Speak it to the Vault for coins, rare cosmetics, badges and titles." },
      { kind: "new", feature: "The Lab", text: "Five harmless, silly interface experiments, each with reset, exit and an easy mode." },
      { kind: "new", feature: "Coin Slots", text: "Spin the reels with earned coins, with the exact odds, payouts and your net result always shown." },
      { kind: "new", feature: "Badges & titles", text: "Wear a profile badge and title next to your name." },
    ],
    details: {
      new: [
        {
          title: "The Vault",
          body: "A hidden door that answers to secret codes. Each code opens once per account and can hold coins, exclusive avatar decorations, profile badges, titles or a bundle. Secret items stay out of the shop until you unlock them, then appear with your other cosmetics.",
          points: ["Spaces, dashes and letter case don’t matter.", "After several wrong codes the vault rests for a while.", "Your finds are listed below the door."],
          where: "Account menu → The Vault",
          link: { href: "/vault", label: "Open the Vault" },
        },
        {
          title: "The Lab",
          body: "A searchable gallery of pretend experiments: an uphill volume slider, a button that runs away, a subscription-cancellation maze, an awkward date picker and a password gauntlet. Nothing in the Lab touches your real settings, account or coins.",
          points: ["Every experiment has Reset and Exit, and Easy mode swaps in a plain, keyboard-friendly version.", "The demo tone has its own quiet volume and starts muted."],
          where: "Account menu → The Lab",
          link: { href: "/lab", label: "Visit the Lab" },
        },
        {
          title: "Coin Slots",
          body: "A three-reel machine in the Arcade that plays with coins you’ve earned. The server draws every spin when you press Spin; the paytable shows the exact chance of every line and the average return.",
          points: [
            "Bets of 1 to 5 coins, one spin per press and no autoplay.",
            "Each result shows the bet, the payout and your net profit or loss.",
            "You can wager up to 300 coins in any 24 hours. Interrupted spins are recovered without charging twice.",
            "Coins have no cash value and can’t be bought or cashed out.",
          ],
          where: "Arcade → Coin Slots",
          link: { href: "/arcade/slots", label: "Play Coin Slots" },
        },
        {
          title: "Profile badges and titles",
          body: "Badges and titles from the Vault can be worn on your profile. They show next to your name on Home and in the account menu.",
          where: "Customization → Profile",
          link: { href: "/customization/profile", label: "Choose a badge" },
        },
      ],
      improved: [
        {
          title: "One daily coin limit",
          body: "Net Coin Slots winnings share the 600-coin daily limit with game rewards, so the machine can’t be used to earn past it. Coins from Vault codes don’t count toward the limit.",
          link: { href: "/arcade/shop", label: "Open the shop" },
        },
      ],
    },
  },
  {
    id: "2026-10-30-big-lists-shops-search",
    date: "2026-10-30",
    title: "Big To Do lists, bulk actions and catalog search",
    intro: "To Do stays fast with well over a thousand tasks and lets you act on many at once. Shops and other catalogs can now be searched.",
    icon: "tasks",
    highlights: [
      { kind: "improved", feature: "To Do", text: "Only the tasks on screen are drawn, so very large lists open, scroll and respond much faster." },
      { kind: "new", feature: "Selection", text: "Select tasks with their checkbox and Shift-click to select a range, then complete, star, plan, reschedule, move or delete them together." },
      { kind: "improved", feature: "Reordering", text: "Drag tasks by their handle, see where they will land, and move a whole selection at once. The new order is saved when you drop." },
      { kind: "new", feature: "Search", text: "Game shops, the Arcade shop, games, themes, frames and achievements each have a search box that works alongside their filters." },
      { kind: "fixed", feature: "Update log", text: "Release dates now show the day each update actually went live." },
    ],
    details: {
      new: [
        {
          title: "Select many tasks",
          body: "Each task has a selection box next to its completion circle. Shift-click selects everything between your last pick and this one, in the order the list shows. Ctrl/Cmd+A selects the whole list and Escape clears the selection.",
          points: [
            "The selection bar shows how many tasks are selected and offers Complete, Star, My Day, Due date, Move to list and Delete.",
            "Delete always asks first. If some tasks can't be changed, the others still are, and you're told which failed.",
            "The selection follows tasks, not positions: sorting or filtering keeps it, and tasks that disappear leave it.",
          ],
          where: "To Do",
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Search catalogs",
          body: "Search matches names, descriptions and categories, ignores case and accents, and always covers the whole catalog. It combines with category and Owned/Not owned filters. Escape or the clear button empties it. Short pickers only get a search box once they grow long.",
          points: ["Game shops and the Arcade shop", "Arcade games", "Themes and artwork frames", "Achievements"],
          link: { href: "/arcade/shop", label: "Open the Arcade shop" },
        },
      ],
      improved: [
        {
          title: "Large lists",
          body: "To Do now draws only the tasks you can see, while filters, search, selection and bulk actions still work on every task. In a 1,250-task test list, opening the list was about eight times faster and selecting a task went from seconds to a fraction of a second.",
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Reordering",
          body: "Each task has a drag handle. A line shows where it will land, and the list scrolls when you drag near its edge. Nothing is saved until you drop, and the order is restored if saving fails. With the keyboard, Alt+Arrow keys move the focused task or the whole selection. Manual order is turned off while a sort is active.",
        },
        {
          title: "Shop entrances",
          body: "The Arcade shop introduces each game shop with that game's artwork and colors. Game shops list prices more plainly and show which item is in the preview.",
          link: { href: "/arcade/shop", label: "Open the Arcade shop" },
        },
      ],
      fixed: [
        {
          title: "Update log dates",
          body: "Several releases showed dates days or weeks in the future. Each release now shows the day it was first deployed, and dates no longer depend on your time zone.",
          link: { href: "/whats-new", label: "Open the update log" },
        },
      ],
    },
  },
  {
    id: "2026-11-13-first-load",
    date: "2026-10-30",
    title: "A Lighter Load - Performance Upgrades",
    intro: "Home gives its first screen priority, with smaller startup downloads and less unrelated background work.",
    icon: "home",
    highlights: [
      { kind: "improved", feature: "Startup", text: "Home downloads fewer scripts before its first screen is ready." },
      { kind: "improved", feature: "Navigation", text: "Home and navigation links preload their destination when you hover or focus them, rather than loading other areas during startup." },
      { kind: "improved", feature: "Upload controls", text: "Legacy storage code loads only when a legacy upload needs it, rather than during ordinary page startup." },
      { kind: "improved", feature: "Artwork", text: "Small covers, fan cards and blurred backdrops download a size that fits them, and linked artwork stays cached for weeks instead of a day." },
      { kind: "improved", feature: "Home and entries", text: "Home, collections and entry workspaces start more of their reads at once, and links to a specific file open it without an extra wait." },
      { kind: "improved", feature: "To Do", text: "Large lists update only the task that changed, long completed sections render lazily, and the notes editor loads when you open a task's notes." },
      { kind: "improved", feature: "Responsiveness", text: "Opening menus, adding items and other page changes restyle far less of the page, so interactions respond sooner on every theme and motion setting." },
    ],
    details: {
      improved: [
        {
          title: "Preloading follows your intent",
          body: "The first screen no longer competes with automatic downloads for the To Do area, entry workspaces and the update log. Destination preloading starts on pointer or keyboard intent, with normal links and client-side navigation intact.",
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "Upload code when it is needed",
          body: "The storage SDK used by legacy uploads no longer downloads just because a page has image-upload controls. R2 uploads and legacy uploads keep their existing authentication, confirmation and owner-scoped storage behavior.",
        },
        {
          title: "Right-sized, longer-lived artwork",
          body: "Home's first screen asks for roughly a sixth of the image pixels it used to. Resized copies of linked artwork refresh every 30 days (staggered) rather than daily, and sibling sizes reuse one download. Originals and the artwork viewer are unchanged.",
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "Smoother To Do",
          body: "Checking, starring or editing a task no longer re-renders every other row, and the customize-fan editor on Home loads only when you open it.",
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Less restyling per interaction",
          body: "Themes and the motion setting now apply from the page root directly, and unused component styles that watched the whole page were removed. In testing, adding an element or opening a menu went from roughly 60–130 ms of style work to under 2 ms. Themes, motion settings and every component look the same.",
          link: { href: "/settings", label: "Open Settings" },
        },
      ],
    },
  },
  {
    id: "2026-11-12-performance",
    date: "2026-10-29",
    title: "A Quicker Archive",
    intro: "Artwork loads at a size suited to its place, collection searches keep their cards ready, and long notes do less repeated work. Your originals, effects and customization stay intact.",
    icon: "sparkles",
    highlights: [
      { kind: "fixed", feature: "Private uploads", text: "Restored the production R2 configuration for previously migrated images, without moving or replacing your originals." },
      { kind: "improved", feature: "Artwork", text: "Private, cached sizes for covers, banners and avatars, with the original still available in the artwork viewer." },
      { kind: "improved", feature: "Collections and notes", text: "Less card rebuilding during search and incremental task counting while typing in long notes." },
      { kind: "fixed", feature: "To Do sync", text: "The security policy now allows the account's authenticated realtime connection, with reconnect and polling fallback preserved." },
      { kind: "improved", feature: "Opening pages and previews", text: "Independent reads run together, achievements reconcile once per version in the background, and hidden game-shop previews pause." },
    ],
    details: {
      improved: [
        {
          title: "Artwork that fits",
          body: "Covers, banners and avatars request a size suited to their displayed size and screen density. Generated sizes stay in private storage and are reused rather than rebuilt for every visit. Animated images stay animated, transparency is preserved, and full-resolution viewing still uses the original.",
          link: { href: "/collections", label: "Open your archive" },
        },
        {
          title: "Search and long notes",
          body: "Searching a collection no longer rebuilds every unchanged card when you clear a query. Long notes reuse Markdown parsing work for their task counts; local draft backups, serialized saving and version-conflict protection are unchanged.",
        },
        {
          title: "Less waiting, less background work",
          body: "Home, entry workspaces and the shop overlap independent reads. Achievement backfill no longer runs during page rendering: a versioned account check reconciles it in the background without duplicate awards. Cosmetic previews stop drawing offscreen or in hidden tabs and resume without jumping ahead, at the same visible quality and motion settings.",
          link: { href: "/arcade/shop", label: "Open the Arcade Shop" },
        },
      ],
      fixed: [
        {
          title: "Private image delivery and task updates",
          body: "Production now has the required private R2 configuration for verified uploaded images. The security policy permits only the configured Supabase project's realtime origin, restoring live To Do updates without loosening account isolation or removing offline and polling fallbacks.",
          link: { href: "/tasks", label: "Open To Do" },
        },
      ],
    },
  },
  {
    id: "2026-11-11-game-shops",
    date: "2026-10-29",
    title: "Arcade - Minigame Shops",
    intro: "Each of the six Arcade games now has its own shop of cosmetics, bought with the coins you earn by playing. They change how a game looks, never how it plays.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Game shops", text: "Skins, themes, effects, fonts and art styles for Snake, 2048, Flutter, Sudoku, Fruit Slice and Tower Stacker." },
      { kind: "new", feature: "Live previews", text: "Try anything on in an animated preview, and combine items across categories, before spending a coin." },
      { kind: "new", feature: "Shop button in every game", text: "Open the game’s shop mid-round: the game pauses and picks up exactly where you left it, with your new look applied." },
      { kind: "improved", feature: "Arcade Shop", text: "Six new buttons take you straight to each game’s shop." },
    ],
    details: {
      new: [
        {
          title: "Game shops",
          body: "Every game has its own shop with several categories, each holding seven items plus a free default you can always switch back to.",
          points: [
            "Snake: colors & patterns, map themes, eating & growth effects, and pixel, hand-drawn, clay and neon art styles.",
            "2048: tile colors & materials, board themes, number fonts, merge effects, and retro, candy, glass and wooden art styles.",
            "Flutter: playable characters, flight trails, obstacle skins and background scenery.",
            "Sudoku: board themes (including newspaper, notebook and chalkboard), number fonts, cell & grid styles and highlight colors.",
            "Fruit Slice: blades & trails, fruit skins, backgrounds, juice & particle effects, and cartoon, pixel and watercolor art styles.",
            "Tower Stacker: block colors & materials, tower themes (including skyscraper, toys and cake), scenery and perfect-placement effects.",
          ],
          where: "Arcade → any game → Shop, or Arcade Shop → Game shops",
          link: { href: "/arcade/shop", label: "Open the Arcade Shop" },
        },
        {
          title: "Buying, equipping and previews",
          body: "Picking an item only previews it. Buying needs a separate confirmation, and every purchase is a permanent unlock: equip it, switch to another or restore the default any time for free. Your items and choices are saved to your account, so they follow you to every device.",
          points: [
            "Each item shows whether it’s available, owned or equipped, and how many more coins you need if you can’t afford it yet.",
            "Art styles and other items layer together, so each thing you buy stays visible.",
            "Cosmetics never change hitboxes, speed, scoring, rewards or daily challenges, and they follow your motion settings.",
          ],
        },
      ],
    },
  },
  {
    id: "2026-11-10-sudoku-fruit-stacker",
    date: "2026-10-29",
    title: "Tower Stracker Rework & Sudoku, Fruit Slice improvements",
    intro: "Sudoku gets a daily puzzle and reliable saves, Fruit Slice gets sharper slicing, new modes and a daily run, and Tower Stacker is rebuilt in a three-quarter view with precise drops.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Daily Sudoku", text: "One puzzle a day with a single solution, the same for everyone. It resets at midnight UTC, and results are kept separately and marked as assisted if you used hints." },
      { kind: "new", feature: "Fruit Slice modes and daily run", text: "Choose Classic, Arcade or Zen, each with its own records, or play the seeded daily Arcade run." },
      { kind: "new", feature: "Daily tower and Casual rules", text: "Tower Stacker has a seeded daily tower plus Classic and Casual rule sets, each with its own records." },
      { kind: "improved", feature: "Precise slicing and stacking", text: "Fruit Slice cuts along the whole swipe, even quick ones. Tower Stacker drops blocks at the moment you press." },
      { kind: "improved", feature: "Sudoku saves", text: "Entries, pencil marks, time and hints are saved automatically and restored after a refresh. The timer only runs while the puzzle is on screen." },
    ],
    details: {
      new: [
        {
          title: "Daily Sudoku",
          body: "Open the puzzle picker and choose Daily. Everyone gets the same medium puzzle, and the picker shows when the next one arrives.",
          points: [
            "Daily progress is saved separately from your regular puzzle, and the date change never replaces a puzzle you are playing.",
            "Hints fill in one cell. Any solve that uses a hint is marked as assisted and does not count toward fastest times.",
          ],
          where: "Arcade → Sudoku → Daily",
          link: { href: "/arcade/sudoku", label: "Play Sudoku" },
        },
        {
          title: "Fruit Slice modes",
          body: "Classic: three misses or a bomb ends the round. Arcade: 60 seconds, and a bomb costs points. Zen: 90 seconds with no bombs. Daily: today's seeded Arcade run, the same for everyone, with unlimited retries.",
          where: "Arcade → Fruit Slice",
          link: { href: "/arcade/fruit-slice", label: "Play Fruit Slice" },
        },
        {
          title: "Daily tower and rule sets",
          body: "Classic and Daily never give width back. Casual widens the block again from the third perfect in a row and continues your existing records. Daily uses the same slider sequence for everyone.",
          where: "Arcade → Tower Stacker",
          link: { href: "/arcade/stacker", label: "Play Tower Stacker" },
        },
      ],
      improved: [
        {
          title: "Satisfying cuts",
          body: "Fruit splits along your swipe, with juice and a smooth blade trail. Slicing several fruit in one stroke earns a single combo bonus, and swiping no longer scrolls the page.",
        },
        {
          title: "Tower Stacker, rebuilt",
          body: "Blocks now have visible depth in a three-quarter view. Overhangs fall away, and the camera follows the tower and pulls back to show it all when the run ends.",
          points: [
            "Perfect drops snap within a small, fixed tolerance. Streaks build up feedback and sound.",
            "Retry straight from the results panel. The press that ends a run can't start the next one by accident.",
          ],
        },
      ],
    },
  },
  {
    id: "2026-10-29-private-attachment-delivery",
    date: "2026-10-29",
    title: "Private attachment delivery fixed",
    intro: "Migrated note images and uploaded artwork now load from private R2 storage consistently, while existing documents and image links stay intact.",
    icon: "image",
    highlights: [
      { kind: "fixed", feature: "Attachment delivery", text: "Verified migrated images no longer return to the old storage service because of the upload setting." },
      { kind: "improved", feature: "Private uploads", text: "New image uploads use R2 by default, with the same account-only access." },
      { kind: "improved", feature: "Safe migration", text: "Interrupted migrations can resume from verified existing copies without downloading the originals again." },
    ],
    details: {
      fixed: [
        {
          title: "Existing images keep their links",
          body: "Note embeds, covers, banners and other uploaded images use their verified R2 copies without changing your documents. Images not yet migrated retain their legacy fallback, and originals are preserved.",
        },
      ],
      improved: [
        {
          title: "Private storage, verified copies",
          body: "Attachments still require your signed-in account and use expiring private links. Migration checks file contents before switching delivery, skips verified files and safely recovers interrupted copies.",
        },
      ],
    },
  },
  {
    id: "2026-11-03-2048-flutter-daily",
    date: "2026-10-29",
    title: "2048 & Flutter Upgrades + Daily Challenges",
    intro: "2048 and Flutter each get a daily challenge. 2048 also animates more smoothly, saves unfinished rounds and offers three board sizes. Flutter's flight is fairer and pausing is safer.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Daily challenges", text: "Every player gets the same seeded 2048 board and Flutter course each day. They reset at midnight UTC, you can retry as often as you like, and each day keeps its own best." },
      { kind: "new", feature: "2048 board sizes and saves", text: "Play on 3×3, 4×4 or 5×5. Each size keeps its own best, and unfinished rounds pick up where you left off." },
      { kind: "improved", feature: "Smoother, bouncier 2048", text: "Tiles glide, squash and wobble as they land, merges pop with a thump, and quick swipes are never lost. After reaching 2048 you can keep going." },
      { kind: "improved", feature: "Fairer Flutter", text: "Flight feels the same at any frame rate, hitboxes match what you see, and the gaps ramp up gradually." },
      { kind: "improved", feature: "Safe pausing", text: "Flutter pauses when you switch away and only resumes after you press Resume and a short countdown." },
    ],
    details: {
      new: [
        {
          title: "Daily 2048 challenge",
          body: "Choose Daily above the board for a 4×4 round in which every tile appears in the same place for everyone. The board shows when the next challenge arrives.",
          points: [
            "Retry as often as you like. Your best for the day is kept separately from your regular records.",
            "An unfinished daily round is saved and can be finished even after the reset.",
          ],
          where: "Arcade → 2048 → Daily",
          link: { href: "/arcade/2048", label: "Play 2048" },
        },
        {
          title: "Daily Flutter course",
          body: "Choose Daily for the same course as everyone else, whatever your device or display. A run that starts before midnight UTC counts for the day it started.",
          where: "Arcade → Flutter → Daily",
          link: { href: "/arcade/flutter", label: "Play Flutter" },
        },
        {
          title: "2048 board sizes",
          body: "Switch between 3×3, 4×4 and 5×5. Your existing 4×4 best stays where it is, and the other sizes record their own.",
          where: "Arcade → 2048",
          link: { href: "/arcade/2048", label: "Play 2048" },
        },
        {
          title: "Saved 2048 rounds",
          body: "Your board, score and progress are saved as you play and restored when you come back, even after a refresh. Each board size and the daily challenge keep their own round, so the daily never replaces your regular game.",
          link: { href: "/arcade/2048", label: "Play 2048" },
        },
      ],
      improved: [
        {
          title: "Smoother, bouncier 2048",
          body: "Every tile now slides smoothly, even during quick moves. Moving tiles stretch, squash against whatever stops them and wobble back. Merged tiles pop out where they land, the board thumps in the direction of the move (harder for bigger tiles), and merges of 128 and up glow. A move that changes nothing gives the board a little shake. On phones that support it, merges give a light buzz. Quick moves are queued and played in order, none twice. Reduced motion keeps only gentle fades, and with animations off tiles move instantly.",
          points: [
            "Reaching 2048 is celebrated once per round. Continue keeps your board and score, or start a new game.",
            "The game ends only when no moves are left. The final board stays visible with your score, best and a button to play again.",
          ],
          link: { href: "/arcade/2048", label: "Play 2048" },
        },
        {
          title: "Fairer Flutter",
          body: "Flaps take effect immediately and only once, and the bird flies the same at any frame rate. Collisions follow the shapes you see, with a little forgiveness at the edges. The distance between gaps grows gradually, and every gap stays reachable.",
          link: { href: "/arcade/flutter", label: "Play Flutter" },
        },
        {
          title: "Safe pausing in Flutter",
          body: "The game freezes when you switch tabs, leave the window or open a menu, and time spent away doesn't count. Press Resume (or P) for a three-second countdown before play continues.",
          link: { href: "/arcade/flutter", label: "Play Flutter" },
        },
      ],
    },
  },
  {
    id: "2026-11-02-snake-speed-game-colors",
    date: "2026-10-29",
    title: "Snake Upgrades + Performance",
    intro: "Snake runs more smoothly and lets you pick a speed, and every Arcade game now has its own colors instead of following your app theme.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Smoother Snake", text: "Movement stays fluid on any display, turns register reliably, and busy boards no longer stutter." },
      { kind: "new", feature: "Speeds", text: "Choose Slow, Normal or Fast. Each speed keeps its own best, and timers and effects last just as long at every speed." },
      { kind: "improved", feature: "Game colors", text: "Snake, 2048, Flutter, Fruit Slice, Tower Stacker and Sudoku each have their own look. The Arcade menu and navigation keep your theme." },
    ],
    details: {
      new: [
        {
          title: "Snake speeds",
          body: "Pick the turtle, gauge or rabbit in the setup panel. The speed applies from the next round, and the game speeds up gradually as you eat, just like before.",
          points: [
            "Normal is the pace you already know, so your existing bests stay where they are.",
            "Slow and Fast record their own bests for every mode, mix, board size and fruit amount.",
            "Landmine fuses now count down in seconds, so they last the same at every speed.",
          ],
          where: "Arcade → Snake → Setup",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
      ],
      improved: [
        {
          title: "Smoother Snake",
          body: "The snake is drawn between moves in step with your screen's refresh rate, the board and scenery are drawn once and reused, and the setup panel no longer refreshes while you play.",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
        {
          title: "Each game has its own colors",
          body: "Snake has a green snake on a sunny board, 2048 uses its familiar tile colors, Flutter has a daytime sky with green pipes, Fruit Slice a wooden board, Tower Stacker a dusk skyline and Sudoku ink on paper. Scores, overlays and controls in each game stay readable whatever app theme you use.",
          where: "Arcade",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
      ],
    },
  },
  {
    id: "2026-11-01-snake-v2",
    date: "2026-10-29",
    title: "Snake V2: 15 New Gamemodes",
    intro: "Snake has a new hand-drawn look, an icon-based setup, many new modes you can play alone or mix in Blender, and more fruit.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "New look", text: "An expressive cartoon snake, outlined fruit and objects, and a compact icon setup with tooltips." },
      { kind: "new", feature: "Modes", text: "Peace, Wall, Portal, Two Heads, Winged, Yin Yang, Cheese, Ghost, Key, Boxes, Poison, Statue, Light, Dimension and Landmines." },
      { kind: "new", feature: "Blender", text: "Mix several modes into one round. Combinations that can't work together are greyed out with the reason." },
      { kind: "new", feature: "More fruit", text: "Lemon, pineapple, pear, peach, kiwi, blueberry, plum and mango join the menu and Fruit Salad." },
      { kind: "improved", feature: "Separate bests", text: "Every mode and every mix keeps its own best per board size and fruit amount. Wrap is now called No Borders." },
    ],
    details: {
      new: [
        {
          title: "Modes and Blender",
          body: "Pick a mode icon in the setup panel; hover or focus it for a one-line hint. Choose Blender, then tap the modes to mix.",
          points: [
            "Peace can't end your run: you pass through yourself and the edges. In a mix it overrides every danger.",
            "Wall leaves a brick per fruit, Portal opens linked portal pairs, Statue turns your tail to stone now and then. New objects never cut the board apart or appear right in front of you.",
            "Two Heads swaps head and tail on every fruit; Yin Yang steers two mirrored snakes at once.",
            "Winged fruit flies around, Key fruit waits in a locked box until you grab its key, and in Boxes you push crates onto their targets to open them.",
            "Cheese leaves safe holes in your body, Ghost makes your body passable for a few seconds, and Poison scrambles your controls for a while (the chip above the board shows the new mapping).",
            "Light only shows the area around your head, Dimension flips between two layers each time you eat, and Landmines count down while you stay in a danger zone.",
          ],
          where: "Arcade → Snake → Setup",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
      ],
      improved: [
        {
          title: "Cartoon art and icon setup",
          body: "The snake has a face that reacts to food, danger and crashes, and every fruit, rock, portal, crate and key shares the same outlined style. The setup panel uses icons instead of descriptions. Reduced motion settings turn off decorative animation.",
          where: "Arcade → Snake",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
      ],
    },
  },
  {
    id: "2026-10-31-snake-modes",
    date: "2026-10-29",
    title: "Snake: smoother play, modes, fruits and board sizes",
    intro: "Snake glides between cells, reacts when it eats or crashes, and now lets you pick a mode, a fruit, how many fruits appear and the board size before each round.",
    icon: "gamepad",
    highlights: [
      { kind: "improved", feature: "Snake feel", text: "Smooth movement, a rounded snake with a turning head, new fruit art and clear eat, grow and crash feedback." },
      { kind: "new", feature: "Modes", text: "Classic, Wrap (edges loop around), Obstacles and Timed (60 seconds)." },
      { kind: "new", feature: "Fruits", text: "Choose apple, cherry, orange, strawberry, grapes, banana, watermelon or a Fruit Salad mix." },
      { kind: "new", feature: "Fruit amount & board size", text: "Keep 1 to 12 fruits on the board at once, on a Small, Medium or Large board." },
      { kind: "improved", feature: "Separate bests", text: "Each mode, size and fruit amount keeps its own best. Your existing best stays as Classic · Medium · 1 fruit." },
    ],
    details: {
      new: [
        {
          title: "Set up your round",
          body: "One setup panel next to the board holds every option, each with a short description. Your choices are saved and restored next time. Changes made during a round apply when the next round starts.",
          points: [
            "Classic: walls end the round. Wrap: leaving one edge brings you back on the other side. Obstacles: short walls appear across the board, always leaving a path. Timed: score as much as you can in 60 seconds.",
            "Fruit Salad mixes every fruit; the chosen fruit is what you see on the board.",
            "Fruit amount presets are 1, 3, 5 and 10, or step anywhere from 1 to 12. Eaten fruit is replaced on a free cell; if the board fills up, the round ends as cleared.",
            "Boards are Small (14×14), Medium (20×20) and Large (26×26).",
          ],
          where: "Arcade → Snake → Setup",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
      ],
      improved: [
        {
          title: "Smoother, clearer Snake",
          body: "The snake now moves smoothly between cells with rounded turns and a tapered tail. Eating makes a small burst and a bulge travels down the body; crashing shows a brief shake and dims the snake. Reduced motion settings turn the extra effects off.",
          points: [
            "Quick turns are queued, so fast key presses or swipes aren't lost.",
            "The game pauses when you switch tabs or windows.",
            "Press R to restart; arrows or WASD, swipes and the on-screen pad still work.",
          ],
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
      ],
    },
  },
  {
    id: "2026-10-30-amethyst",
    date: "2026-10-29",
    title: "Meet Amethyst: chosen covers and a calmer Home",
    intro: "Amethyst Archives is now simply Amethyst. Choose the artwork each collection shows, customize Home in a roomy dialog, and enjoy clearer contrast in every theme.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Collection covers", text: "Pick and order up to 3 covers or images per collection, or reset to automatic artwork. Your entries keep their own covers." },
      { kind: "improved", feature: "Customize Home", text: "Opens in a spacious dialog with clear groups, scrolling on small screens and full keyboard support." },
      { kind: "improved", feature: "Home hub", text: "Archive, To Do and Arcade cards have matching weight, clearer status lines and a comfortable layout on phones." },
      { kind: "fixed", feature: "Contrast", text: "2048 tiles never blend into the board, and muted labels, icons, borders and warnings are easier to read in every theme." },
      { kind: "improved", feature: "Amethyst", text: "The new name covers Archive, To Do and Arcade. Links, data and preferences are unchanged." },
    ],
    details: {
      new: [
        {
          title: "Choose a collection's cover art",
          body: "Choose which artwork a collection shows on Home, on the Archive page and in the hub. Pick entry covers from that collection or add your own images, then arrange them so your favorite sits on top. A live preview shows the result before you save.",
          points: [
            "Up to 3 covers per collection, in the order you choose.",
            "“Use automatic” returns the collection to its most recently updated covers.",
            "Removing a cover here never changes or deletes the entry or its artwork.",
            "If a chosen entry is deleted, the remaining choices are kept; with none left, automatic artwork returns.",
          ],
          where: "A collection's ⋯ menu → Choose cover art",
          link: { href: "/collections", label: "Open Archive" },
        },
      ],
      improved: [
        {
          title: "Customize Home in a proper dialog",
          body: "Customize Home now opens a wide, scrollable dialog instead of a panel squeezed above your sections. Layout, Welcome and Artwork settings are grouped with clearer spacing and descriptions.",
          points: [
            "Close with the × button, Done, or Escape; focus returns to the Customize Home button.",
            "All settings and saved choices are unchanged, and changes still save as you make them.",
          ],
          where: "Home → Customize Home",
          link: { href: "/", label: "Go to Home" },
        },
        {
          title: "A more balanced Home hub",
          body: "The Archive, To Do and Arcade cards share the same structure: artwork, a title with its icon, a short description and a status line. On phones and narrow windows they stack as compact rows, and they switch to three columns once there's room.",
          link: { href: "/", label: "Go to Home" },
        },
        {
          title: "Amethyst",
          body: "Amethyst Archives is now called Amethyst, reflecting Archive, To Do and Arcade together. The Archive section keeps its name, and your links, bookmarks and settings work exactly as before.",
        },
      ],
      fixed: [
        {
          title: "Clearer contrast in every theme",
          body: "Colors now come from shared theme tokens, so text and controls stay readable whichever theme you pick.",
          points: [
            "2048 uses a neutral board and a distinct fill for every tile value, so 8 no longer blends into the background, and numbers stay readable.",
            "Sudoku conflicts show a wavy underline as well as a color.",
            "Warnings use a theme-aware amber that stays readable on light themes.",
            "Borders, input outlines, muted labels, icons and placeholders are a step stronger.",
          ],
          link: { href: "/arcade/2048", label: "Play 2048" },
        },
      ],
    },
  },
  {
    id: "2026-10-29-task-quality",
    date: "2026-10-29",
    title: "Larger task additions and clearer forms",
    intro: "Add longer task lists with visible progress, use natural list names, and get clearer feedback when something needs attention.",
    icon: "tasks",
    highlights: [
      { kind: "improved", feature: "Multi Add", text: "Add up to 10,000 tasks at a time in To Do or entry checklists, saved in batches of 500 with visible progress." },
      { kind: "improved", feature: "List names", text: "Multi-word names stay separate from list links. Surrounding whitespace is trimmed and empty names are rejected." },
      { kind: "fixed", feature: "Helpful errors", text: "Name errors appear beside the field. Connection and server failures keep your input and no longer show database details." },
      { kind: "improved", feature: "Consistent controls", text: "Aligned form controls, theme-aware borders and clearer dialogs, plus sign-in wording that reflects Archive, To Do and Arcade." },
    ],
    details: {
      improved: [
        {
          title: "Multi Add, without the 500-task ceiling",
          body: "Paste up to 10,000 tasks per addition. Tasks are saved in batches of 500, with a running saved count. Task order and completed markers are preserved in both To Do and entry checklists.",
          points: [
            "If a batch fails, the dialog keeps the unfinished tasks and shows how many are confirmed saved.",
            "Retry remaining safely reuses the failed batch rather than adding it twice, even if its earlier response was lost.",
            "Split additions larger than 10,000 tasks into separate parts. Each title can contain up to 500 characters.",
          ],
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Names are names, not addresses",
          body: "Use names such as Weekend plans or Books to read. Surrounding whitespace is trimmed on save, spaces between words are kept, and names must contain 1–120 characters without line breaks. Existing lists and their direct links are unchanged.",
          link: { href: "/tasks", label: "Open your lists" },
        },
        {
          title: "A more consistent interface",
          body: "Default buttons, inputs and selectors have matching heights, with consistent focus and validation styling. Multi Add and list dialogs work more comfortably on small screens and across themes. Sign-in and page descriptions now reflect organizing anything across Archive, To Do and Arcade.",
        },
      ],
      fixed: [
        {
          title: "Feedback you can act on",
          body: "List and group name validation appears next to the name field, without losing what you typed. Connection failures and server problems have separate messages. Database constraint details stay out of user-facing errors.",
        },
      ],
    },
  },
  {
    id: "2026-11-03-hub",
    date: "2026-10-27",
    title: "A Home hub, and a calmer To Do",
    intro: "Home now opens onto Archive, To Do and Arcade, and each area shows only its own navigation. Tasks is now called To Do, with simpler lists and a cleaner layout.",
    icon: "home",
    highlights: [
      { kind: "new", feature: "Home hub", text: "Large Archive, To Do and Arcade cards near the top of Home, each with a live summary. Your personal Home sections are still below." },
      { kind: "new", feature: "Archive page", text: "Collections have their own page, with buttons to create collections and entries and to arrange collections." },
      { kind: "improved", feature: "Simpler lists", text: "Inbox, All and Completed are gone. Completed tasks stay inside each list, under a section you can collapse." },
      { kind: "improved", feature: "Clear quick add", text: "In My Day, Important and Planned, quick add shows which list it adds to and lets you change it." },
      { kind: "improved", feature: "Calmer layout", text: "Simpler sidebar and task rows. Details open only when you ask, full width on phones." },
    ],
    details: {
      new: [
        {
          title: "Home is the hub",
          body: "The Archive | Tasks switch is gone. Home has a card for each area, and the logo always brings you back. Inside an area, the top bar shows where you are and only that area's navigation: the collection strip appears only in the Archive.",
          points: [
            "Archive shows your collection and entry counts and some of your covers.",
            "To Do shows how much of My Day is left.",
            "Arcade shows your coin balance.",
          ],
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "An Archive page",
          body: "All your collections, your most recent entry and the create and arrange buttons are now on one page.",
          link: { href: "/collections", label: "Open Archive" },
        },
      ],
      improved: [
        {
          title: "To Do keeps only the views you use",
          body: "My Day, Important and Planned stay, followed by your lists and groups. Inbox is no longer special. If it had tasks, it is now a normal list named Inbox that you can rename, move or delete. An empty Inbox was removed and won't come back.",
          points: [
            "Completed tasks are shown under each list, in a section you can collapse.",
            "When you add a task in a smart view, it goes to the last list you used. You can pick a different list right next to the input. If you have no lists yet, you can create one there.",
            "Old links to Inbox, All or Completed still work. They open the list named Inbox if you have one, or My Day.",
          ],
          link: { href: "/tasks", label: "Open To Do" },
        },
        {
          title: "Calmer layout",
          body: "The sidebar has clearer group headings and fewer buttons. New list is still at the bottom, and New group is in its menu. Task rows show less extra information. The details panel opens only when you select a task, and on phones it fills the screen.",
          where: "To Do",
        },
      ],
    },
  },
  {
    id: "2026-10-27-tasks",
    date: "2026-10-27",
    title: "Tasks: a to-do workspace next to your archive",
    intro: "Switch between Archive and Tasks next to the logo. Tasks has its own lists, groups and smart views, and stays in sync across your devices.",
    icon: "tasks",
    highlights: [
      { kind: "new", feature: "Lists and groups", text: "A permanent Inbox plus your own lists with icons and colors, organized into collapsible groups by drag and drop or menus." },
      { kind: "new", feature: "Task details", text: "Importance, due dates, Markdown notes, ordered steps and an optional link to an archive entry." },
      { kind: "new", feature: "Smart views", text: "My Day, Important, Planned, All and Completed gather tasks from every list without copying them." },
      { kind: "new", feature: "Fast capture and search", text: "Press Enter to add, paste several lines to add many at once, and search titles, steps and notes." },
      { kind: "new", feature: "Sync", text: "Changes from another device appear without reloading." },
    ],
    details: {
      new: [
        {
          title: "A separate Tasks workspace",
          body: "Use the Archive | Tasks switch beside the logo. Each side remembers where you were. The logo still takes you to Home. Tasks keeps its own lists, separate from entry checklists and cover progress.",
          link: { href: "/tasks", label: "Open Tasks" },
        },
        {
          title: "Lists and groups",
          body: "Every task lives in exactly one list. Inbox is always there; create, rename, color, reorder and delete your own lists, and put them in groups.",
          points: [
            "Drag lists and groups in the sidebar, or use Move up/down and Move to group from their menus. Order and collapsed groups are saved to your account.",
            "Deleting a group keeps its lists. Deleting a list asks first and says how many tasks, steps and notes go with it.",
          ],
          where: "Tasks → sidebar",
        },
        {
          title: "Tasks, steps and notes",
          body: "Open a task to edit its title, steps, due date, list, notes and linked archive entry. Completing every step offers to complete the task, but never does it on its own.",
          points: [
            "Notes use the same live Markdown editor as the archive. They save automatically and keep a local copy until saved. If another device changed them, you choose which version to keep.",
            "Reorder tasks by dragging in a list or with Alt+↑/↓. A collapsible Completed section keeps finished work out of the way.",
            "Use “Add multiple” or paste several lines; “- [x]” lines are added as completed.",
          ],
        },
        {
          title: "Smart views",
          body: "My Day holds what you pick for today, whatever the due date, and starts empty each new day. Important shows starred open tasks, Planned groups due tasks into overdue, today and later, All shows every open task, and Completed lists finished tasks by completion date.",
          points: ["Outside its own list, a task shows which list it belongs to."],
        },
      ],
      improved: [
        {
          title: "My Day on Home, and a time zone setting",
          body: "An optional My Day section can be turned on under Customize Home. A new Time zone setting decides when the day rolls over; by default it follows your device.",
          where: "Home → Customize Home; Settings → General → Date and time",
          link: { href: "/settings#time", label: "Time zone setting" },
        },
      ],
    },
  },
  {
    id: "2026-10-27-settings-customization-search",
    date: "2026-10-27",
    title: "Settings and Customization, easier to find",
    intro: "Account tools stay in Settings. Profile, themes, artwork frames and appearance now have their own Customization destination, with one search across both.",
    icon: "sparkles",
    highlights: [
      { kind: "new", feature: "Customization", text: "Find your profile and visual preferences together in the account menu. All saved choices stay as they are." },
      { kind: "new", feature: "Shared search", text: "Find sections or individual controls across both destinations, then jump straight to the matching setting." },
      { kind: "improved", feature: "Compact navigation", text: "Simpler section lists; What's new keeps its own tab, and Showcase looks and presets stay inside Showcase." },
    ],
    details: {
      improved: [{
        title: "One search, two destinations",
        body: "Search by setting name or words such as font, avatar and animation. Results identify their destination and section, and highlight the matching setting when opened. Arrow keys move through results, Enter opens one, and Escape dismisses the list. Old bookmarked preference pages redirect to their new home.",
        where: "Account menu → Settings or Customization",
        link: { href: "/customization", label: "Open Customization" },
      }],
    },
  },
  {
    id: "2026-10-27-private-image-storage",
    date: "2026-10-27",
    title: "A new private home for your images",
    intro: "Images you upload are moving to new private storage built for frequent viewing. Nothing changes in how you add, embed or view them.",
    icon: "upload",
    highlights: [
      { kind: "improved", feature: "Image storage", text: "New uploads can be stored in a private Cloudflare R2 bucket, and existing images are copied over and checked one by one." },
      { kind: "improved", feature: "Same links", text: "Note embeds, covers, banners, avatars and Home artwork keep their names and links. Nothing needs to be re-added." },
      { kind: "improved", feature: "Fewer repeat downloads", text: "Your browser reuses an image privately for several hours instead of downloading it again." },
    ],
    details: {
      improved: [
        {
          title: "Private image storage",
          body: "Uploaded images are only ever delivered to your signed-in account, through short-lived links. Images are moved only after each copy has been verified, and the originals are kept as a fallback.",
          points: [
            "Pasting, dropping and uploading images works as before, with the same formats (PNG, JPEG, GIF, WebP, AVIF, BMP) and the same 10 MB limit.",
            "Duplicate file names still get a number, like “Pasted image … 1.png”.",
            "Signing out clears cached images from this browser, so the next person to sign in never sees yours.",
            "Images linked from other websites still load through the secure image proxy and are not copied.",
          ],
          where: "Notes, covers, banners, profile picture and Home artwork",
          link: { href: "/customization/profile", label: "Open your profile" },
        },
      ],
    },
  },
  {
    id: "2026-10-24-home-cover-fan",
    date: "2026-10-24",
    title: "A cover fan you arrange yourself",
    intro: "The cover fan on Home is now your own display: pick the artwork, set the order, and enjoy a redesigned, livelier fan.",
    icon: "home",
    highlights: [
      { kind: "new", feature: "Choose your fan", text: "Pick up to 9 entry covers or your own images. Opening entries no longer changes the fan." },
      { kind: "new", feature: "Arrange the order", text: "Drag, use the arrow buttons or the keyboard, with a live preview of the fan." },
      { kind: "improved", feature: "Fan redesign", text: "Cards now have depth, shadows and a dealing entrance, and lift, straighten and shine when hovered or focused." },
    ],
    details: {
      new: [
        {
          title: "Choose your fan",
          body: "Open Customize Home, then Customize fan to search your entries with cover art, filter by collection and select several at once, or add an image by link or upload. Your choices save to your account.",
          points: [
            "Removing artwork from the fan never deletes the entry or the image.",
            "If a chosen entry is deleted, it simply leaves the fan, and nothing replaces it.",
            "With nothing chosen, Home leaves the fan out entirely.",
          ],
          where: "Home → Customize Home → Cover fan → Customize fan",
          link: { href: "/", label: "Open Home" },
        },
        {
          title: "Arrange the order",
          body: "Number 1 sits on the left. Reorder by dragging a handle, with the move buttons, or by focusing a handle and pressing the arrow keys. The preview shows exactly how the fan will look.",
          where: "Home → Customize Home → Cover fan",
        },
      ],
      improved: [
        {
          title: "Fan redesign",
          body: "The fan deals its cards in once per visit. Hovering or focusing a card lifts it upright, scales it up and sweeps a reflection across it. Artwork stays sharp, keeps its shape and uses your frames and theme colors. The fan now also fits on phones.",
          points: ["Follows your animation intensity and hover scale settings, and stays still with reduced motion.", "Cards are decorative and don't open entries."],
        },
      ],
    },
  },
  {
    id: "2026-10-24-arcade-shop",
    date: "2026-10-24",
    title: "Arcade coins and the prize shop",
    intro: "Good Arcade runs now earn coins, and a new shop trades them for artwork frames and avatar decorations.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Arcade shop", text: "Six original cosmetics: three artwork frames and three avatar decorations, previewed on your own artwork and picture before you buy." },
      { kind: "new", feature: "Coins from play", text: "All six games pay coins for qualifying runs, shown in the result card. Sudoku pays by difficulty." },
      { kind: "improved", feature: "Arcade hall", text: "The Arcade is now a hall of game cabinets, each with its own light, artwork, records and Play button." },
      { kind: "improved", feature: "Home marquee", text: "Home's Arcade link is now a small illuminated ARCADE sign that shows your coins." },
    ],
    details: {
      new: [
        {
          title: "Arcade shop",
          body: "Spend coins on Pixel Quest, Neon Marquee and Constellation frames, and Laurel wreath, Orbit ring and Gem crown avatar decorations. Preview any item on your own artwork or picture without changing what you're using. Every purchase asks you to confirm the item, price and balance afterwards, then offers Equip now or Keep for later.",
          points: [
            "Bought items are yours for good and never need buying again.",
            "Filter by frames, avatar decorations or what you own.",
            "Not enough coins, a changed price or a connection problem is always shown clearly, and no coins are taken.",
            "Cosmetics only: nothing in the shop changes how games play, and coins can't be bought with money.",
          ],
          where: "Arcade → Visit the shop",
          link: { href: "/arcade/shop", label: "Open the shop" },
        },
        {
          title: "Coins from play",
          body: "2048, Flutter, Snake, Fruit Slice and Tower Stacker pay coins for runs that reach a minimum score and length, with more for better scores up to a limit per run. Solving a Sudoku pays 20, 35 or 60 coins by difficulty. Each run or puzzle pays once, even after a reload, and play pays at most 600 coins in any 24 hours. Coins are counted from now on; earlier games don't pay retroactively.",
          points: ["The result card shows the coins earned, or why a run didn't qualify.", "The shop lists the earning rules and your recent coin history."],
          where: "Arcade",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
        {
          title: "Shop items in your settings",
          body: "Frames you own appear in Artwork frames and in each entry's frame choice, alongside the free frames and No frame. Avatar decorations are chosen in Profile and are drawn around your picture without changing it.",
          where: "Customization → Artwork frames, Customization → Profile",
          link: { href: "/customization/profile", label: "Open Profile" },
        },
      ],
      improved: [
        {
          title: "Arcade hall",
          body: "Each game sits in its own cabinet with a lit title, its artwork on a screen, your records and a Play button. A prize counter at the top shows your coins and leads to the shop. Cabinets light up on hover and hold still when animations are reduced or off.",
          where: "Home → Arcade",
          link: { href: "/arcade", label: "Open the Arcade" },
        },
        {
          title: "Home marquee",
          body: "The Arcade link on Home is now a compact ARCADE sign with tiny game artwork and your coin balance. A short light sweep plays when you point at it, and it stays still when motion is reduced. Achievements stays right next to it.",
          where: "Home",
          link: { href: "/", label: "Go Home" },
        },
      ],
    },
  },
  {
    id: "2026-10-24-update-log",
    date: "2026-10-24",
    title: "A clearer update log",
    intro: "Each update now starts with a short overview, and the full notes are one click away.",
    icon: "megaphone",
    highlights: [
      { kind: "improved", feature: "Update overview", text: "Every release shows its date, a one-line intro and a few highlights marked New, Improved or Fixed." },
      { kind: "new", feature: "Full release notes", text: "Read full update opens a page with organized sections, where to find things and links." },
      { kind: "new", feature: "Shareable links", text: "Each release has its own address you can bookmark or come back to." },
      { kind: "improved", feature: "Rewritten history", text: "Earlier updates were reorganized in this format with their original dates." },
    ],
    details: {
      new: [
        {
          title: "Full release notes",
          body: "Every release has a Read full update link that opens its own page. Notes are grouped into New features, Improvements and Fixes, and each topic says where to find the change.",
          points: ["All updates at the top takes you back to the overview.", "Newer and Older at the bottom step through releases in order."],
        },
        {
          title: "Stable, shareable addresses",
          body: "Each release page has its own address under /whats-new, so bookmarks keep working. /whats-new still opens the overview, and the megaphone in the top bar still shows a dot until you’ve opened the latest update.",
        },
      ],
      improved: [
        {
          title: "A scannable overview",
          body: "The overview shows only what you need to understand an update in seconds: its title, date, a short intro and a handful of highlights.",
          points: [
            "New, Improved and Fixed each have their own marker, explained at the top of the page.",
            "Full explanations live on the detail pages and are never expanded on the overview.",
            "On wide screens, an index beside the feed jumps straight to older releases.",
          ],
          where: "Top bar → megaphone, or Settings → What’s new",
          link: { href: "/whats-new", label: "Open the overview" },
        },
        {
          title: "Earlier updates rewritten",
          body: "All previous releases follow the same format. Dates and facts are unchanged; longer explanations moved to each release’s detail page.",
        },
      ],
    },
  },
  {
    id: "2026-10-24-make-it-yours",
    date: "2026-10-24",
    title: "Make it yours",
    intro: "Give each collection its own layout, set up a personal profile, save looks for the 3D Showcase and frame individual entries.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Collection layouts", text: "Show a collection as a cover gallery, compact list or information table." },
      { kind: "new", feature: "Personal profile", text: "A display name, picture and motto for Home and your achievement cabinet." },
      { kind: "new", feature: "3D Showcase looks", text: "Pick a built-in look for the 3D viewer or save your own presets." },
      { kind: "new", feature: "Per-entry frames", text: "Give one entry its own frame or no frame, or keep your default." },
    ],
    details: {
      new: [
        {
          title: "Collection layouts",
          body: "Each collection can use one of three layouts and remembers its own choice.",
          points: [
            "Cover gallery: the artwork-focused view you already know, and still the default.",
            "Compact list: small thumbnails with the entry details lined up.",
            "Information table: columns for title, labels and progress.",
            "Search, filters, sorting and labels work the same in every layout.",
          ],
          where: "Any collection → layout switcher next to the filters",
          link: { href: "/", label: "Choose a collection" },
        },
        {
          title: "Personal profile",
          body: "Set a display name, a profile picture and a short motto. They appear in the account menu, in your Home greeting and on your achievement cabinet.",
          points: [
            "Upload a picture or paste a link, see it previewed, and use Remove picture to clear it.",
            "Without a picture, your initials are shown.",
            "Your profile is private, and your email is only shown to you.",
          ],
          where: "Account menu → Customization → Profile",
          link: { href: "/customization/profile", label: "Edit your profile" },
        },
        {
          title: "3D Showcase looks",
          body: "Change how the 3D artwork viewer is lit and how it moves, and save the result as a preset.",
          points: [
            "Built-in looks: Classic, Neutral studio, Dramatic and Minimal. Classic matches the previous look.",
            "Fine-tune background, lighting, reflections, glow, hover tilt, follow speed and idle sway.",
            "Save your tweaks as named presets, then update, rename or delete them.",
            "Reset brings Classic back at any time.",
          ],
          where: "Collection → Showcase → artwork → sliders button",
          link: { href: "/", label: "Open your archive" },
        },
        {
          title: "Per-entry artwork frames",
          body: "When you create an entry or edit its details, choose its frame with a live preview on the entry’s artwork.",
          points: [
            "Use my default follows your account frame; choosing it again removes an override.",
            "No frame keeps the entry bare, even if you change your default later.",
            "The frame is used wherever the artwork appears: Showcase, the 3D viewer and the flat view.",
            "Existing entries keep following your account frame.",
          ],
          where: "Entry → ⋯ → Edit details → Artwork frame",
          link: { href: "/customization/frames", label: "Your default frame" },
        },
      ],
    },
  },
  {
    id: "2026-10-24-showcase-3d",
    date: "2026-10-24",
    title: "A more dimensional 3D Showcase",
    intro: "The 3D artwork viewer responds faster and presents each cover as a thicker, richly lit card.",
    icon: "sparkles",
    highlights: [
      { kind: "improved", feature: "Faster hover", text: "The card follows your pointer closely and settles smoothly when you move away." },
      { kind: "improved", feature: "Richer cards", text: "Thicker cards with rounded edges, rim lighting and colors from your theme." },
      { kind: "improved", feature: "Livelier frames", text: "Each frame has its own materials, sheen and effects in 3D." },
      { kind: "improved", feature: "Card reveal", text: "Cards glide in with a short light sweep and follow the direction you browse." },
    ],
    details: {
      improved: [
        {
          title: "Faster, steadier hover",
          body: "Hover rotation follows your pointer closely, with a slightly wider lean so the card’s depth shows.",
          points: [
            "Movement is smooth at any frame rate, and the card glides back to rest when the pointer leaves.",
            "Grabbing the card continues from where it is, without jumping.",
            "Hovering the toolbar or arrows never tilts the card.",
            "The tilt pauses while you’re zoomed in, so close inspection stays steady.",
          ],
          where: "Any collection → Showcase → open an artwork",
          link: { href: "/", label: "Choose a collection" },
        },
        {
          title: "Thicker, better-lit cards",
          body: "Cards are thicker, with rounded edges and rim lighting that catches as they turn. A soft shadow shifts with the angle, and a gentle highlight drifts across the art without washing it out. Lighting takes its colors from your theme and frame instead of always being purple.",
          where: "Showcase, or a library card → View artwork",
        },
        {
          title: "More spectacular frames",
          body: "Frames are raised above the art for real depth, and No frame stays completely bare.",
          points: [
            "Gilt: a moving metallic sheen and glinting corner studs.",
            "Amethyst: glittering facets and a crest that flashes.",
            "Holographic: a rainbow film that shifts with the angle.",
            "Aurora: its travelling thread plus a color-shifting curtain.",
          ],
          where: "Customization → Artwork frames",
          link: { href: "/customization/frames", label: "Choose a frame" },
        },
        {
          title: "Entrances and exits",
          body: "Each card glides into place as a single light sweep crosses it.",
          points: [
            "When you browse, the next card comes in from the side you’re heading to.",
            "Reset gives a quick sweep, and closing sends the card back into the scene.",
            "You can interact straight away; controls fade back while you turn the card.",
          ],
          where: "Showcase → open an artwork",
        },
        {
          title: "Motion and performance",
          body: "Your Motion setting and reduced-motion preference are respected.",
          points: [
            "Subtle shortens every animation, and Off gives a still, static inspection view.",
            "Rendering pauses when the card is still or the tab is hidden.",
            "The flat 2D view is unchanged.",
          ],
          where: "Customization → Appearance → Motion and effects",
          link: { href: "/customization/appearance#motion", label: "Adjust motion" },
        },
      ],
    },
  },
  {
    id: "2026-10-24-achievement-cabinet",
    date: "2026-10-24",
    title: "A medal cabinet for your achievements",
    intro: "Achievements move into a cabinet of dimensional medals, with a detail view and a short celebration for each unlock.",
    icon: "medal",
    notice: "Achievements left the Settings sidebar. Open them from Home or the Arcade; the celebrations toggle is now in Settings → General.",
    highlights: [
      { kind: "new", feature: "Medal cabinet", text: "Every achievement is a layered medal, with its own shape and color per group." },
      { kind: "new", feature: "Medal details", text: "Select a medal to see its goal, your progress and when you earned it." },
      { kind: "new", feature: "Unlock celebrations", text: "New medals assemble, catch the light and settle into a notification." },
      { kind: "new", feature: "Achievements on Home", text: "A link beside Arcade shows how many medals you’ve earned." },
    ],
    details: {
      new: [
        {
          title: "Medal cabinet",
          body: "Every achievement is a layered medal with a metal rim, enamel face and engraved icon.",
          points: [
            "Arcade, Archive and Discovery each have their own shape and color.",
            "Earned medals shine; locked ones rest in dark iron with their goal still readable.",
            "The header shows overall completion and progress per group.",
            "The earned, in-progress, group and game filters are still available.",
          ],
          where: "Achievements",
          link: { href: "/achievements", label: "Open the cabinet" },
        },
        {
          title: "Medal details",
          body: "Select any medal by click, tap or keyboard to see it up close: a larger badge, its description, the exact goal, your progress and the date and time you earned it.",
          points: ["Earned medals have Replay celebration, which plays the unlock again without changing anything."],
          where: "Achievements → select a medal",
          link: { href: "/achievements", label: "View achievements" },
        },
        {
          title: "Unlock celebrations",
          body: "A new medal assembles, catches the light and gives off a brief burst of sparks, then settles into a notification with View achievement and Dismiss.",
          points: [
            "Several unlocks queue one after another.",
            "It never takes focus and waits while you type or play.",
            "It follows your Motion setting and reduced-motion preference, with no sound and no flashing.",
          ],
          where: "Anywhere in the app",
        },
        {
          title: "Achievements on Home",
          body: "An Achievements link sits beside Arcade at the bottom of Home and shows how many medals you have earned.",
          where: "Home",
          link: { href: "/", label: "Go to Home" },
        },
      ],
      improved: [
        {
          title: "Settings changes",
          body: "Achievements no longer appear in the Settings sidebar; open them from Home, the Arcade or a direct link.",
          points: ["The celebrations toggle moved to a new Notifications group in Settings → General, and your existing choice is kept."],
          where: "Settings → General",
          link: { href: "/settings", label: "Adjust celebrations" },
        },
      ],
    },
  },
  {
    id: "2026-10-24-achievements",
    date: "2026-10-24",
    title: "Achievements",
    intro: "Personal milestones for the Arcade, your archive and feature discoveries, with progress and earned dates on one page.",
    icon: "trophy",
    highlights: [
      { kind: "new", feature: "Achievements", text: "Milestones across the Arcade, notes, checklists, collections, templates and the Showcase." },
      { kind: "new", feature: "Progress page", text: "Filter by earned or in progress, and narrow Arcade milestones by game." },
      { kind: "new", feature: "Unlock notifications", text: "A small notice when you earn one, never while you’re typing or playing." },
    ],
    details: {
      new: [
        {
          title: "Achievements",
          body: "Achievements recognize what you do across the six Arcade games, workspace notes and checklists, collection customization, templates, Showcase and the 3D artwork viewer.",
          points: [
            "Progress is based on saved archive state and completed game runs.",
            "Earned achievements stay earned if you later change or remove the content that proved them.",
            "There are no rewards, currencies, levels or feature unlocks.",
          ],
          where: "Achievements",
          link: { href: "/achievements", label: "View achievements" },
        },
        {
          title: "Your progress",
          body: "All milestones are grouped into Arcade, Archive and Discovery.",
          points: [
            "Filter to all, earned or in-progress achievements, and narrow Arcade milestones by game.",
            "Single-run challenges show your best qualifying run or streak.",
            "Earned milestones include their date.",
          ],
          where: "Arcade → Achievements",
          link: { href: "/achievements", label: "Open your progress" },
        },
        {
          title: "Unlock notifications",
          body: "New unlocks appear in a small queued notification when you are not typing or playing. Turning notifications off doesn’t stop milestone tracking.",
          points: ["Customize Home has an earned-achievements section, hidden until you turn it on."],
          where: "Settings → General → Notifications, or Home → Customize Home",
          link: { href: "/settings", label: "Adjust notifications" },
        },
      ],
    },
  },
  {
    id: "2026-10-24-arcade",
    date: "2026-10-24",
    title: "The Arcade",
    intro: "Six quick games for a break, with your personal bests saved to your account.",
    icon: "gamepad",
    highlights: [
      { kind: "new", feature: "Six games", text: "2048, Flutter, Snake, Sudoku, Fruit Slice and Tower Stacker, linked from the bottom of Home." },
      { kind: "new", feature: "Personal records", text: "Your best in every game is saved privately; there are no leaderboards." },
      { kind: "new", feature: "Saved Sudoku", text: "Your puzzle, notes and time are saved, so you can continue on any device." },
      { kind: "improved", feature: "Pause and sound", text: "Games pause when you switch tabs, and one button mutes all sound." },
    ],
    details: {
      new: [
        {
          title: "The Arcade",
          body: "Six quick games, each with a preview, a Play button and your personal record. Every game follows your theme, has Back to Arcade and Home links, and can go full screen.",
          where: "Home → Arcade",
          link: { href: "/arcade", label: "Open Arcade" },
        },
        {
          title: "2048",
          body: "Slide tiles with the arrow keys, WASD or a swipe. Matching tiles merge once per move, and a new tile appears only after a move that changes the board. Reach 2048 to win, then keep going or start over.",
          link: { href: "/arcade/2048", label: "Play 2048" },
        },
        {
          title: "Flutter",
          body: "Tap, click or press Space to keep a little gem-bird flying through gaps between crystal pillars. Touching a pillar or the ground ends the run, and a tap starts the next one right away.",
          link: { href: "/arcade/flutter", label: "Play Flutter" },
        },
        {
          title: "Snake",
          body: "Steer with the arrow keys or WASD, swipe on the board, or use the on-screen pad on touch screens. Eat to grow and speed up; walls and your own tail end the run. You can’t reverse straight into yourself, and the speed is the same on every screen.",
          link: { href: "/arcade/snake", label: "Play Snake" },
        },
        {
          title: "Sudoku",
          body: "Easy, Medium and Hard puzzles, each with exactly one solution.",
          points: [
            "Type or tap digits, add pencil notes (Notes mode or Shift+digit), erase and undo.",
            "Conflicts are highlighted, and givens can’t be changed.",
            "Placing a digit clears that note from the same row, column and box.",
            "The timer runs only while you play, and your fastest time is kept for each difficulty.",
            "Values, notes and time are saved as you play, so you can continue later, even on another device.",
            "Starting a new puzzle asks first if the current one isn’t finished.",
          ],
          link: { href: "/arcade/sudoku", label: "Play Sudoku" },
        },
        {
          title: "Fruit Slice",
          body: "Drag the mouse or swipe through flying fruit. Slicing three or more in one quick swipe earns a combo bonus. Missing 3 fruit ends the run, and slicing a bomb (dark, with a red cross) ends it instantly.",
          link: { href: "/arcade/fruit-slice", label: "Play Fruit Slice" },
        },
        {
          title: "Tower Stacker",
          body: "Click, tap or press Space to drop the sliding block. Only the part that overlaps the block below stays. Perfect drops keep the full width, and three or more in a row widen the block again. The camera follows your tower as it grows.",
          link: { href: "/arcade/stacker", label: "Play Tower Stacker" },
        },
        {
          title: "Personal records",
          body: "Records for every game are saved to your account and shown on each game and in the Arcade. There are no leaderboards; only you see your scores.",
        },
      ],
      improved: [
        {
          title: "Pausing and sound",
          body: "Games stay out of the way when you step away.",
          points: [
            "Action games and the Sudoku timer pause when you switch tabs or windows, and P or the Pause button pauses them yourself.",
            "Sound effects start only after you interact, and the speaker button mutes them across the Arcade.",
            "Decorative effects follow your animation setting and reduced-motion preference.",
          ],
          where: "Any game → sound and full-screen buttons",
        },
        {
          title: "Game keys",
          body: "While you play, keys such as the arrows and Space control the game instead of scrolling the page or triggering archive shortcuts. Everything works as before once you leave the game.",
        },
      ],
    },
  },
  {
    id: "2026-10-24-themes-urls",
    date: "2026-10-24",
    title: "Five new themes and readable addresses",
    intro: "Five more light and dark themes, and pages now have addresses you can read.",
    icon: "link",
    highlights: [
      { kind: "new", feature: "Five new themes", text: "Ocean Glass, Crimson Night, Monochrome OLED, Soft Sakura and Mint Paper." },
      { kind: "improved", feature: "Readable addresses", text: "Pages use names, like /collections/anime and /entries/one-piece." },
      { kind: "improved", feature: "Old links still work", text: "Old addresses and renamed pages redirect automatically." },
    ],
    details: {
      new: [
        {
          title: "Five new themes",
          body: "Your current theme stays as it is, and your own editor and heading colors still apply.",
          points: [
            "Ocean Glass: deep-sea navy with aqua and coral.",
            "Crimson Night: near-black with crimson and steel.",
            "Monochrome OLED: true black and white, no color.",
            "Soft Sakura: light blossom pink.",
            "Mint Paper: light cool mint.",
          ],
          where: "Customization → Themes",
          link: { href: "/customization/themes", label: "Open Themes" },
        },
      ],
      improved: [
        {
          title: "Readable addresses",
          body: "Collections and entries have addresses based on their names, such as /collections/anime and /entries/one-piece. Entries with the same name get a short number, like one-piece-2.",
        },
        {
          title: "Saved links keep working",
          body: "Old addresses redirect to the new ones, and renaming a collection or entry keeps its previous address pointing to it.",
        },
      ],
    },
  },
  {
    id: "2026-10-23-showcase",
    date: "2026-10-24",
    title: "Showcase and artwork frames",
    intro: "Show a collection’s artwork full screen, inspect covers as 3D cards and choose a decorative frame.",
    icon: "image",
    highlights: [
      { kind: "new", feature: "Showcase", text: "A full-screen gallery of a collection’s artwork that follows your search, filters and sort." },
      { kind: "new", feature: "Artwork viewer", text: "Open any cover full screen to zoom in and browse." },
      { kind: "new", feature: "3D cards", text: "Drag to turn and tilt artwork; pinch or scroll to zoom." },
      { kind: "new", feature: "Artwork frames", text: "Gilt, Amethyst filigree, Holographic and animated Aurora frames." },
    ],
    details: {
      new: [
        {
          title: "Showcase",
          body: "Showcase turns a collection into a full-screen gallery of its artwork, with nothing else on screen.",
          points: [
            "It shows exactly what your current search, filters and sort show.",
            "Hide titles for an even cleaner wall.",
            "Exit (or Esc) returns you to the library right where you were.",
          ],
          where: "Any collection → Showcase",
          link: { href: "/", label: "Choose a collection" },
        },
        {
          title: "Artwork viewer",
          body: "Click any artwork in Showcase, or use View artwork on a library card, to see it fitted to the full screen. Zoom in, browse with the arrows, arrow keys or a swipe, and go browser-full-screen. Opening the entry itself still works as before.",
          where: "Showcase, or a library card → View artwork",
        },
        {
          title: "3D cards",
          body: "In the viewer, artwork becomes a 3D card: drag to turn and tilt it, pinch or scroll to zoom, and Reset view to straighten it. Switch 3D off for a flat, still view; it follows your animation setting and reduced-motion preference.",
          where: "Artwork viewer → 3D",
        },
        {
          title: "Artwork frames",
          body: "Pick No frame, Gilt edge, Amethyst filigree, Holographic edge or the animated Aurora trace, previewed on your own portrait and square covers. Frames appear in Showcase and the viewer, follow the 3D card as it turns, and never cover the picture.",
          where: "Customization → Artwork frames",
          link: { href: "/customization/frames", label: "Open Artwork frames" },
        },
      ],
    },
  },
  {
    id: "2026-10-23-themes",
    date: "2026-10-23",
    title: "Themes, a calmer intro and a tighter Home",
    intro: "Five complete themes, control over the opening animation, a choosier cover fan, live search and an update log.",
    icon: "palette",
    highlights: [
      { kind: "new", feature: "Themes", text: "Amethyst, Rose Noir, Paper & Ink, Retro Terminal and Neon Arcade, with a live preview." },
      { kind: "new", feature: "Opening animation", text: "Play it every visit, once a day, once a week or never." },
      { kind: "improved", feature: "Setting resets", text: "Every setting has its own reset button and a Changed marker." },
      { kind: "improved", feature: "Live search", text: "Collection results update as you type and keep your filters." },
      { kind: "new", feature: "Update log", text: "This page, opened from the megaphone in the top bar." },
    ],
    details: {
      new: [
        {
          title: "Themes",
          body: "Amethyst (still the default), Rose Noir, Paper & Ink (a light theme), Retro Terminal and Neon Arcade. Each restyles backgrounds, surfaces, text, fonts, borders and accents, with a live preview. Your choice applies everywhere at once and follows your account.",
          where: "Customization → Themes",
          link: { href: "/customization/themes", label: "Open Themes" },
        },
        {
          title: "Opening animation frequency",
          body: "Choose how often the opening animation plays: every visit, once per day, once per week or never. Only a fresh load or reload counts as a visit.",
          points: ["Preview animation plays it without using up today’s showing."],
          where: "Customization → Appearance → Opening animation",
          link: { href: "/customization/appearance#motion", label: "Open Appearance" },
          action: "preview-intro",
        },
        {
          title: "Cover fan choice",
          body: "Pick which collections lend their artwork to the cover fan beside your greeting. Choosing none hides the fan.",
          where: "Home → Customize Home → Cover fan",
          link: { href: "/", label: "Go Home" },
        },
        {
          title: "New checklist and folder shortcuts",
          body: "New checklist and New folder keyboard shortcuts work in the open entry, next to New note. Rebind them like any other shortcut.",
          where: "Settings → Shortcuts",
          link: { href: "/settings/shortcuts", label: "Open Shortcuts" },
        },
        {
          title: "Update log",
          body: "A list of every update, available from the megaphone button in the top bar or from Settings.",
          where: "Top bar → What’s new",
        },
      ],
      improved: [
        {
          title: "Setting resets",
          body: "Every setting has its own reset button and a Changed marker when it differs from the default. Resetting never touches your entries or notes.",
          where: "Settings",
          link: { href: "/settings", label: "Open Settings" },
        },
        {
          title: "Live collection search",
          body: "Results update as you type without reloading the page, and keep your status, label and sort filters. Press Enter to search straight away.",
          where: "Any collection → Search",
        },
        {
          title: "Collection banners",
          body: "Banners are larger and framed, with the title, icon and accent set into the artwork. Collections without a banner keep a compact header.",
          where: "Any collection with a banner",
        },
        {
          title: "A tighter Home",
          body: "Home is more compact. The cover fan keeps square and portrait covers in shape, fits its column on every screen size and lifts more smoothly on hover.",
          where: "Home",
          link: { href: "/", label: "Go Home" },
        },
        {
          title: "Heading colors",
          body: "Heading colors follow the theme until you pick your own, and custom fonts and heading colors are kept when you switch themes.",
          where: "Settings → Editor → Writing",
          link: { href: "/settings/editor#writing", label: "Open Editor settings" },
        },
      ],
    },
  },
  {
    id: "2026-10-23-personalization",
    date: "2026-10-23",
    title: "A Home dashboard and much more to personalize",
    intro: "A new Home page, settings for nearly everything and collections with their own identity.",
    icon: "home",
    highlights: [
      { kind: "new", feature: "Home dashboard", text: "A greeting, cover fan, Continue card, pinned favorites, recent entries and upcoming tasks." },
      { kind: "new", feature: "Customize Home", text: "Write your own greeting, feature an entry, and reorder or hide sections." },
      { kind: "new", feature: "Collection identity", text: "Give each collection an icon, accent color, banner and description." },
      { kind: "new", feature: "Settings sidebar", text: "New pages for appearance, editor, checklists, shortcuts and startup." },
      { kind: "new", feature: "Templates", text: "Start new entries with your own folders, notes and checklists." },
    ],
    details: {
      new: [
        {
          title: "Home dashboard",
          body: "Home brings your archive together in one place.",
          points: [
            "A greeting and a cover fan of your own artwork.",
            "A Continue card for the last thing you opened.",
            "Featured, Pinned favorites, Recently opened and Your collections.",
            "Upcoming tasks and At a glance.",
          ],
          where: "Home",
          link: { href: "/", label: "Go Home" },
        },
        {
          title: "Customize Home",
          body: "Write your own greeting, feature an entry or image, and reorder or hide sections.",
          where: "Home → Customize Home",
          link: { href: "/", label: "Go Home" },
        },
        {
          title: "Collection identity",
          body: "Each collection can have an icon, accent color, banner and description.",
          where: "A collection’s menu → Edit collection",
          link: { href: "/settings/collections", label: "Open Collections" },
        },
        {
          title: "Settings sidebar",
          body: "Settings has a sidebar and new pages.",
          points: [
            "Appearance: animation level, card shine, hover size and library density.",
            "Editor: font, size, spacing, width and heading colors.",
            "Checklist behavior, rebindable keyboard shortcuts, and where the app opens.",
          ],
          where: "Settings",
          link: { href: "/settings", label: "Open Settings" },
        },
        {
          title: "Library cards",
          body: "Choose what library cards show and how pins look.",
          points: [
            "Card info presets choose between title, labels and progress.",
            "Pins can sit on the artwork, or stay in the card menu for a clean cover.",
          ],
          where: "Customization → Appearance → Library",
          link: { href: "/customization/appearance#library", label: "Open Appearance" },
        },
        {
          title: "Workspace templates",
          body: "Start new entries with your own folders, notes and checklists.",
          where: "Settings → Templates",
          link: { href: "/settings/templates", label: "Open Templates" },
        },
        {
          title: "Smaller additions",
          body: "A few more conveniences arrived alongside these.",
          points: [
            "Custom progress names per entry, such as “quests” instead of “tasks”.",
            "Arrange collections in the order you like, and delete a collection even when it still has entries.",
            "Add tasks adds several tasks at once, in checklists and the note editor toolbar.",
            "A short opening animation the first time you open the app each day. Click or press any key to skip it.",
          ],
        },
      ],
    },
  },
  {
    id: "2026-10-22-cover-shapes",
    date: "2026-10-22",
    title: "Cover shapes",
    intro: "Covers can be portrait or square.",
    icon: "shapes",
    highlights: [{ kind: "new", feature: "Cover shapes", text: "Choose portrait or square per entry; new entries start with the shape you used last." }],
    details: {
      new: [
        {
          title: "Portrait or square covers",
          body: "Pick a portrait or square cover for each entry. New entries start with the shape you used last.",
          where: "New entry or Edit entry → Cover",
        },
      ],
    },
  },
  {
    id: "2026-10-19-collections",
    date: "2026-10-19",
    title: "Your own collections",
    intro: "Collections are now entirely yours to create, rename and delete.",
    icon: "folder",
    highlights: [
      { kind: "new", feature: "Your own collections", text: "Create, rename and delete collections instead of using a fixed set." },
      { kind: "improved", feature: "Collection pages", text: "A cleaner look for collection pages and the collection bar." },
    ],
    details: {
      new: [
        {
          title: "Your own collections",
          body: "Create, rename and delete your own collections instead of using a fixed set.",
          where: "Top bar → New collection",
          link: { href: "/settings/collections", label: "Open Collections" },
        },
      ],
      improved: [{ title: "Collection pages", body: "A cleaner look for collection pages and the collection bar." }],
    },
  },
  {
    id: "2026-10-08-labels",
    date: "2026-10-08",
    title: "Labels per collection and per-file progress",
    intro: "Labels belong to a collection, filters match all selected labels, and you choose which files count toward progress.",
    icon: "tag",
    highlights: [
      { kind: "new", feature: "Collection labels", text: "Each collection has its own labels; filters show entries with all selected labels." },
      { kind: "new", feature: "Progress by file", text: "Choose which notes and checklists count toward an entry’s progress." },
      { kind: "fixed", feature: "Tasks in notes", text: "Tasks in Markdown notes now look the same as checklist tasks." },
    ],
    details: {
      new: [
        {
          title: "Labels per collection",
          body: "Labels are scoped to each collection, and filtering by several labels shows entries that have all of them.",
          where: "Any collection → Labels filter",
          link: { href: "/settings/labels", label: "Open Labels" },
        },
        { title: "Progress by file", body: "Choose which notes and checklists count toward an entry’s cover progress." },
      ],
      fixed: [{ title: "Tasks in notes", body: "Tasks written in Markdown notes now look the same as checklist tasks." }],
    },
  },
  {
    id: "2026-10-03-empty-workspaces",
    date: "2026-10-03",
    title: "A clean slate for new entries",
    intro: "New entries start with an empty workspace.",
    icon: "notebook",
    highlights: [{ kind: "improved", feature: "Empty workspaces", text: "New entries open with an empty workspace instead of pre-made files." }],
    details: {
      improved: [{ title: "Empty workspaces", body: "New entries open with an empty workspace instead of pre-made files." }],
    },
  },
  {
    id: "2026-10-02-uploads",
    date: "2026-10-02",
    title: "Upload your own artwork",
    intro: "Covers and banners can come straight from your device.",
    icon: "upload",
    highlights: [{ kind: "new", feature: "Artwork uploads", text: "Upload a cover or banner from your device, or paste a link as before." }],
    details: {
      new: [
        {
          title: "Artwork uploads",
          body: "Upload a cover or banner image from your device, as well as pasting a link.",
          where: "New entry or Edit entry → Cover / Banner",
        },
      ],
    },
  },
  {
    id: "2026-10-01-notes-and-labels",
    date: "2026-10-01",
    title: "Richer notes, labels and polish",
    intro: "Images and tasks inside notes, custom labels and smoother interactions.",
    icon: "notebook",
    highlights: [
      { kind: "new", feature: "Images in notes", text: "Paste, drop or embed images with ![[image]] links." },
      { kind: "new", feature: "Tasks in notes", text: "Checkboxes in notes appear as To Do-style cards." },
      { kind: "new", feature: "Custom labels", text: "Label entries and filter by label, with counts." },
      { kind: "improved", feature: "Livelier cards", text: "Library covers lift, glow and shine on hover." },
    ],
    details: {
      new: [
        { title: "Images in notes", body: "Paste or drop images into notes, or embed them with ![[image]] links." },
        { title: "Tasks in notes", body: "Task checkboxes inside notes, shown as To Do-style cards with round checks." },
        { title: "Custom labels", body: "Custom labels for entries, with a label filter that shows counts." },
        { title: "Auto-closing brackets", body: "Brackets and quotes close automatically while writing notes." },
      ],
      improved: [
        { title: "Livelier library cards", body: "Covers lift, glow and shine on hover." },
        { title: "Checklist rows", body: "Checklist task rows were redesigned." },
      ],
    },
  },
  {
    id: "2026-09-30-workspaces",
    date: "2026-10-01",
    title: "Amethyst Archives",
    intro: "A personal archive where every entry has its own workspace.",
    icon: "box",
    highlights: [
      { kind: "new", feature: "Entry workspaces", text: "Nested folders, Markdown notes and checklists that save automatically." },
      { kind: "new", feature: "Live Markdown editor", text: "Colored headings and a formatting toolbar." },
      { kind: "new", feature: "Checklists", text: "To Do-style tasks with steps, due dates and notes." },
      { kind: "new", feature: "Accounts", text: "Sign up, sign in and recover your password by email." },
    ],
    details: {
      new: [
        {
          title: "Entry workspaces",
          body: "A workspace for every entry, with nested folders, Markdown notes and checklists. Changes save automatically and unsaved drafts are recovered.",
        },
        { title: "Live Markdown editor", body: "A live Markdown editor with colored headings and a formatting toolbar." },
        { title: "Checklists", body: "To Do-style checklists with task details: steps, due dates and notes." },
        { title: "Cover artwork", body: "Cover artwork from any public image link, loaded through a secure image proxy." },
        { title: "Accounts", body: "Accounts with sign-up, sign-in and password recovery by email." },
      ],
    },
  },
];

type Consolidation = { ids: readonly [string, ...string[]]; title: string };

const CONSOLIDATIONS: readonly Consolidation[] = [
  { ids: ["2026-12-08-plinko-crash-mines", "2026-12-08-arcade-tour"], title: "Plinko, Crash, Mines and the Arcade Tour" },
  { ids: ["2026-12-04-restore-undo-saved-filters", "2026-12-04-bulk-quick-progress-palette", "2026-12-04-import-export-mobile-random", "2026-12-04-duplicates-default-views-pasted-images"], title: "Undo, bulk edits, import and export, and much more" },
  { ids: ["2026-12-03-personalization-expansion", "2026-12-03-fifty-achievements"], title: "Make Amethyst yours, plus 50 new achievements" },
  { ids: ["2026-12-03-focused-version-demos", "2026-12-03-lab-experiments", "2026-12-03-atelier-case"], title: "Playable versions, Lab experiments and the Atelier Case" },
  { ids: ["2026-11-21-minigame-shops-expansion", "2026-11-21-guess-the-new-modes", "2026-11-21-who-am-i-shop", "2026-11-21-sumbreak-shop", "2026-11-21-ascent-shop", "2026-11-21-descent-shop"], title: "Bigger game shops and new Guess The ... modes" },
  { ids: ["2026-11-20-the-ascent", "2026-11-20-the-descent", "2026-11-20-blank-atlas", "2026-11-20-detailed-worlds", "2026-11-20-guess-the", "2026-11-20-paper-trails", "2026-11-20-spin-wheel"], title: "New games: The Ascent, The Descent, Guess The ..., Paper Trails and Spin Wheel" },
  { ids: ["2026-11-20-arcade-polish", "2026-11-20-arcade-fit-screen", "2026-11-20-front-wars-shop", "2026-11-20-sumbreak-colours", "2026-11-20-who-am-i-table", "2026-11-20-streak-restore", "2026-11-20-streak-every-game"], title: "A brighter Arcade, new shops and streak moments" },
  { ids: ["2026-11-20-button-shape", "2026-11-20-todo-list-reorder", "2026-11-20-collection-film-exit", "2026-11-20-password-reset-fix"], title: "Button Shape, drag to reorder and fixes" },
  { ids: ["2026-11-19-time-machine", "2026-11-19-slim-amethyst", "2026-11-19-workspace-themes", "2026-11-19-ui-pass"], title: "The Time Machine, Slim Amethyst and a clearer look" },
  { ids: ["2026-11-19-who-am-i", "2026-11-19-sumbreak", "2026-11-19-puzzle-levels"], title: "Who Am I?, Sumbreak and puzzle levels" },
  { ids: ["2026-11-19-front-wars-battles", "2026-11-19-front-wars-fronts", "2026-11-19-front-wars-arsenal"], title: "Front Wars: battles, fronts and an arsenal" },
  { ids: ["2026-11-18-front-wars", "2026-11-18-arcade-categories", "2026-11-18-admin-dashboard-flashy"], title: "Front Wars, Arcade categories and a flashy Admin Dashboard" },
  { ids: ["2026-11-15-admin-player-tools", "2026-11-14-admin-dashboard-blockers"], title: "Admin Dashboard: player tools and content blockers" },
  { ids: ["2026-11-12-admin-dashboard", "2026-11-12-mobile-fixes"], title: "The Admin Dashboard, also on phones" },
  { ids: ["2026-11-12-coin-slots-rework", "2026-11-12-quality-of-life"], title: "Coin Slots reworked and quality-of-life fixes" },
  { ids: ["2026-11-10-tournaments-wagers", "2026-11-10-vault-admin-colours"], title: "Tournaments, Wagers and new colours" },
  { ids: ["2026-11-07-guest-mode-quick-nav-sounds", "2026-11-07-season-pass-polish-streak-fix", "2026-11-07-lab-redesign"], title: "Guest mode, a clearer Season Pass and a new Lab" },
  { ids: ["2026-11-06-six-new-minigames", "2026-11-06-minigame-shops", "2026-11-06-space-blaster-roguelite", "2026-11-06-gem-chase-polish", "2026-11-06-zip-difficulties", "2026-11-06-tango-polish", "2026-11-06-queens-patches-polish", "2026-11-06-puzzle-hints"], title: "Six new Arcade games, more shops and puzzle polish" },
  { ids: ["2026-11-06-lootboxes", "2026-11-06-inventory", "2026-11-06-index", "2026-11-06-shop-and-case-refunds", "2026-11-06-luck-boosters", "2026-11-06-rarities-and-rare-pulls", "2026-11-06-season-pass-and-quests"], title: "Lootboxes, the Shop, the Index and the Season Pass" },
  { ids: ["2026-11-06-site-refresh", "2026-11-06-flashy-update", "2026-11-06-scene-performance", "2026-11-06-home-default-order", "2026-11-06-tools-menu", "2026-11-06-other-settings-cutscene-archive"], title: "A fresh look, the Flashy update and smoother scenes" },
  { ids: ["2026-11-06-everyday-polish", "2026-11-06-stats-evolution", "2026-11-06-streak-flame", "2026-11-06-snake-blender-unranked", "2026-11-06-profile-banners-frames"], title: "Everyday fixes, Stats history and profile looks" },
  { ids: ["2026-11-05-profile-showcase", "2026-11-05-multiple-badges", "2026-11-05-member-profiles", "2026-11-05-quick-notes-and-stats"], title: "Your profile and personal tools" },
  { ids: ["2026-11-05-arcade-streaks", "2026-11-05-sudoku-sizes", "2026-11-05-snake-daily", "2026-11-05-visible-achievements", "2026-11-05-arcade-leaderboards", "2026-11-05-arcade-trophy-door"], title: "The Arcade: play, compete and earn" },
  { ids: ["2026-11-05-early-history-previews", "2026-11-05-launch-preview", "2026-11-05-public-version-history", "2026-11-05-version-history-chronometer"], title: "Explore Amethyst history" },
  { ids: ["2026-11-05-forge-publish-sequence", "2026-11-05-vault-redemption-fix", "2026-11-05-special-page-designs", "2026-11-04-vault-unlock"], title: "The Vault and Admin Panel" },
  { ids: ["2026-11-04-vault-transmission", "2026-11-04-tour-transitions"], title: "The Vault and The Tour" },
  { ids: ["2026-11-03-ten-more-frames", "2026-11-03-themes-frames-and-polish"], title: "Themes, frames and a richer feel" },
  { ids: ["2026-11-02-product-tour", "2026-11-02-forge-in-steps"], title: "The Tour and the Forge" },
  { ids: ["2026-10-31-amethyst-text-cleanup", "2026-10-31-sculpted-frames-beta"], title: "Text polish and sculpted frames" },
  { ids: ["2026-10-31-crimson-sanctum", "2026-10-31-system-vault-console"], title: "The Admin Panel, brought to life" },
  { ids: ["2026-10-30-vault-code-rules", "2026-10-30-achievement-rewards", "2026-10-30-vault-forged", "2026-10-30-vault-rework", "2026-10-30-vault-lab-slots"], title: "Vault codes and achievement rewards" },
  { ids: ["2026-10-30-big-lists-shops-search", "2026-11-13-first-load"], title: "A quicker, clearer Archive" },
  { ids: ["2026-11-12-performance", "2026-10-29-private-attachment-delivery", "2026-10-30-amethyst", "2026-10-29-task-quality"], title: "Archive, artwork and task improvements" },
  { ids: ["2026-11-11-game-shops", "2026-11-10-sudoku-fruit-stacker", "2026-11-03-2048-flutter-daily", "2026-11-02-snake-speed-game-colors", "2026-11-01-snake-v2", "2026-10-31-snake-modes"], title: "Arcade games, shops and Snake modes" },
  { ids: ["2026-11-03-hub", "2026-10-27-tasks"], title: "A home for your tasks and Archive" },
  { ids: ["2026-10-27-settings-customization-search", "2026-10-27-private-image-storage"], title: "Customization and private artwork" },
  { ids: ["2026-10-24-home-cover-fan", "2026-10-24-make-it-yours", "2026-10-24-showcase-3d", "2026-10-24-themes-urls", "2026-10-23-showcase"], title: "Your Archive, on display" },
  { ids: ["2026-10-24-arcade-shop", "2026-10-24-achievement-cabinet", "2026-10-24-achievements", "2026-10-24-arcade"], title: "The Arcade and Trophy Room" },
  { ids: ["2026-10-23-themes", "2026-10-23-personalization"], title: "A more personal Archive" },
  { ids: ["2026-10-01-notes-and-labels", "2026-09-30-workspaces"], title: "Workspaces, notes and labels" },
];

function consolidateReleases(releases: readonly Release[]): readonly Release[] {
  const groupedById = new Map<string, Release>();

  for (const consolidation of CONSOLIDATIONS) {
    const members = consolidation.ids.map((id) => {
      const release = releases.find((candidate) => candidate.id === id);
      if (!release) throw new Error(`Unknown changelog release in consolidation: ${id}`);
      return release;
    });
    const primary = members[0];
    if (!primary) throw new Error("A changelog consolidation must contain a release");
    if (members.some((member) => member.date !== primary.date)) {
      throw new Error(`Changelog consolidation crosses release dates: ${consolidation.ids.join(", ")}`);
    }
    if (members.some((member) => groupedById.has(member.id))) {
      throw new Error(`Changelog release appears in multiple consolidations: ${consolidation.ids.join(", ")}`);
    }

    const notices = members.flatMap((member) => member.notice ? [member.notice] : []);
    if (notices.length > 1) throw new Error(`Multiple notices need a dedicated consolidation: ${consolidation.ids.join(", ")}`);

    const details: Release["details"] = {};
    for (const kind of CHANGE_KINDS) {
      const notes = members.flatMap((member) => member.details[kind] ?? []);
      if (notes.length) details[kind] = notes;
    }

    const consolidated: Release = {
      ...primary,
      title: consolidation.title,
      intro: members.map((member) => member.intro).join(" "),
      aliases: members.slice(1).map((member) => member.id),
      notice: notices[0],
      highlights: members.flatMap((member) => member.highlights),
      details,
    };
    for (const member of members) groupedById.set(member.id, consolidated);
  }

  return releases.flatMap((release) => {
    const consolidated = groupedById.get(release.id);
    if (!consolidated) return [release];
    return consolidated.id === release.id ? [consolidated] : [];
  });
}

export const CHANGELOG = consolidateReleases(RELEASES);

export const LATEST_CHANGE_ID = CHANGELOG[0].id;

export function findRelease(id: string): { release: Release; newer?: Release; older?: Release } | null {
  const index = CHANGELOG.findIndex((release) => release.id === id || release.aliases?.includes(id));
  if (index < 0) return null;
  return { release: CHANGELOG[index], newer: CHANGELOG[index - 1], older: CHANGELOG[index + 1] };
}

export function releasePath(id: string): string {
  return `/whats-new/${id}`;
}

/** Formats a YYYY-MM-DD release date as that calendar day, independent of the viewer's time zone. */
export function formatChangeDate(date: string, style: "long" | "short" = "long"): string {
  const options: Intl.DateTimeFormatOptions = style === "long" ? { year: "numeric", month: "long", day: "numeric" } : { month: "short", day: "numeric" };
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en", { ...options, timeZone: "UTC" });
}
