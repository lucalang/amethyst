import * as z from "zod";
import { ARCADE_GAMES, type ArcadeGameId } from "@/lib/arcade";
import { isCosmeticId, isProfileBadgeId, isProfileTitleId, rewardItemInfo, type EquipItemId } from "@/lib/cosmetics";

export type AchievementGroup = "Arcade" | "Archive" | "Discovery";

/**
 * Reward granted once per account when an achievement is unlocked.
 *
 * - `coins` are credited with transaction kind `achievement`, which is exempt from the 600-coin
 *   daily play/slots limit and never consumes daily play room.
 * - `items` are achievement-exclusive cosmetics (`frame`, `avatar_decoration`, `badge`, `title`)
 *   seeded in `public.cosmetic_items` with `source = 'achievement'`. Already-owned items are
 *   recorded without extra coin compensation.
 */
export type AchievementReward = {
  coins: number;
  items: readonly EquipItemId[];
};

export type AchievementDefinition = {
  id: string;
  name: string;
  description: string;
  icon: string;
  group: AchievementGroup;
  metric: string;
  target: number;
  unit: string;
  game?: ArcadeGameId;
  reward: AchievementReward;
};

/**
 * Single maintainable source of truth for achievements and their deliberate rewards, mirrored in
 * `public.achievement_definitions` and `public.achievement_reward_items`.
 */
