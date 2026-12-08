/** Every 3D set piece the tours can show; the scene builds one per chapter (see `pieces/index.ts`). */
export type PieceId =
  | "opening"
  | "archive"
  | "power-tools"
  | "time-machine"
  | "todo"
  | "home-stats"
  | "arcade"
  | "tournaments"
  | "spin-wheel"
  | "slots"
  | "cases"
  | "inventory"
  | "season"
  | "vault"
  | "lab"
  | "profiles"
  | "customization"
  | "achievements"
  | "version-history"
  | "admin-dashboard"
  | "sanctum"
  | "closing"
  | "game-2048"
  | "game-flutter"
  | "game-snake"
  | "game-sudoku"
  | "game-fruit-slice"
  | "game-stacker"
  | "game-gem-chase"
  | "game-paper-trails"
  | "game-zip"
  | "game-patches"
  | "game-tango"
  | "game-queens"
  | "game-sumbreak"
  | "game-guess-the"
  | "game-who-am-i"
  | "game-descent"
  | "game-ascent"
  | "game-front-wars"
  | "game-space-blaster";

export type TourLink = { href: string; label: string; adminOnly?: boolean };

export type TourChapter = {
  /** Unique within its tour: the section's anchor. */
  id: string;
  piece: PieceId;
  /** Short name in the chapter rail (for a sub-beat: unused, it shares its main chapter's entry). */
  label: string;
  eyebrow: string;
  title: string;
  /** Part of the title drawn in the Amethyst gradient. */
  accent?: string;
  body: string;
  tags: string[];
  link?: TourLink;
  /** A second, quieter link next to `link`. */
  also?: TourLink;
  /** Sub-beat of another chapter (its id): shares its rail entry and number. */
  part?: string;
  /** The camera reaches this chapter by diving through the previous piece's portal (an Arcade screen). */
  dive?: boolean;
  /** Resting scroll in viewport heights plus 1.2 (default 2.3); the flight to the next chapter comes on top. */
  span?: number;
};

export type TourId = "main" | "arcade";

