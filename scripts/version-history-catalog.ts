import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { findRelease } from "../src/lib/changelog";
import { findBrowserDemoSpec } from "../src/lib/browser-version-demos";
import {
  ENABLED_DEMO_SPECS,
  UNAVAILABLE_COMMIT_REASONS,
  browserDemoStateReason,
  redactSensitiveText,
  type CatalogRecord,
} from "../src/lib/version-history";

const REPO_ROOT = path.resolve(__dirname, "..");
const OUTPUT_PATH = path.join(REPO_ROOT, "src/lib/version-history-catalog.json");

/**
 * Mapping from full commit SHA to its verified release ID in CHANGELOG (when that commit
 * delivered or completed a public release in the update log).
 */
const COMMIT_TO_RELEASE_ID: Readonly<Record<string, string>> = {
  "3b03b39e93ba5b4eac176fd179beb89dead6889d": "2026-12-03-personalization-expansion",
  "1f2a2fccdfb4dde0a3d23de479174feef5dcb32c": "2026-12-03-fifty-achievements",
  "3f1b5c51a31aa30bc60d6fb81fc355ccf6840ed9": "2026-12-03-lab-experiments",
  "321e805b9879f236d8a4b8b882eb17ce20ff63a3": "2026-12-03-atelier-case",
  efe9a8d829ab26e2d42b5bf12dc33e4159c5e3b9: "2026-11-27-guess-the-shop",
  "6cd17b4b77e53d767ac1c5b58df421b3ffa265a5": "2026-11-25-leaderboards-tables-and-more",
  "8bac39639f2302dbf083d599851cc2b9533005b8": "2026-11-21-guess-the-new-modes",
  "75289f4d4ee406adac34fbb79bd70bbe946947de": "2026-11-21-minigame-shops-expansion",
  "1cfc6e5eb724e99169d337f7eec54b8988a81b44": "2026-11-21-who-am-i-shop",
  b8693b6e66de98764e6533db008c66d85bd0a6b7: "2026-11-21-sumbreak-shop",
  "695b33d986000f152275f2ea432be06792c64c76": "2026-11-21-ascent-shop",
  a09781b1cabcce6d5c1ab90003f8ab942914f8a0: "2026-11-21-descent-shop",
  fbaf6d3133a0b68d864b4a5786be9553e90cebfa: "2026-11-20-front-wars-shop",
  bfdb2cbe7074c0ec9f481ddf8fc9a2efeb9ec354: "2026-11-20-paper-trails",
  a4aed7b21ff3983fb51d9cb8d8caa48070c2cedc: "2026-11-20-detailed-worlds",
  ebdec7f2112800deff52df3285a932693a400fea: "2026-11-20-the-ascent",
  ed72f52056a949137b27acdfdddaed33d7fcd2d9: "2026-11-20-the-descent",
  a00d5f2680a74409d39fe166db876f45205e2344: "2026-11-20-blank-atlas",
  "15cff76f955ac941fae7416dbc8557c439075a6d": "2026-11-20-spin-wheel",
  "03c8321492a649057533cc207cde43e46f31ed2c": "2026-11-20-streak-every-game",
  b5621849e39913e83a8b581a250a1c25a75f604b: "2026-11-20-password-reset-fix",
  "6b8106ec1ead3785bf376df2caeb84729f845cdd": "2026-11-20-button-shape",
  "468e9f3277c72a4c6a4fbee738f9b0da74a8b836": "2026-11-20-who-am-i-table",
  cc672118441322527b547621d65caf85294c5f2a: "2026-11-19-who-am-i",
  "4714fc6f7b489cc8ed5f61288d1a0337c16374cd": "2026-11-19-slim-amethyst",
  "674165f443b26ee2cf7eb601062dcfe89695f1c1": "2026-11-19-workspace-themes",
  fcc645fc8a84fba9325ca5feeb2549cdb151f830: "2026-11-19-ui-pass",
  eaea936aec533d65b3ea4853881298681e9ddd30: "2026-11-19-time-machine",
  "84903e06db2076f2ae970fa8f87aae3e648ef01b": "2026-11-19-puzzle-levels",
  "29bb853f02f2d203b92f08cb8a932f74edd681ed": "2026-11-19-sumbreak",
  de02b9928c0b270e4e11b0aaf5f654d5ba9e09f0: "2026-11-19-front-wars-arsenal",
  f45bf182ef2e656a858dd4685e9c4753e9528cfb: "2026-11-19-front-wars-battles",
  "30993439b081ca65e1f50101d1ba796fc902873a": "2026-11-18-front-wars",
  c3a97d8c9732be3c17e01e3100ef2af119871757: "2026-11-18-arcade-categories",
  a326ddb5dd74549ce70b41515c4d0179ab416101: "2026-11-18-admin-dashboard-flashy",
  "8b012696cbea0a8514eb4684dadece7138ef1fbe": "2026-11-15-admin-player-tools",
  e30cd85d5bb9aa23c8312d8e90ee124f23594630: "2026-11-12-mobile-fixes",
  ebb7d857f8c2bd9568dbde37d2e1e550443b8291: "2026-11-12-admin-dashboard",
  "02e6f1d6688355bcbec2d56588ff1a83bb1330e7": "2026-11-12-coin-slots-rework",
  b592031bc20b91cd4e6a81c08b186081c54a326e: "2026-11-12-quality-of-life",
  bbf13602310cfb68afaa8506e7c52d070dc4726c: "2026-11-10-tournaments-wagers",
  "4bb3836479a153979b14fd4e533e657ac9cd1a79": "2026-11-10-vault-admin-colours",
  "9a31bc26441d80555159c77ee094e05fdef45b82": "2026-11-09-performance",
  "8dd73d9f1e7693c23d712cbc5554778098434b31": "2026-11-08-home-favorited-task-pages",
  b606a2eea3029dcf9b13013ece925271acd26701: "2026-11-07-guest-mode-quick-nav-sounds",
  "316f1b02723b8e9a168e32ac209b7b4360f87ca6": "2026-11-07-lab-redesign",
  "385eaf49161d402c00e3ca843a42c068c98a01ff": "2026-11-06-site-refresh",
  "8fe44381f1c1aa1bf60eda0d1a3dbb789f36830b": "2026-11-06-minigame-shops",
  "279433c379a4c6ded7dc15f5c08d4d9416591f60": "2026-11-06-space-blaster-roguelite",
  ff208aff7803ec77b9792b09299fdf6ebce54881: "2026-11-06-six-new-minigames",
  d051f3fea6897c4d4986af3da0ae80213bab6ac6: "2026-11-06-other-settings-cutscene-archive",
  "02cbb9f26466e4808bf15fd448259d9659cd717b": "2026-11-06-rarities-and-rare-pulls",
  "6e2e30e99a2852a62565a65330959a05d1c9f9ee": "2026-11-06-season-pass-and-quests",
  "14ec13fcdde6dfbb5149f1eed253aa6d94fb85c0": "2026-11-06-shop-and-case-refunds",
  c8450b55e22919807c38f319a5b44bcb44c4ab50: "2026-11-06-lootboxes",
  "08ae29ae764dc2d07599741926b7e6378be33e3f": "2026-11-06-inventory",
  "801e65e3afeb9115899447d0ee1bf1adf0ce3eb5": "2026-11-05-profile-showcase",
  "56b852973b71097daaf71ffb811d306e7ae325e8": "2026-11-05-arcade-streaks",
  "9e210c49dc9a77b7f7f1e25081b2aa61cfbb361d": "2026-11-05-early-history-previews",
  "99425e2ec5ada5b5d9000a32839877fcc9227d8d": "2026-11-04-vault-transmission",
  d4763250ffc159ebaba9432843dbadc2c785d6f6: "2026-11-03-ten-more-frames",
  "68ff361dc747ed3339ad187a08058d984c0f163e": "2026-11-02-product-tour",
  fc11edfeb5e188fddfd11ca3be1c73946df872c5: "2026-10-31-amethyst-text-cleanup",
  "3621cf22954f37d3d9258bfdd82fc1bf3cd8bb5d": "2026-10-31-crimson-sanctum",
  "468767feb5c90a65064066b292fb4610dac8c73d": "2026-10-30-vault-code-rules",
  "1864ba0d8f79a8837a9c50db679b62ec7c1a75e8": "2026-10-30-version-history",
  a4b36ec4f662d3d063d8fe53ef4a4635f76e5ad2: "2026-10-30-vault-forged",
  c5de608d48c60b37f219c4f7f368022a5eac839c: "2026-10-30-vault-rework",
  "9e07dd9382f374111bbdc04325e681dc1fdc0641": "2026-10-30-vault-lab-slots",
  "3c4dc11fe0f116906e2b1aba9dd0259ac4d8b7aa": "2026-10-30-big-lists-shops-search",
  "318a93df52e2bed8151947d7405f919fb2181b24": "2026-11-13-first-load",
  a996450c096224c850feaaab73121a725b9dd267: "2026-11-12-performance",
  "851d01f69186bd40fcba21288dd445b48908eec3": "2026-11-11-game-shops",
  d8b23c2f67b63356fbd0e51ed59fb0604e97e448: "2026-10-29-private-attachment-delivery",
  "5de9328152bbbb2d2c6b06e6aa686c6675c38fda": "2026-11-10-sudoku-fruit-stacker",
  ea01ac2bd7fd1bb07c7d0665ac6e92e261bf5ad0: "2026-11-03-2048-flutter-daily",
  "7e70babc70ae9ccf8e6553b7e4e95e927c317e34": "2026-11-02-snake-speed-game-colors",
  "252aa7e4ecb823ee4f95374fcbe01b6e11aeed8e": "2026-11-01-snake-v2",
  "5d1f4b24afb7986bcb4adb868b8dea6fff4cfc34": "2026-10-31-snake-modes",
  "478654d9260e40bbac00972e7f20a860553218b2": "2026-10-30-amethyst",
  "5918121829b69026dfeabf78ecd249a69b5cf514": "2026-10-29-task-quality",
  "732f468cef99676ebb6dc3e8a124c8d0913b913d": "2026-11-03-hub",
  "688565d1429381610f4ec0810348d66850031a3a": "2026-10-27-tasks",
  "623d96bfab752c1b6ef7d92d4fb5eec84d4a8949": "2026-10-27-settings-customization-search",
  "43222638cf9d29106132062edc22d3cee6c08ac6": "2026-10-27-private-image-storage",
  "6586ee9c1b3c6b15a8f21f576ac0a6c74179fc8c": "2026-10-24-home-cover-fan",
  "38824391ee82b53f9016a38ad5ad3385f44e094c": "2026-10-24-arcade-shop",
  "3cf9130141a86ed81b285b0940845b8baae25dea": "2026-10-24-update-log",
  d18e183145eec3f4f6cfc174504a4d88ed34f3cb: "2026-10-24-make-it-yours",
  c9b10bb4a32729e32064b84248e8d4d93d961a8c: "2026-10-24-showcase-3d",
  "9dd07bb6ec32ee0b8c0d3d331faeeb31f1915d0d": "2026-10-24-achievement-cabinet",
  "7b61f2c20b0a08001b6cfc808ad4bef82e35e3e9": "2026-10-24-achievements",
  af84c1c2b5f556b999194d50abd568fc408bddb9: "2026-10-24-arcade",
  "5909060bd6451edab50de3b937476dad06e3f461": "2026-10-24-themes-urls",
  d9775bedb3f541f2d73dc591be6b3e62002cab01: "2026-10-23-showcase",
  "03070fca5ce3cf9635a182d93932f81623db2176": "2026-10-23-themes",
  "67c1a922ba7a5c5757dc77f5ca8995351a5e712f": "2026-10-23-personalization",
  e3d163e68c26bd9157a79b63af5d2880cd110eda: "2026-10-22-cover-shapes",
  "7ec9aa4310412268843a6bd5db9da4f277405dd3": "2026-10-19-collections",
  "247e4f1845a0a8e54b57b1b6d77f341b6a364144": "2026-10-19-collections",
  "649289526de279bfb294f9d0fb20516a03ba4063": "2026-10-08-labels",
  "46cd8e0d3a12b19b1a239b17b62db27635580677": "2026-10-08-labels",
  "94ca646616cf9be62383358dd5862de5617b7196": "2026-10-03-empty-workspaces",
  "8bbce4f009fbe8dfaf7626757fadbbe4baf162e5": "2026-10-02-uploads",
  d95906990c3921b209cb554f8798ef0935b923a3: "2026-10-01-notes-and-labels",
  "3c27ef532b3fa8bd60968b0f9841348fde95ca8b": "2026-09-30-workspaces",
};