export const ACHIEVEMENTS = [
  { id: "four-figures", name: "Four Figures", description: "Reach the 1024 tile in one 2048 run.", icon: "Grid2X2", group: "Arcade", metric: "four_figures", target: 1024, unit: "tile", game: "2048", reward: { coins: 3750, items: [] } },
  { id: "double-trouble", name: "Double Trouble", description: "Reach the 2048 tile in one 2048 run.", icon: "Crown", group: "Arcade", metric: "double_trouble", target: 2048, unit: "tile", game: "2048", reward: { coins: 5000, items: ["badge-sovereign"] } },
  { id: "taking-flight", name: "Taking Flight", description: "Pass 10 obstacles in one Flutter run.", icon: "Bird", group: "Arcade", metric: "flutter_obstacles", target: 10, unit: "obstacles", game: "flutter", reward: { coins: 2000, items: [] } },
  { id: "thread-the-needle", name: "Thread the Needle", description: "Pass 50 obstacles in one Flutter run.", icon: "Wind", group: "Arcade", metric: "flutter_obstacles", target: 50, unit: "obstacles", game: "flutter", reward: { coins: 5000, items: ["badge-needle"] } },
  { id: "growing-appetite", name: "Growing Appetite", description: "Reach length 20 in one Snake run.", icon: "Apple", group: "Arcade", metric: "snake_length", target: 20, unit: "segments", game: "snake", reward: { coins: 2250, items: [] } },
  { id: "running-out-of-room", name: "Running Out of Room", description: "Reach length 50 in one Snake run.", icon: "Route", group: "Arcade", metric: "snake_length", target: 50, unit: "segments", game: "snake", reward: { coins: 5000, items: ["badge-ouroboros"] } },
  { id: "first-solution", name: "First Solution", description: "Correctly complete a Sudoku puzzle.", icon: "Grid3X3", group: "Arcade", metric: "sudoku_solved", target: 1, unit: "puzzle", game: "sudoku", reward: { coins: 2250, items: [] } },
  { id: "hard-thinking", name: "Hard Thinking", description: "Correctly complete a Hard Sudoku puzzle.", icon: "Brain", group: "Arcade", metric: "sudoku_hard_solved", target: 1, unit: "puzzle", game: "sudoku", reward: { coins: 0, items: ["title-logic-master"] } },
  { id: "combo-starter", name: "Combo Starter", description: "Slice at least three fruits in one combo.", icon: "Cherry", group: "Arcade", metric: "fruit_combo", target: 3, unit: "fruit combo", game: "fruit-slice", reward: { coins: 1500, items: [] } },
  { id: "precision", name: "Precision", description: "Finish a Classic, Arcade or Daily run with at least 25 fruits sliced and no bomb hits.", icon: "Crosshair", group: "Arcade", metric: "fruit_precision", target: 1, unit: "clean run", game: "fruit-slice", reward: { coins: 0, items: ["title-blade-dancer"] } },
  { id: "skyward", name: "Skyward", description: "Stack 20 blocks successfully in one Tower Stacker run.", icon: "Castle", group: "Arcade", metric: "stacker_height", target: 20, unit: "blocks", game: "stacker", reward: { coins: 2500, items: [] } },
  { id: "perfect-alignment", name: "Perfect Alignment", description: "Make five perfect placements consecutively in one Tower Stacker run.", icon: "Layers", group: "Arcade", metric: "stacker_streak", target: 5, unit: "perfect placements", game: "stacker", reward: { coins: 0, items: ["title-master-builder"] } },
  { id: "first-chapter", name: "First Chapter", description: "Create and save a non-empty Markdown note.", icon: "Feather", group: "Archive", metric: "first_chapter", target: 1, unit: "saved note", reward: { coins: 1500, items: [] } },
  { id: "blueprint", name: "Blueprint", description: "Create a workspace template.", icon: "DraftingCompass", group: "Archive", metric: "blueprint", target: 1, unit: "template", reward: { coins: 2000, items: [] } },
  { id: "made-it-mine", name: "Made It Mine", description: "Customize a collection's icon, accent color, or banner.", icon: "Palette", group: "Archive", metric: "made_it_mine", target: 1, unit: "customization", reward: { coins: 1750, items: [] } },
  { id: "checked-off", name: "Checked Off", description: "Complete every task in one checklist file containing at least 10 tasks.", icon: "ListChecks", group: "Archive", metric: "checked_off", target: 10, unit: "tasks", reward: { coins: 0, items: ["title-cabinet-curator"] } },
  { id: "the-collector", name: "The Collector", description: "Complete 100 tasks across files included in cover progress.", icon: "Gem", group: "Archive", metric: "the_collector", target: 100, unit: "included tasks", reward: { coins: 6000, items: ["archivist-quill"] } },
  { id: "collection-complete", name: "Collection Complete", description: "Reach 100% progress on one entry with at least 20 included tasks.", icon: "BadgeCheck", group: "Archive", metric: "collection_complete", target: 100, unit: "%", reward: { coins: 7500, items: ["obsidian-relic", "title-grand-archivist"] } },
  { id: "arcade-explorer", name: "Arcade Explorer", description: "Start a playable session in each of the six original Arcade games.", icon: "Joystick", group: "Discovery", metric: "arcade_explorer", target: 6, unit: "games", reward: { coins: 3750, items: [] } },
  { id: "personal-best", name: "Personal Best", description: "Improve an established record in three different games. First records set a baseline.", icon: "Medal", group: "Discovery", metric: "personal_best", target: 3, unit: "improved games", reward: { coins: 0, items: ["champion-halo"] } },
  { id: "gallery-visitor", name: "Gallery Visitor", description: "Open a collection in Showcase.", icon: "Images", group: "Discovery", metric: "gallery_visitor", target: 1, unit: "gallery", reward: { coins: 1500, items: [] } },
  { id: "closer-look", name: "Closer Look", description: "Manually rotate artwork in the 3D viewer.", icon: "Rotate3D", group: "Discovery", metric: "closer_look", target: 1, unit: "manual rotation", reward: { coins: 1500, items: [] } },
  { id: "light-sculptor", name: "Light Sculptor", description: "Save a custom 3D viewer preset in Showcase.", icon: "Sparkles", group: "Discovery", metric: "light_sculptor", target: 1, unit: "preset", reward: { coins: 0, items: ["celestial-prism"] } },
  { id: "seal-breaker", name: "Seal Breaker", description: "Break a seal in the Vault with a valid secret code.", icon: "KeyRound", group: "Discovery", metric: "seal_breaker", target: 1, unit: "seal", reward: { coins: 0, items: ["badge-aegis"] } },
  // Milestones: measured from what's already in your account (see `_evaluate_milestone_achievements`).
  { id: "shelf-starter", name: "Shelf Starter", description: "Add 10 entries to your archive.", icon: "Library", group: "Archive", metric: "entries", target: 10, unit: "entries", reward: { coins: 1250, items: [] } },
  { id: "growing-library", name: "Growing Library", description: "Add 50 entries to your archive.", icon: "BookCopy", group: "Archive", metric: "entries", target: 50, unit: "entries", reward: { coins: 3000, items: [] } },
  { id: "century-shelf", name: "Century Shelf", description: "Add 100 entries to your archive.", icon: "BookMarked", group: "Archive", metric: "entries", target: 100, unit: "entries", reward: { coins: 5000, items: [] } },
  { id: "grand-library", name: "Grand Library", description: "Add 250 entries to your archive.", icon: "Landmark", group: "Archive", metric: "entries", target: 250, unit: "entries", reward: { coins: 10000, items: [] } },
  { id: "curator", name: "Curator", description: "Create 3 collections.", icon: "FolderPlus", group: "Archive", metric: "collections", target: 3, unit: "collections", reward: { coins: 1500, items: [] } },
  { id: "many-wings", name: "Many Wings", description: "Create 10 collections.", icon: "Building2", group: "Archive", metric: "collections", target: 10, unit: "collections", reward: { coins: 3750, items: [] } },
  { id: "label-maker", name: "Label Maker", description: "Create 5 categories.", icon: "Tags", group: "Archive", metric: "categories", target: 5, unit: "categories", reward: { coins: 1500, items: [] } },
  { id: "close-to-heart", name: "Close to Heart", description: "Pin 3 entries to Home.", icon: "Pin", group: "Archive", metric: "pinned_entries", target: 3, unit: "pinned entries", reward: { coins: 1250, items: [] } },
  { id: "note-taker", name: "Note Taker", description: "Keep 10 notes in your entry workspaces.", icon: "NotebookPen", group: "Archive", metric: "workspace_notes", target: 10, unit: "notes", reward: { coins: 1500, items: [] } },
  { id: "prolific-scribe", name: "Prolific Scribe", description: "Keep 50 notes in your entry workspaces.", icon: "PenLine", group: "Archive", metric: "workspace_notes", target: 50, unit: "notes", reward: { coins: 5000, items: [] } },
  { id: "finish-line", name: "Finish Line", description: "Tick every checklist task in one entry.", icon: "Flag", group: "Archive", metric: "entries_completed", target: 1, unit: "completed entry", reward: { coins: 2000, items: [] } },
  { id: "completionist", name: "Completionist", description: "Tick every checklist task in 10 entries.", icon: "Trophy", group: "Archive", metric: "entries_completed", target: 10, unit: "completed entries", reward: { coins: 5000, items: [] } },
  { id: "hall-of-completion", name: "Hall of Completion", description: "Tick every checklist task in 25 entries.", icon: "Star", group: "Archive", metric: "entries_completed", target: 25, unit: "completed entries", reward: { coins: 10000, items: [] } },
  { id: "checkmark-marathon", name: "Checkmark Marathon", description: "Tick 500 checklist tasks across your archive.", icon: "CheckCheck", group: "Archive", metric: "checklist_done", target: 500, unit: "tasks", reward: { coins: 5000, items: [] } },
  { id: "thousand-ticks", name: "A Thousand Ticks", description: "Tick 1,000 checklist tasks across your archive.", icon: "Repeat", group: "Archive", metric: "checklist_done", target: 1000, unit: "tasks", reward: { coins: 10000, items: [] } },
  { id: "jotter", name: "Jotter", description: "Keep 10 quick notes.", icon: "StickyNote", group: "Archive", metric: "quick_notes", target: 10, unit: "quick notes", reward: { coins: 1500, items: [] } },
  { id: "on-a-roll", name: "On a Roll", description: "Add 20 entries within 30 days.", icon: "TrendingUp", group: "Archive", metric: "entries_30d", target: 20, unit: "entries in 30 days", reward: { coins: 3000, items: [] } },
  { id: "done-and-dusted", name: "Done and Dusted", description: "Complete 10 to-dos.", icon: "CircleCheck", group: "Archive", metric: "todos_completed", target: 10, unit: "to-dos", reward: { coins: 1250, items: [] } },
  { id: "task-master", name: "Task Master", description: "Complete 100 to-dos.", icon: "ClipboardCheck", group: "Archive", metric: "todos_completed", target: 100, unit: "to-dos", reward: { coins: 3750, items: [] } },
  { id: "unstoppable", name: "Unstoppable", description: "Complete 500 to-dos.", icon: "Rocket", group: "Archive", metric: "todos_completed", target: 500, unit: "to-dos", reward: { coins: 10000, items: [] } },
  { id: "productive-week", name: "Productive Week", description: "Complete 25 to-dos within 7 days.", icon: "CalendarCheck", group: "Archive", metric: "todos_7d", target: 25, unit: "to-dos in 7 days", reward: { coins: 3000, items: [] } },
  { id: "regular", name: "Regular", description: "Finish 10 Arcade runs.", icon: "Gamepad2", group: "Arcade", metric: "arcade_runs", target: 10, unit: "runs", reward: { coins: 1250, items: [] } },
  { id: "arcade-veteran", name: "Arcade Veteran", description: "Finish 100 Arcade runs.", icon: "Shield", group: "Arcade", metric: "arcade_runs", target: 100, unit: "runs", reward: { coins: 3750, items: [] } },
  { id: "arcade-legend", name: "Arcade Legend", description: "Finish 1,000 Arcade runs.", icon: "Zap", group: "Arcade", metric: "arcade_runs", target: 1000, unit: "runs", reward: { coins: 12500, items: [] } },
  { id: "well-rounded", name: "Well Rounded", description: "Set a record in 5 different Arcade games.", icon: "Shapes", group: "Arcade", metric: "record_games", target: 5, unit: "games", reward: { coins: 2500, items: [] } },
  { id: "jack-of-all-games", name: "Jack of All Games", description: "Set a record in 10 different Arcade games.", icon: "LayoutGrid", group: "Arcade", metric: "record_games", target: 10, unit: "games", reward: { coins: 6250, items: [] } },
  { id: "daily-puzzler", name: "Daily Puzzler", description: "Finish a daily Sudoku.", icon: "CalendarDays", group: "Arcade", metric: "daily_sudokus", target: 1, unit: "daily puzzle", game: "sudoku", reward: { coins: 1250, items: [] } },
  { id: "sudoku-week", name: "Sudoku Week", description: "Finish 7 daily Sudokus.", icon: "CalendarRange", group: "Arcade", metric: "daily_sudokus", target: 7, unit: "daily puzzles", game: "sudoku", reward: { coins: 3000, items: [] } },
  { id: "sudoku-month", name: "Sudoku Month", description: "Finish 30 daily Sudokus.", icon: "CalendarHeart", group: "Arcade", metric: "daily_sudokus", target: 30, unit: "daily puzzles", game: "sudoku", reward: { coins: 7500, items: [] } },
  { id: "week-at-the-arcade", name: "A Week at the Arcade", description: "Play in the Arcade on 7 different days.", icon: "Ticket", group: "Arcade", metric: "arcade_days", target: 7, unit: "days", reward: { coins: 2000, items: [] } },
  { id: "regular-customer", name: "Regular Customer", description: "Play in the Arcade on 30 different days.", icon: "Coffee", group: "Arcade", metric: "arcade_days", target: 30, unit: "days", reward: { coins: 5000, items: [] } },
  { id: "hot-streak", name: "Hot Streak", description: "Reach a 7-day streak in one Arcade game.", icon: "Flame", group: "Arcade", metric: "streak_best", target: 7, unit: "days", reward: { coins: 3000, items: [] } },
  { id: "unbroken", name: "Unbroken", description: "Reach a 30-day streak in one Arcade game.", icon: "Mountain", group: "Arcade", metric: "streak_best", target: 30, unit: "days", reward: { coins: 10000, items: [] } },
  { id: "sky-high", name: "Sky High", description: "Pass 100 obstacles in one Flutter run.", icon: "Cloud", group: "Arcade", metric: "flutter_obstacles", target: 100, unit: "obstacles", game: "flutter", reward: { coins: 7500, items: [] } },
  { id: "serpent-supreme", name: "Serpent Supreme", description: "Reach length 100 in one Snake run.", icon: "Worm", group: "Arcade", metric: "snake_length", target: 100, unit: "segments", game: "snake", reward: { coins: 7500, items: [] } },
  { id: "cloud-scraper", name: "Cloud Scraper", description: "Stack 40 blocks in one Tower Stacker run.", icon: "Building", group: "Arcade", metric: "stacker_height", target: 40, unit: "blocks", game: "stacker", reward: { coins: 6250, items: [] } },
  { id: "first-victory", name: "First Victory", description: "Win a Front Wars battle.", icon: "Swords", group: "Arcade", metric: "front_wars_wins", target: 1, unit: "win", game: "front-wars", reward: { coins: 2000, items: [] } },
  { id: "warlord", name: "Warlord", description: "Win 10 Front Wars battles.", icon: "ShieldCheck", group: "Arcade", metric: "front_wars_wins", target: 10, unit: "wins", game: "front-wars", reward: { coins: 6250, items: [] } },
  { id: "tournament-debut", name: "Tournament Debut", description: "Enter a tournament.", icon: "Users", group: "Arcade", metric: "tournaments_joined", target: 1, unit: "tournament", reward: { coins: 1500, items: [] } },
  { id: "podium-finish", name: "Podium Finish", description: "Finish a tournament in the top three.", icon: "Award", group: "Arcade", metric: "tournament_podiums", target: 1, unit: "podium", reward: { coins: 7500, items: [] } },
  { id: "lucky-wager", name: "Lucky Wager", description: "Win a wager.", icon: "HandCoins", group: "Arcade", metric: "wagers_won", target: 1, unit: "wager", reward: { coins: 2500, items: [] } },
  { id: "quest-taker", name: "Quest Taker", description: "Claim 10 quests.", icon: "Compass", group: "Arcade", metric: "quests_claimed", target: 10, unit: "quests", reward: { coins: 3000, items: [] } },
  { id: "coin-collector", name: "Coin Collector", description: "Earn 1,000 coins outside of achievements.", icon: "Coins", group: "Discovery", metric: "coins_earned", target: 1000, unit: "coins", reward: { coins: 2500, items: [] } },
  { id: "treasure-hoard", name: "Treasure Hoard", description: "Earn 10,000 coins outside of achievements.", icon: "PiggyBank", group: "Discovery", metric: "coins_earned", target: 10000, unit: "coins", reward: { coins: 10000, items: [] } },
  { id: "case-cracker", name: "Case Cracker", description: "Open a case.", icon: "Package", group: "Discovery", metric: "cases_opened", target: 1, unit: "case", reward: { coins: 1250, items: [] } },
  { id: "case-connoisseur", name: "Case Connoisseur", description: "Open 25 cases.", icon: "PackageOpen", group: "Discovery", metric: "cases_opened", target: 25, unit: "cases", reward: { coins: 5000, items: [] } },
  { id: "wardrobe", name: "Wardrobe", description: "Own 10 cosmetics.", icon: "Shirt", group: "Discovery", metric: "cosmetics_owned", target: 10, unit: "cosmetics", reward: { coins: 2000, items: [] } },
  { id: "code-hunter", name: "Code Hunter", description: "Redeem 3 different secret codes.", icon: "Search", group: "Discovery", metric: "codes_redeemed", target: 3, unit: "codes", reward: { coins: 3750, items: [] } },
  { id: "medal-cabinet", name: "Medal Cabinet", description: "Earn 10 achievements.", icon: "Archive", group: "Discovery", metric: "achievements_earned", target: 10, unit: "achievements", reward: { coins: 2500, items: [] } },
  { id: "hall-of-fame", name: "Hall of Fame", description: "Earn 25 achievements.", icon: "Diamond", group: "Discovery", metric: "achievements_earned", target: 25, unit: "achievements", reward: { coins: 7500, items: [] } },
  // Tiers that complete each family to Bronze, Silver, Gold and Platinum (see ACHIEVEMENT_SERIES).
  { id: "grand-gallery", name: "Grand Gallery", description: "Create 20 collections.", icon: "Building2", group: "Archive", metric: "collections", target: 20, unit: "collections", reward: { coins: 6000, items: [] } },
  { id: "museum-of-everything", name: "Museum of Everything", description: "Create 30 collections.", icon: "Landmark", group: "Archive", metric: "collections", target: 30, unit: "collections", reward: { coins: 10000, items: ["title-museum-director"] } },
  { id: "chronicler", name: "Chronicler", description: "Keep 100 notes in your entry workspaces.", icon: "ScrollText", group: "Archive", metric: "workspace_notes", target: 100, unit: "notes", reward: { coins: 7500, items: [] } },
  { id: "scriptorium", name: "Scriptorium", description: "Keep 250 notes in your entry workspaces.", icon: "BookOpenText", group: "Archive", metric: "workspace_notes", target: 250, unit: "notes", reward: { coins: 12500, items: ["title-master-scribe"] } },
  { id: "perfect-archive", name: "Perfect Archive", description: "Tick every checklist task in 50 entries.", icon: "Sparkles", group: "Archive", metric: "entries_completed", target: 50, unit: "completed entries", reward: { coins: 15000, items: ["title-perfectionist"] } },
  { id: "tick-tock", name: "Tick Tock", description: "Tick 100 checklist tasks across your archive.", icon: "ListChecks", group: "Archive", metric: "checklist_done", target: 100, unit: "tasks", reward: { coins: 2000, items: [] } },
  { id: "endless-checklist", name: "Endless Checklist", description: "Tick 2,500 checklist tasks across your archive.", icon: "Infinity", group: "Archive", metric: "checklist_done", target: 2500, unit: "tasks", reward: { coins: 15000, items: ["title-checklist-titan"] } },
  { id: "legendary-planner", name: "Legendary Planner", description: "Complete 1,000 to-dos.", icon: "CalendarClock", group: "Archive", metric: "todos_completed", target: 1000, unit: "to-dos", reward: { coins: 15000, items: ["title-legendary-planner"] } },
  { id: "arcade-devotee", name: "Arcade Devotee", description: "Finish 500 Arcade runs.", icon: "Swords", group: "Arcade", metric: "arcade_runs", target: 500, unit: "runs", reward: { coins: 7500, items: [] } },
  { id: "record-setter", name: "Record Setter", description: "Set a record in 3 different Arcade games.", icon: "Medal", group: "Arcade", metric: "record_games", target: 3, unit: "games", reward: { coins: 1500, items: [] } },
  { id: "master-of-all", name: "Master of All", description: "Set a record in 15 different Arcade games.", icon: "Crown", group: "Arcade", metric: "record_games", target: 15, unit: "games", reward: { coins: 10000, items: ["title-polymath"] } },
  { id: "sudoku-century", name: "Sudoku Century", description: "Finish 100 daily Sudokus.", icon: "CalendarCheck2", group: "Arcade", metric: "daily_sudokus", target: 100, unit: "daily puzzles", game: "sudoku", reward: { coins: 12500, items: ["title-sudoku-sage"] } },
  { id: "arcade-fixture", name: "Arcade Fixture", description: "Play in the Arcade on 100 different days.", icon: "Armchair", group: "Arcade", metric: "arcade_days", target: 100, unit: "days", reward: { coins: 7500, items: [] } },
  { id: "year-at-the-arcade", name: "A Year at the Arcade", description: "Play in the Arcade on 365 different days.", icon: "PartyPopper", group: "Arcade", metric: "arcade_days", target: 365, unit: "days", reward: { coins: 20000, items: ["title-arcade-lifer"] } },
  { id: "warming-up", name: "Warming Up", description: "Reach a 3-day streak in one Arcade game.", icon: "Sparkle", group: "Arcade", metric: "streak_best", target: 3, unit: "days", reward: { coins: 1000, items: [] } },
  { id: "eternal-flame", name: "Eternal Flame", description: "Reach a 100-day streak in one Arcade game.", icon: "FlameKindling", group: "Arcade", metric: "streak_best", target: 100, unit: "days", reward: { coins: 20000, items: ["title-eternal-flame"] } },
  { id: "field-marshal", name: "Field Marshal", description: "Win 25 Front Wars battles.", icon: "Flag", group: "Arcade", metric: "front_wars_wins", target: 25, unit: "wins", game: "front-wars", reward: { coins: 10000, items: [] } },
  { id: "conqueror", name: "Conqueror", description: "Win 50 Front Wars battles.", icon: "Castle", group: "Arcade", metric: "front_wars_wins", target: 50, unit: "wins", game: "front-wars", reward: { coins: 15000, items: ["title-conqueror"] } },
  { id: "endless-sky", name: "Endless Sky", description: "Pass 200 obstacles in one Flutter run.", icon: "Feather", group: "Arcade", metric: "flutter_obstacles", target: 200, unit: "obstacles", game: "flutter", reward: { coins: 12500, items: ["title-sky-sovereign"] } },
  { id: "endless-serpent", name: "Endless Serpent", description: "Reach length 150 in one Snake run.", icon: "Infinity", group: "Arcade", metric: "snake_length", target: 150, unit: "segments", game: "snake", reward: { coins: 12500, items: ["title-serpent-sovereign"] } },
  { id: "groundwork", name: "Groundwork", description: "Stack 10 blocks in one Tower Stacker run.", icon: "Blocks", group: "Arcade", metric: "stacker_height", target: 10, unit: "blocks", game: "stacker", reward: { coins: 1000, items: [] } },
  { id: "stratosphere", name: "Stratosphere", description: "Stack 60 blocks in one Tower Stacker run.", icon: "Rocket", group: "Arcade", metric: "stacker_height", target: 60, unit: "blocks", game: "stacker", reward: { coins: 12500, items: ["title-skybuilder"] } },
  { id: "fortune-builder", name: "Fortune Builder", description: "Earn 50,000 coins outside of achievements.", icon: "Landmark", group: "Discovery", metric: "coins_earned", target: 50000, unit: "coins", reward: { coins: 15000, items: [] } },
  { id: "midas-touch", name: "Midas Touch", description: "Earn 250,000 coins outside of achievements.", icon: "Crown", group: "Discovery", metric: "coins_earned", target: 250000, unit: "coins", reward: { coins: 25000, items: ["title-midas"] } },
  { id: "case-hoarder", name: "Case Hoarder", description: "Open 100 cases.", icon: "Boxes", group: "Discovery", metric: "cases_opened", target: 100, unit: "cases", reward: { coins: 7500, items: [] } },
  { id: "case-baron", name: "Case Baron", description: "Open 250 cases.", icon: "Warehouse", group: "Discovery", metric: "cases_opened", target: 250, unit: "cases", reward: { coins: 12500, items: ["title-case-baron"] } },
  { id: "trophy-room", name: "Trophy Room", description: "Earn 50 achievements.", icon: "Trophy", group: "Discovery", metric: "achievements_earned", target: 50, unit: "achievements", reward: { coins: 12500, items: [] } },
  { id: "living-legend", name: "Living Legend", description: "Earn 75 achievements.", icon: "Gem", group: "Discovery", metric: "achievements_earned", target: 75, unit: "achievements", reward: { coins: 20000, items: ["title-living-legend"] } },
] as const satisfies readonly AchievementDefinition[];