const MAIN_TOUR: TourChapter[] = [
  {
    id: "opening",
    piece: "opening",
    label: "Amethyst",
    eyebrow: "Amethyst",
    title: "A private world for",
    accent: "everything you keep.",
    body: "Collections, tasks, games, cases and a few secrets, gathered in one quiet place that is entirely yours.",
    tags: ["Archive", "To Do", "Arcade", "Shop & cases", "Customization"],
    span: 2,
  },
  {
    id: "archive",
    piece: "archive",
    label: "Archive",
    eyebrow: "01 · Archive",
    title: "Every collection gets",
    accent: "its own shelf.",
    body: "Shelve games, books, films or anything else. Cover art brings each entry to life, and every entry opens into a workspace of notes, checklists and tables, with [[links]] between notes and a warning before you add something twice.",
    tags: ["Collections", "Notes, tables & links", "Duplicate check"],
    link: { href: "/collections", label: "Open the Archive" },
  },
  {
    id: "power-tools",
    piece: "power-tools",
    label: "Power tools",
    eyebrow: "02 · Power tools",
    title: "Everything,",
    accent: "one keystroke away.",
    body: "The command palette reaches any page, entry or setting, and Alt+Q captures a note or task from anywhere. Select many entries to label, move or pin them at once, tick progress from the library, and let a random pick decide what's next. Changed your mind? Undo it, or bring it back from Recently deleted. Settings hold the rest: templates that start entries with folders, notes and checklists, labels for each collection, editor comfort and keyboard shortcuts.",
    tags: ["Command palette", "Quick capture", "Bulk actions", "Undo & Recently deleted", "Import & export", "Templates & shortcuts"],
    link: { href: "/recently-deleted", label: "See Recently deleted" },
  },
  {
    id: "time-machine",
    piece: "time-machine",
    label: "Time Machine",
    eyebrow: "03 · Time Machine",
    title: "Watch your archive",
    accent: "play backwards.",
    body: "The Amethyst Time Machine rewinds your whole archive or a single collection in 3D: pick a memory, watch it play back from today into the past, then return to the present.",
    tags: ["Whole archive or one collection", "3D rewind", "Memories"],
    link: { href: "/time-machine", label: "Start the Time Machine" },
    span: 2.4,
  },
  {
    id: "todo",
    piece: "todo",
    label: "To Do",
    eyebrow: "04 · To Do",
    title: "Plan the day,",
    accent: "tick it off.",
    body: "Lists and groups for everything on your plate. My Day, Important and Planned gather tasks from every list; each task holds steps, notes and a due date, can repeat on any schedule, and syncs between your devices.",
    tags: ["My Day", "Recurring tasks", "Live sync"],
    link: { href: "/tasks", label: "Open To Do" },
  },
  {
    id: "home-stats",
    piece: "home-stats",
    label: "Home & Stats",
    eyebrow: "05 · Home & Stats",
    title: "A home that",
    accent: "shows it all.",
    body: "Flashy Home turns your collections into a cinematic showcase, with widgets, Quick Notes and favorite tasks at hand. Stats chart your own archive, To Do and Arcade numbers date by date, and Amethyst Stats shows totals across everyone without naming anyone.",
    tags: ["Flashy Home", "Widgets", "Quick Notes", "Stats over time", "Amethyst Stats"],
    link: { href: "/", label: "Open Home" },
  },
  {
    id: "arcade",
    piece: "arcade",
    label: "Arcade",
    eyebrow: "06 · Arcade",
    title: "Nineteen games,",
    accent: "one arcade hall.",
    body: "Minigames for a quick break and Full Games for long sessions, playable even without an account. Every game keeps records, daily streaks and leaderboards, pays coins and has its own shop of skins, effects and art styles.",
    tags: ["Minigames & Full Games", "Daily streaks", "Leaderboards", "Game shops"],
    link: { href: "/tour/arcade", label: "Tour all 19 games" },
    also: { href: "/arcade", label: "Enter the Arcade" },
  },
  {
    id: "tournaments",
    piece: "tournaments",
    label: "Compete",
    eyebrow: "07 · Tournaments & Wagers",
    title: "Play for",
    accent: "more than a record.",
    body: "A free Daily Tournament runs on a different game every day. For something riskier, put coins on a Wager and face another player in a best-of-five.",
    tags: ["Daily Tournament", "Coin Wagers", "Best of five"],
    link: { href: "/arcade/tournaments", label: "See today's tournament" },
  },
  {
    id: "spin-wheel",
    piece: "spin-wheel",
    label: "Spin Wheel",
    eyebrow: "08 · Spin Wheel",
    title: "Can't decide?",
    accent: "Spin for it.",
    body: "Type in your own choices, spin, and let the wheel pick. Save your wheels to reuse them on any device.",
    tags: ["Your own choices", "Saved wheels"],
    link: { href: "/spin-wheel", label: "Spin a wheel" },
  },
  {
    id: "slots",
    piece: "slots",
    label: "Coin Slots",
    eyebrow: "09 · Coin Slots",
    title: "Spin the reels,",
    accent: "know the odds.",
    body: "Bet anywhere from 10 to 10,000 Arcade coins, with the exact odds, every payout and your net result always on show, and celebrations that grow with every rarer win.",
    tags: ["Exact odds", "Bets up to 10,000", "Tiered celebrations"],
    link: { href: "/arcade/slots", label: "Try Coin Slots" },
  },
  {
    id: "cases",
    piece: "cases",
    label: "Cases",
    eyebrow: "10 · Shop & Cases",
    title: "Crack open",
    accent: "a case.",
    body: "Spend coins on the Release, Rose, Star or frames-only Atelier Case, with every reward's exact odds shown up front. Nine rarities run all the way up to Amethyst, Luck Boosters tip the odds, a Secret pull or better gets its own cutscene, and duplicates refund coins.",
    tags: ["Nine rarities", "Luck Boosters", "Rare pull cutscenes"],
    link: { href: "/shop", label: "Visit the Shop" },
    span: 2.4,
  },
  {
    id: "inventory",
    piece: "inventory",
    label: "Inventory & Index",
    eyebrow: "11 · Inventory & Index",
    title: "Everything you own,",
    accent: "and what's still out there.",
    body: "The Inventory holds every item and case you own. The Index lists every item in Amethyst, marks the ones you have, and tells you exactly how to get the rest.",
    tags: ["Items & cases", "Every item listed", "How to get it"],
    link: { href: "/collection-index", label: "Browse the Index" },
    also: { href: "/inventory", label: "Open your Inventory" },
  },
  {
    id: "season",
    piece: "season",
    label: "Season Pass",
    eyebrow: "12 · Season Pass",
    title: "Quests by day,",
    accent: "rewards by tier.",
    body: "Arcade quests pay coins and Season XP, and Season XP climbs a 30-tier track of cosmetics, with an optional Premium track and tier skips bought with coins.",
    tags: ["Quests", "30 tiers", "Premium track"],
    link: { href: "/arcade/season", label: "Open the Season Pass" },
  },
  {
    id: "vault",
    piece: "vault",
    label: "The Vault",
    eyebrow: "13 · The Vault",
    title: "Speak the code,",
    accent: "open the Vault.",
    body: "Found a secret code? Say it to the Vault: its rings line up, the iris opens and coins, rare cosmetics, badges or titles fly out of its core.",
    tags: ["Secret codes", "Word codes", "Rare rewards"],
    link: { href: "/vault", label: "Visit the Vault" },
    span: 2.4,
  },
  {
    id: "lab",
    piece: "lab",
    label: "The Lab",
    eyebrow: "14 · The Lab",
    title: "Interfaces,",
    accent: "gone gently wrong.",
    body: "Ten harmless experiments: a volume slider on a hill, a button too shy to be clicked, a PIN pad that shuffles itself, a calculator that wants paperwork and more. Each has reset, exit and an easy mode.",
    tags: ["Uphill Volume", "Shuffling PIN", "Checkbox Cascade"],
    link: { href: "/lab", label: "Enter the Lab" },
  },
  {
    id: "profiles",
    piece: "profiles",
    label: "Profiles",
    eyebrow: "15 · Profiles",
    title: "Your profile,",
    accent: "as a display case.",
    body: "Arrange a showcase of what you love, wear up to five badges and a title, and dress it in a banner theme and an ornamental profile frame. It stays private until you share it.",
    tags: ["Showcase", "Five badges", "Banners & frames"],
    link: { href: "/profile", label: "Arrange your profile" },
  },
  {
    id: "customization",
    piece: "customization",
    label: "Customization",
    eyebrow: "16 · Customization",
    title: "Make it",
    accent: "unmistakably yours.",
    body: "Twenty-four themes saved as appearance profiles, an identity for every collection and a theme for every workspace, ambient scenes, sound packs, library card styles and button shapes. Or switch to Slim Amethyst for a lighter, faster edition.",
    tags: ["24 themes", "Appearance profiles", "Collection identities", "Sound packs", "Slim Amethyst"],
    link: { href: "/customization", label: "Customize Amethyst" },
    span: 2.4,
  },
  {
    id: "achievements",
    piece: "achievements",
    label: "Achievements",
    eyebrow: "17 · Achievements",
    title: "Milestones",
    accent: "that pay out.",
    body: "Achievements grant coins, and the big milestones unlock exclusive frames, decorations, badges and titles. Every milestone and its reward is visible from the start.",
    tags: ["Coin rewards", "Exclusive cosmetics", "Visible milestones"],
    link: { href: "/achievements", label: "See achievements" },
  },
  {
    id: "version-history",
    piece: "version-history",
    label: "Version History",
    eyebrow: "18 · Version History",
    title: "Every version,",
    accent: "still playable.",
    body: "The chronometer lists every commit Amethyst ever had, and 171 of them open as demos that run entirely in your browser, from the launch-era Archives to the latest release.",
    tags: ["Every commit", "171 playable demos", "No account needed"],
    link: { href: "/version-history", label: "Open Version History" },
  },
  {
    id: "admin-dashboard",
    piece: "admin-dashboard",
    label: "Admin Dashboard",
    eyebrow: "19 · Admin Dashboard",
    title: "Every lever,",
    accent: "in one geode.",
    body: "Administrators run Amethyst from the Admin Dashboard, in Standard or the gem-lit Geode design. Queue your next Lootbox opening or Coin Slots spin, give or take a player's coins, cosmetics, boosted openings and Season Pass Premium, grant or revoke admin access, and read an audit log of every change.",
    tags: ["Administrators only", "Overrides", "Players & access", "Audit log"],
    link: { href: "/admin-dashboard", label: "Open the Admin Dashboard", adminOnly: true },
  },
  {
    id: "sanctum",
    piece: "sanctum",
    label: "Code Admin",
    eyebrow: "20 · Code Admin",
    title: "Where the codes",
    accent: "are forged.",
    body: "Code Admin is the Crimson Sanctum behind the Vault: live counters for active codes, redemptions and coins granted, every code to sort and inspect, and the Forge, where rewards are sealed into a new secret code with a phrase, a random word or your own text.",
    tags: ["Administrators only", "Codes & redemptions", "The Forge"],
    link: { href: "/admin", label: "Open the Sanctum", adminOnly: true },
  },
  {
    id: "closing",
    piece: "closing",
    label: "Begin",
    eyebrow: "Amethyst",
    title: "Your world",
    accent: "is waiting.",
    body: "Your shelves, your lists, your high scores and every secret you find, all in one place that is yours alone. No account yet? Play the Arcade as a guest. Already in? What’s New tells you what changed since your last visit.",
    tags: ["Guest mode", "What’s New"],
    also: { href: "/tour/arcade", label: "Tour the Arcade" },
    span: 1.8,
  },
];