/**
 * Curated milestone labels for commits that mark major architectural or product transitions.
 */
const MILESTONE_LABELS: Readonly<Record<string, string>> = {
  cc672118441322527b547621d65caf85294c5f2a: "Who Am I?",
  "8bac39639f2302dbf083d599851cc2b9533005b8": "Guess the Flag, Price & Size",
  "851d01f69186bd40fcba21288dd445b48908eec3": "Per-Game Cosmetic Shops",
  "3f1b5c51a31aa30bc60d6fb81fc355ccf6840ed9": "Five New Lab Experiments",
  "3b03b39e93ba5b4eac176fd179beb89dead6889d": "Personalization Expansion",
  bfdb2cbe7074c0ec9f481ddf8fc9a2efeb9ec354: "Paper Trails & Guess the Chart",
  ebdec7f2112800deff52df3285a932693a400fea: "The Ascent",
  ed72f52056a949137b27acdfdddaed33d7fcd2d9: "The Descent",
  a00d5f2680a74409d39fe166db876f45205e2344: "Blank Atlas",
  "84903e06db2076f2ae970fa8f87aae3e648ef01b": "Endless Puzzle Levels",
  "29bb853f02f2d203b92f08cb8a932f74edd681ed": "Sumbreak",
  eaea936aec533d65b3ea4853881298681e9ddd30: "Amethyst Time Machine",
  "4714fc6f7b489cc8ed5f61288d1a0337c16374cd": "Slim Amethyst",
  "30993439b081ca65e1f50101d1ba796fc902873a": "Front Wars",
  de02b9928c0b270e4e11b0aaf5f654d5ba9e09f0: "Front Wars Arsenal",
  c3a97d8c9732be3c17e01e3100ef2af119871757: "Arcade Categories",
  ebb7d857f8c2bd9568dbde37d2e1e550443b8291: "Admin Dashboard",
  bbf13602310cfb68afaa8506e7c52d070dc4726c: "Daily Tournaments & Wagers",
  b606a2eea3029dcf9b13013ece925271acd26701: "Guest Mode & Quick Navigation",
  "316f1b02723b8e9a168e32ac209b7b4360f87ca6": "The Lab Redesign",
  "385eaf49161d402c00e3ca843a42c068c98a01ff": "Site-Wide Visual Refresh",
  "279433c379a4c6ded7dc15f5c08d4d9416591f60": "Minigame Polish",
  ff208aff7803ec77b9792b09299fdf6ebce54881: "Six New Minigames",
  c8450b55e22919807c38f319a5b44bcb44c4ab50: "Lootboxes",
  "14ec13fcdde6dfbb5149f1eed253aa6d94fb85c0": "Shop, Season Pass & the Index",
  "56b852973b71097daaf71ffb811d306e7ae325e8": "Daily Snake & Play Streaks",
  "8c70eab16d5823c6d0a8077d2926fae31daba214": "Quick Notes & Stats",
  "02e6f1d6688355bcbec2d56588ff1a83bb1330e7": "Coin Slots Rework",
  "9e210c49dc9a77b7f7f1e25081b2aa61cfbb361d": "Public Version History",
  "99425e2ec5ada5b5d9000a32839877fcc9227d8d": "Tour Transitions",
  d4763250ffc159ebaba9432843dbadc2c785d6f6: "Ten New Themes & Frames",
  "1077b653186eabb02157f3d7de3e41f9e1466910": "Tactile UI Polish",
  "68ff361dc747ed3339ad187a08058d984c0f163e": "The Tour",
  "1864ba0d8f79a8837a9c50db679b62ec7c1a75e8": "Version History & Demos",
  "5d1f4b24afb7986bcb4adb868b8dea6fff4cfc34": "Snake Modes",
  "7e70babc70ae9ccf8e6553b7e4e95e927c317e34": "Snake V3",
  a4b36ec4f662d3d063d8fe53ef4a4635f76e5ad2: "3D Forged Vault",
  "9e07dd9382f374111bbdc04325e681dc1fdc0641": "The Vault, Lab & Coin Slots",
  "3c4dc11fe0f116906e2b1aba9dd0259ac4d8b7aa": "Virtualized To Do & Catalog Search",
  "5de9328152bbbb2d2c6b06e6aa686c6675c38fda": "Daily Sudoku & Isometric Stacker",
  ea01ac2bd7fd1bb07c7d0665ac6e92e261bf5ad0: "2048 & Flutter Daily Challenges",
  "252aa7e4ecb823ee4f95374fcbe01b6e11aeed8e": "Snake V2 & Blender",
  "478654d9260e40bbac00972e7f20a860553218b2": "Amethyst Rebrand & Collection Covers",
  "732f468cef99676ebb6dc3e8a124c8d0913b913d": "Home Destination Hub",
  "688565d1429381610f4ec0810348d66850031a3a": "Tasks Workspace & Archive | Tasks Switch",
  "623d96bfab752c1b6ef7d92d4fb5eec84d4a8949": "Settings & Customization Split",
  "43222638cf9d29106132062edc22d3cee6c08ac6": "Private R2 Image Storage",
  "38824391ee82b53f9016a38ad5ad3385f44e094c": "Readable URLs, 3D Showcase & Arcade Hall",
  d18e183145eec3f4f6cfc174504a4d88ed34f3cb: "Collection Layouts & Personal Profiles",
  "7b61f2c20b0a08001b6cfc808ad4bef82e35e3e9": "Achievements System",
  af84c1c2b5f556b999194d50abd568fc408bddb9: "The Arcade (Six Games)",
  "5909060bd6451edab50de3b937476dad06e3f461": "Readable Slug URLs",
  d9775bedb3f541f2d73dc591be6b3e62002cab01: "Collection Showcase & 3D Cards",
  "03070fca5ce3cf9635a182d93932f81623db2176": "Home Dashboard & Five Themes",
  "25eba906bdb6cab046c130102ac41197cc7451b7": "First Home Dashboard",
  e3d163e68c26bd9157a79b63af5d2880cd110eda: "Selectable Cover Shapes",
  "7ec9aa4310412268843a6bd5db9da4f277405dd3": "User-Created Collections",
  "8bbce4f009fbe8dfaf7626757fadbbe4baf162e5": "Device Artwork Uploads",
  "205cd8435d120c4f93a3dd7ab155833242c8d9dd": "Custom Entry Categories",
  "3c27ef532b3fa8bd60968b0f9841348fde95ca8b": "Amethyst Archives Launch",
  "4cd98fceef80408437788fe99a203bf3a079a218": "Personal Entry Workspaces",
};