export const ACHIEVEMENT_TIERS = ["bronze", "silver", "gold", "platinum"] as const;
export type AchievementTier = (typeof ACHIEVEMENT_TIERS)[number];
export const TIER_LABELS: Record<AchievementTier, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", platinum: "Platinum" };

type AchievementId = (typeof ACHIEVEMENTS)[number]["id"];
export type AchievementSeries = {
  id: string;
  title: string;
  /** Bronze, Silver, Gold, Platinum: the same goal at growing targets. */
  tiers: readonly [AchievementId, AchievementId, AchievementId, AchievementId];
};

/** Families of achievements shown as one card with four tiers. Every tier is still its own achievement. */
export const ACHIEVEMENT_SERIES: readonly AchievementSeries[] = [
  { id: "library-size", title: "Library Size", tiers: ["shelf-starter", "growing-library", "century-shelf", "grand-library"] },
  { id: "collections", title: "Collections", tiers: ["curator", "many-wings", "grand-gallery", "museum-of-everything"] },
  { id: "notes", title: "Notes", tiers: ["note-taker", "prolific-scribe", "chronicler", "scriptorium"] },
  { id: "completed-entries", title: "Completed Entries", tiers: ["finish-line", "completionist", "hall-of-completion", "perfect-archive"] },
  { id: "checklist-ticks", title: "Checklist Ticks", tiers: ["tick-tock", "checkmark-marathon", "thousand-ticks", "endless-checklist"] },
  { id: "todos-done", title: "To-Dos Done", tiers: ["done-and-dusted", "task-master", "unstoppable", "legendary-planner"] },
  { id: "arcade-runs", title: "Arcade Runs", tiers: ["regular", "arcade-veteran", "arcade-devotee", "arcade-legend"] },
  { id: "records-set", title: "Records Set", tiers: ["record-setter", "well-rounded", "jack-of-all-games", "master-of-all"] },
  { id: "daily-sudoku", title: "Daily Sudoku", tiers: ["daily-puzzler", "sudoku-week", "sudoku-month", "sudoku-century"] },
  { id: "arcade-days", title: "Arcade Days", tiers: ["week-at-the-arcade", "regular-customer", "arcade-fixture", "year-at-the-arcade"] },
  { id: "daily-streak", title: "Daily Streak", tiers: ["warming-up", "hot-streak", "unbroken", "eternal-flame"] },
  { id: "front-wars-wins", title: "Front Wars Wins", tiers: ["first-victory", "warlord", "field-marshal", "conqueror"] },
  { id: "flutter-distance", title: "Flutter Distance", tiers: ["taking-flight", "thread-the-needle", "sky-high", "endless-sky"] },
  { id: "snake-length", title: "Snake Length", tiers: ["growing-appetite", "running-out-of-room", "serpent-supreme", "endless-serpent"] },
  { id: "tower-height", title: "Tower Height", tiers: ["groundwork", "skyward", "cloud-scraper", "stratosphere"] },
  { id: "coins-earned", title: "Coins Earned", tiers: ["coin-collector", "treasure-hoard", "fortune-builder", "midas-touch"] },
  { id: "cases-opened", title: "Cases Opened", tiers: ["case-cracker", "case-connoisseur", "case-hoarder", "case-baron"] },
  { id: "achievement-hunter", title: "Achievement Hunter", tiers: ["medal-cabinet", "hall-of-fame", "trophy-room", "living-legend"] },
];