type Game = Omit<TourChapter, "piece" | "label" | "eyebrow" | "part" | "span"> & { piece: PieceId; href: string; play: string };
type Shelf = { id: string; label: string; games: Game[] };

const ARCADE_SHELVES: Shelf[] = [
  {
    id: "minigames",
    label: "Minigames",
    games: [
      {
        id: "2048",
        piece: "game-2048",
        href: "/arcade/2048",
        play: "Play 2048",
        title: "Slide, merge,",
        accent: "reach 2048.",
        body: "Slide matching tiles together on a 3×3, 4×4 or 5×5 board. Unfinished rounds pick up where you left off, and everyone shares the same daily board.",
        tags: ["Three board sizes", "Daily board", "Saved rounds"],
      },
      {
        id: "flutter",
        piece: "game-flutter",
        href: "/arcade/flutter",
        play: "Play Flutter",
        title: "Flutter",
        accent: "through the crystals.",
        body: "Tap to keep a little gem-bird aloft through the crystal pillars. Flight feels the same at any frame rate, and the daily course is the same for every player.",
        tags: ["One-tap flight", "Daily course", "Art styles"],
      },
      {
        id: "snake",
        piece: "game-snake",
        href: "/arcade/snake",
        play: "Play Snake",
        title: "Eat, grow,",
        accent: "never bite your tail.",
        body: "Pick modes like Portal, Ghost or Landmines, or mix several in the Blender. Every mode, speed, board size and fruit amount keeps its own best, and a shared challenge waits every day.",
        tags: ["Modes", "Blender", "Daily challenge"],
      },
      {
        id: "sudoku",
        piece: "game-sudoku",
        href: "/arcade/sudoku",
        play: "Play Sudoku",
        title: "Pure logic,",
        accent: "from Mini to XXL.",
        body: "Mini 4×4, Normal 9×9 or XXL 16×16 puzzles, plus one daily puzzle with a single solution for everyone. Entries, pencil marks and time are saved as you go.",
        tags: ["Three sizes", "Daily puzzle", "Pencil marks"],
      },
      {
        id: "fruit-slice",
        piece: "game-fruit-slice",
        href: "/arcade/fruit-slice",
        play: "Play Fruit Slice",
        title: "Swipe through",
        accent: "the fruit.",
        body: "Chain combos and steer clear of bombs in Classic, Arcade or Zen, or take on the seeded daily run. Cuts follow the whole swipe, even quick ones.",
        tags: ["Classic · Arcade · Zen", "Combos", "Daily run"],
      },
      {
        id: "stacker",
        piece: "game-stacker",
        href: "/arcade/stacker",
        play: "Play Tower Stacker",
        title: "Stack it",
        accent: "sky-high.",
        body: "Drop each sliding block right on top; only the overlap stays. Play Classic or Casual rules, or build the seeded daily tower.",
        tags: ["Classic & Casual", "Daily tower", "Precise drops"],
      },
      {
        id: "gem-chase",
        piece: "game-gem-chase",
        href: "/arcade/gem-chase",
        play: "Play Gem Chase",
        title: "Collect every glimmer,",
        accent: "outrun the shades.",
        body: "Sweep a glowing crystal maze clean while four shades give chase. Grab a prism and the hunters become the hunted.",
        tags: ["Crystal maze", "Four shades", "Prism power-ups"],
      },
      {
        id: "paper-trails",
        piece: "game-paper-trails",
        href: "/arcade/paper-trails",
        play: "Play Paper Trails",
        title: "Draw a loop,",
        accent: "claim the paper.",
        body: "Leave your land, draw a trail and loop back home: everything you fence in becomes yours. Cut through rivals' trails to knock them out, but keep yours safe, because one crossing ends your run.",
        tags: ["Territory", "Rivals", "One crossing ends it"],
      },
    ],
  },
  {
    id: "puzzles",
    label: "Puzzles",
    games: [
      {
        id: "zip",
        piece: "game-zip",
        href: "/arcade/zip",
        play: "Play Zip",
        title: "One path,",
        accent: "every cell.",
        body: "Draw a single path through every cell of the grid, passing the numbers in order. Four practice difficulties, an endless level ladder and hints when you're stuck.",
        tags: ["Endless levels", "Four difficulties", "Hints"],
      },
      {
        id: "patches",
        piece: "game-patches",
        href: "/arcade/patches",
        play: "Play Patches",
        title: "Stitch the grid",
        accent: "into a quilt.",
        body: "Split the grid into rectangles, one clue each, sized and shaped as it says. Live size previews show each patch as you drag it out.",
        tags: ["Endless levels", "Live previews", "Hints"],
      },
      {
        id: "tango",
        piece: "game-tango",
        href: "/arcade/tango",
        play: "Play Tango",
        title: "Suns and moons,",
        accent: "in perfect balance.",
        body: "Fill the grid so every row and column holds three suns and three moons, never three alike in a line, and respect the = and × signs between cells.",
        tags: ["Endless levels", "Balance rules", "Hints"],
      },
      {
        id: "queens",
        piece: "game-queens",
        href: "/arcade/queens",
        play: "Play Queens",
        title: "One crown",
        accent: "for every realm.",
        body: "Place one golden crown in every row, column and colour region, with no two crowns touching. Drag to erase marks when a theory falls apart.",
        tags: ["Endless levels", "Golden crowns", "Hints"],
      },
      {
        id: "sumbreak",
        piece: "game-sumbreak",
        href: "/arcade/sumbreak",
        play: "Play Sumbreak",
        title: "Merge it all",
        accent: "down to one.",
        body: "Merge equal neighbours into their sum until a single tile is left. Order is everything, and every level climbs the ladder a little higher.",
        tags: ["Endless levels", "Merge to one", "Own shop"],
      },
    ],
  },
  {
    id: "guessing",
    label: "Guessing games",
    games: [
      {
        id: "guess-the",
        piece: "game-guess-the",
        href: "/arcade/guess-the",
        play: "Play Guess The ...",
        title: "Guess the chart,",
        accent: "the flag, the price.",
        body: "Four modes built on real data: draw how a real chart carried on, name flags, size famous things against each other, and guess real, sourced prices. Each mode keeps its own best round.",
        tags: ["Chart · Flag · Size · Price", "Real data", "Own shop"],
      },
      {
        id: "who-am-i",
        piece: "game-who-am-i",
        href: "/arcade/who-am-i",
        play: "Play Who Am I?",
        title: "Everyone knows",
        accent: "but you.",
        body: "A turn-based deduction duel: your rival can see your secret Gemfolk character, but you can't. Ask questions, cross out faces and guess who you are first.",
        tags: ["Deduction duel", "Searchable questions", "Gemfolk"],
      },
      {
        id: "descent",
        piece: "game-descent",
        href: "/arcade/blank-atlas",
        play: "Play The Descent",
        title: "Sink deeper",
        accent: "with rare answers.",
        body: "Start in a sanctum floating above an endless grey fog and answer seven questions. The rarer your answer, the deeper you sink: every point takes you ten metres down.",
        tags: ["Rare answers", "Seven questions", "Leaderboard"],
      },
      {
        id: "ascent",
        piece: "game-ascent",
        href: "/arcade/the-ascent",
        play: "Play The Ascent",
        title: "Grow a beanstalk",
        accent: "into the clouds.",
        body: "The Descent turned around: plant a magic bean and give the answer most people would give. The more common it is, the higher you climb, from a cottage garden to a giant's castle.",
        tags: ["Common answers", "Beanstalk climb", "Leaderboard"],
      },
    ],
  },
  {
    id: "full-games",
    label: "Full Games",
    games: [
      {
        id: "front-wars",
        piece: "game-front-wars",
        href: "/arcade/front-wars",
        play: "Play Front Wars",
        title: "Conquer",
        accent: "the whole map.",
        body: "A territory strategy game against 84 real-country Nations and up to 400 Bots. Build Ports and Factories, send Warships and missiles, stop them with SAM Launchers, and hold 72% of the land to win.",
        tags: ["Full Game", "84 Nations", "Navy & missiles"],
      },
      {
        id: "space-blaster",
        piece: "game-space-blaster",
        href: "/arcade/space-blaster",
        play: "Play Space Blaster",
        title: "Clear the wave,",
        accent: "pick your upgrade.",
        body: "A roguelite shooter in waves: clear one, choose an upgrade and take on a tougher wave, with a Mothership boss every fifth.",
        tags: ["Full Game", "Roguelite upgrades", "Mothership bosses"],
      },
    ],
  },
];