function toZurichDate(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Zurich",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

const TITLE_LIMIT = 100;

/**
 * Some commits put their whole message on the subject line. Keep a readable title (cut at the first
 * natural break, else at a word) and return the rest so it can lead the summary instead.
 */
function splitSubject(subject: string): { title: string; rest: string } {
  const clean = subject.replace(/\s+/g, " ").trim();
  if (clean.length <= TITLE_LIMIT) return { title: clean, rest: "" };
  const head = clean.slice(0, TITLE_LIMIT);
  // A dash, a semicolon or a sentence-ending period (not "1." in a numbered list), else the last comma.
  const natural = [...head.matchAll(/ - |; |(?<=[A-Za-z)])\. /g)].map((match) => match.index).find((index) => index >= 20);
  const comma = head.lastIndexOf(", ");
  if (natural !== undefined || comma >= 20) {
    const cut = natural ?? comma;
    return { title: clean.slice(0, cut).replace(/[,;:.\s-]+$/, ""), rest: clean.slice(cut).replace(/^[\s,;:.-]+/, "") };
  }
  const space = head.lastIndexOf(" ");
  return { title: `${clean.slice(0, space)}…`, rest: `…${clean.slice(space + 1)}` };
}

function summarizeBody(rawBody: string): string | null {
  const cleaned = redactSensitiveText(rawBody)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (cleaned.length === 0) return null;
  const preview = cleaned.slice(0, 6).join(" ");
  return preview.length > 420 ? `${preview.slice(0, 417).trimEnd()}...` : preview;
}