const TIER_OF = new Map(
  ACHIEVEMENT_SERIES.flatMap((series) => series.tiers.map((id, index) => [id as string, { series, tier: ACHIEVEMENT_TIERS[index], index }] as const)),
);

/** The family and tier an achievement belongs to, if it is part of one. */
export const achievementTier = (id: string) => TIER_OF.get(id);

export type RewardFilter = "all" | "coins" | "cosmetics" | "flair";
export const REWARD_FILTERS: readonly { id: RewardFilter; label: string }[] = [
  { id: "all", label: "All rewards" },
  { id: "coins", label: "Coins" },
  { id: "cosmetics", label: "Frames & decorations" },
  { id: "flair", label: "Badges & titles" },
];

export function matchesRewardFilter(definition: AchievementDefinition, filter: RewardFilter): boolean {
  if (filter === "all") return true;
  if (filter === "coins") return definition.reward.coins > 0;
  if (filter === "cosmetics") return definition.reward.items.some((id) => isCosmeticId(id));
  if (filter === "flair") return definition.reward.items.some((id) => isProfileBadgeId(id) || isProfileTitleId(id));
  return true;
}

/** Finds the achievement that grants a given cosmetic, badge or title. */
export function achievementForItem(itemId: string): AchievementDefinition | undefined {
  return ACHIEVEMENTS.find((item) => (item.reward.items as readonly string[]).includes(itemId));
}