const GAME_COUNT = ARCADE_SHELVES.reduce((sum, shelf) => sum + shelf.games.length, 0);

const ARCADE_TOUR: TourChapter[] = [
  {
    id: "arcade",
    piece: "arcade",
    label: "Arcade",
    eyebrow: "The Arcade",
    title: "Nineteen games,",
    accent: "one arcade hall.",
    body: "Quick minigames, logic puzzles, guessing games and two Full Games. Every one keeps records, daily streaks and leaderboards, pays coins and has its own shop.",
    tags: ["Minigames", "Puzzles", "Guessing games", "Full Games"],
    span: 2,
  },
  ...ARCADE_SHELVES.flatMap((shelf) =>
    shelf.games.map(({ href, play, ...game }, index): TourChapter => ({
      ...game,
      label: shelf.label,
      eyebrow: `${shelf.label} · ${index + 1} / ${shelf.games.length}`,
      link: { href, label: play },
      part: index ? `${shelf.id}-${shelf.games[0].id}` : undefined,
      id: `${shelf.id}-${game.id}`,
      dive: shelf === ARCADE_SHELVES[0] && index === 0,
      span: 2.1,
    })),
  ),
  {
    id: "closing",
    piece: "closing",
    label: "Play",
    eyebrow: "The Arcade",
    title: "Your high score",
    accent: "is waiting.",
    body: `${GAME_COUNT} games, one hall and a coin for every good run. Pick a cabinet.`,
    tags: [],
    link: { href: "/arcade", label: "Enter the Arcade" },
    also: { href: "/tour", label: "Tour all of Amethyst" },
    span: 1.8,
  },
];

export const TOURS: Record<TourId, TourChapter[]> = { main: MAIN_TOUR, arcade: ARCADE_TOUR };