function getRetainedRefs(): string[] {
  const out = execFileSync(
    "git",
    ["for-each-ref", "--format=%(refname:short)", "refs/heads", "refs/tags"],
    { cwd: REPO_ROOT, encoding: "utf8" },
  );
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function getReachableRefsForCommit(sha: string, retainedRefs: readonly string[]): string[] {
  const matched: string[] = [];
  for (const ref of retainedRefs) {
    try {
      execFileSync("git", ["merge-base", "--is-ancestor", sha, ref], { cwd: REPO_ROOT });
      matched.push(ref);
    } catch {
      // Not an ancestor of this ref
    }
  }
  return matched;
}

function generateCatalog(): CatalogRecord[] {
  const retainedRefs = getRetainedRefs();
  const raw = execFileSync(
    "git",
    [
      "log",
      "--branches",
      "--tags",
      "--date-order",
      "--format=%H%x00%h%x00%cI%x00%s%x00%b%x1e",
    ],
    { cwd: REPO_ROOT, encoding: "utf8" },
  );

  const enabledBySha = new Map(ENABLED_DEMO_SPECS.map((s) => [s.sha, s]));
  const seenShas = new Set<string>();
  const entries: CatalogRecord[] = [];

  for (const record of raw.split("\x1e")) {
    const trimmed = record.trim();
    if (!trimmed) continue;
    const [shaRaw, shortShaRaw, commitTimestampRaw, subjectRaw, bodyRaw = ""] = trimmed.split("\x00");
    const sha = shaRaw.trim().toLowerCase();
    if (!/^[0-9a-f]{40}$/.test(sha) || seenShas.has(sha)) continue;
    seenShas.add(sha);

    const shortSha = shortShaRaw.trim();
    const commitTimestamp = commitTimestampRaw.trim();
    const commitDate = toZurichDate(commitTimestamp);
    const subject = splitSubject(redactSensitiveText(subjectRaw.trim()));
    const title = subject.title;
    const summary = summarizeBody(subject.rest ? `${subject.rest}\n${bodyRaw}` : bodyRaw);

    let migrations: string[] = [];
    try {
      migrations = execFileSync("git", ["ls-tree", "--name-only", sha, "supabase/migrations/"], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      })
        .split(/\r?\n/)
        .filter((line) => line.endsWith(".sql"))
        .map((line) => line.replace(/^supabase\/migrations\//, ""))
        .sort();
    } catch {
      migrations = [];
    }

    const migrationCount = migrations.length;
    const schemaVersion = migrations[migrations.length - 1] ?? null;

    const releaseId = COMMIT_TO_RELEASE_ID[sha] ?? null;
    // Consolidated releases keep their former ids as aliases, so older mappings still resolve.
    const release = releaseId ? (findRelease(releaseId)?.release ?? null) : null;

    const enabledSpec = enabledBySha.get(sha) ?? null;
    const browserSpec = findBrowserDemoSpec(sha);
    const unavailableSpec = UNAVAILABLE_COMMIT_REASONS[sha] ?? null;
    const milestone =
      enabledSpec?.milestone ?? unavailableSpec?.milestone ?? MILESTONE_LABELS[sha] ?? null;

    let state: CatalogRecord["state"];
    let stateReason: string;
    let demo: CatalogRecord["demo"] = null;

    if (browserSpec) {
      state = "available";
      stateReason = browserDemoStateReason(browserSpec);
    } else if (enabledSpec) {
      state = "available";
      stateReason = `Available Demo: Prepared in an isolated environment with its matching schema (${migrationCount} migrations through ${schemaVersion ?? "base"}) and fresh-account provisioning.`;
      demo = {
        port: enabledSpec.port,
        eraSummary: enabledSpec.eraSummary,
        retentionHours: enabledSpec.retentionHours,
        defaultPath: enabledSpec.defaultPath,
        features: enabledSpec.features,
        containedIntegrations: enabledSpec.containedIntegrations,
      };
    } else if (unavailableSpec) {
      state = "unavailable";
      stateReason = unavailableSpec.reason;
    } else {
      state = "not_prepared";
      stateReason = `No browser demo: this version's change needs a signed-in account, the server or nothing visible at all (see below). It could only run as a whole-app demo on the isolated demo server (${migrationCount} migrations through ${schemaVersion ?? "base"}), which runs locally via the operator CLI and isn't available on the public site.`;
    }

    const refs = getRetainedRefsForCommitCached(sha, retainedRefs);

    entries.push({
      sha,
      shortSha,
      title,
      summary,
      commitTimestamp,
      commitDate,
      releaseDate: release?.date ?? null,
      releaseId: release?.id ?? null,
      releaseTitle: release ? redactSensitiveText(release.title) : null,
      releaseDescription: release ? redactSensitiveText(release.intro) : null,
      refs,
      migrationCount,
      schemaVersion,
      milestone,
      state,
      stateReason,
      demo,
    });
  }

  return entries;
}

function getRetainedRefsForCommitCached(sha: string, retainedRefs: readonly string[]): string[] {
  return getReachableRefsForCommit(sha, retainedRefs);
}

const catalog = generateCatalog();
writeFileSync(OUTPUT_PATH, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
console.log(
  `Wrote ${catalog.length} commits to ${path.relative(REPO_ROOT, OUTPUT_PATH)} ` +
    `(available: ${catalog.filter((c) => c.state === "available").length}, ` +
    `not_prepared: ${catalog.filter((c) => c.state === "not_prepared").length}, ` +
    `unavailable: ${catalog.filter((c) => c.state === "unavailable").length}).`,
);