/** Human-readable summary of an achievement's reward (e.g. "+100 coins · 2048 Sovereign"). */
export function formatAchievementReward(reward: AchievementReward): string {
  const parts: string[] = [];
  if (reward.coins > 0) parts.push(`+${reward.coins.toLocaleString("en")} coins`);
  for (const id of reward.items) parts.push(rewardItemInfo(id).name);
  return parts.join(" · ");
}

export const ARCADE_EXPLORER_GAME_IDS = ["2048", "flutter", "snake", "sudoku", "fruit-slice", "stacker"] as const;

/** Games that have achievements. */
export const ARCADE_GAME_FILTERS = ARCADE_GAMES.filter(({ id }) => ACHIEVEMENTS.some((item) => "game" in item && item.game === id)).map(({ id, title }) => ({ id, title }));
const gameStarted = z.object({ type: z.literal("game_started"), game: z.enum(ARCADE_EXPLORER_GAME_IDS) }).strict();
const runFinished = z.discriminatedUnion("game", [
  z.object({ type: z.literal("run_finished"), game: z.literal("2048"), maxTile: z.number().int().min(0).max(1_048_576) }).strict(),
  z.object({ type: z.literal("run_finished"), game: z.literal("flutter"), obstacles: z.number().int().min(0).max(100_000) }).strict(),
  z.object({ type: z.literal("run_finished"), game: z.literal("snake"), length: z.number().int().min(3).max(10000) }).strict(),
  z.object({ type: z.literal("run_finished"), game: z.literal("fruit-slice"), fruitsSliced: z.number().int().min(0).max(100_000), maxCombo: z.number().int().min(0).max(100), reason: z.enum(["bomb", "misses", "time"]), mode: z.enum(["classic", "arcade", "zen", "daily"]).optional(), bombsHit: z.number().int().min(0).max(10_000).optional() }).strict(),
  z.object({ type: z.literal("run_finished"), game: z.literal("stacker"), height: z.number().int().min(0).max(100_000), perfectStreak: z.number().int().min(0).max(100_000) }).strict(),
]);
const runProgress = z.discriminatedUnion("game", [
  z.object({ type: z.literal("run_progress"), game: z.literal("2048"), maxTile: z.number().int().min(0).max(1_048_576) }).strict(),
  z.object({ type: z.literal("run_progress"), game: z.literal("flutter"), obstacles: z.number().int().min(0).max(100_000) }).strict(),
  z.object({ type: z.literal("run_progress"), game: z.literal("snake"), length: z.number().int().min(3).max(10000) }).strict(),
  z.object({ type: z.literal("run_progress"), game: z.literal("fruit-slice"), fruitsSliced: z.number().int().min(0).max(100_000), maxCombo: z.number().int().min(0).max(100) }).strict(),
  z.object({ type: z.literal("run_progress"), game: z.literal("stacker"), height: z.number().int().min(0).max(100_000), perfectStreak: z.number().int().min(0).max(100_000) }).strict(),
]);
export const achievementEventSchema = z.discriminatedUnion("type", [
  gameStarted,
  runFinished,
  runProgress,
  z.object({ type: z.literal("gallery_open") }).strict(),
  z.object({ type: z.literal("manual_rotation") }).strict(),
]);

export type AchievementEvent = z.infer<typeof achievementEventSchema>;
export type AchievementNotice = {
  id: string;
  earnedAt: string;
  source?: "event" | "backfill";
  coins?: number;
  items?: string[];
  newItems?: string[];
  alreadyOwnedItems?: string[];
  balance?: number;
};

export const achievementDefinition = (id: string) => ACHIEVEMENTS.find((item) => item.id === id);