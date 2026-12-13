/**
 * Who Am I?: a turn-based deduction duel. Both players get a secret character from the same roster; each can see
 * the other's character but not their own. On your turn you ask a yes/no question about yourself (the opponent
 * answers) or guess who you are. The first correct guess wins the round.
 *
 * The roster and question cards are mirrored in the database (`whoami_characters`, `whoami_cards`, see the
 * 20261218000200_who_am_i migration), which validates every answer and guess in Wager matches. Keep both in sync.
 */

export const WHO_AM_I_GAME = "who-am-i" as const;

export const GEMS = ["amethyst", "emerald", "sapphire", "ruby", "topaz"] as const;
export type Gem = (typeof GEMS)[number];
export const HAIR_STYLES = ["none", "short", "long", "curly"] as const;
export const HAIR_COLORS = ["none", "dark", "gold", "red", "silver", "violet"] as const;
export const HEADWEAR = ["none", "crown", "wizard", "cap", "flowers"] as const;
export const SKIN_TONES = ["light", "medium", "dark"] as const;
export const GENDERS = ["woman", "man"] as const;
type YesNo = "yes" | "no";

/** Every trait is a plain string so the database can compare it the same way (`traits ->> trait`). */
export type Traits = {
  gem: Gem;
  skin: (typeof SKIN_TONES)[number];
  gender: (typeof GENDERS)[number];
  hair: (typeof HAIR_STYLES)[number];
  hairColor: (typeof HAIR_COLORS)[number];
  headwear: (typeof HEADWEAR)[number];
  glasses: YesNo;
  beard: YesNo;
  earrings: YesNo;
  smiling: YesNo;
  scarf: YesNo;
  companion: YesNo;
};
export type TraitKey = keyof Traits;

export type Character = { id: string; name: string; traits: Traits };

const c = (
  id: string,
  name: string,
  gem: Gem,
  hair: Traits["hair"],
  hairColor: Traits["hairColor"],
  headwear: Traits["headwear"],
  flags: { glasses?: true; beard?: true; earrings?: true; smiling?: true; scarf?: true; companion?: true },
): Character => ({
  id,
  name,
  traits: {
    gem,
    skin: PERSON[id][0],
    gender: PERSON[id][1],
    hair,
    hairColor,
    headwear,
    glasses: flags.glasses ? "yes" : "no",
    beard: flags.beard ? "yes" : "no",
    earrings: flags.earrings ? "yes" : "no",
    smiling: flags.smiling ? "yes" : "no",
    scarf: flags.scarf ? "yes" : "no",
    companion: flags.companion ? "yes" : "no",
  },
});

/**
 * Skin tone and gender per character (20261223001200_who_am_i_skin_exact_bets). Each tone keeps the shade the
 * portrait drew before these became questions; only men have beards.
 */
const PERSON: Record<string, [Traits["skin"], Traits["gender"]]> = {
  aster: ["light", "woman"], bram: ["medium", "man"], cora: ["medium", "woman"], dax: ["dark", "man"],
  elio: ["dark", "man"], fenna: ["light", "woman"], gil: ["medium", "man"], hana: ["light", "woman"],
  iris: ["medium", "woman"], jory: ["medium", "man"], kit: ["dark", "man"], luma: ["dark", "woman"],
  milo: ["light", "man"], nell: ["medium", "woman"], orin: ["light", "man"], pip: ["medium", "man"],
  quill: ["medium", "man"], rhea: ["dark", "woman"], sol: ["dark", "man"], tamsin: ["light", "woman"],
  uma: ["medium", "woman"], vale: ["light", "man"], wren: ["medium", "woman"], zed: ["medium", "man"],
  anya: ["dark", "woman"], basil: ["dark", "man"], cleo: ["light", "woman"], dario: ["medium", "man"],
  esme: ["light", "woman"], finn: ["medium", "man"], greta: ["medium", "woman"], hugo: ["dark", "man"],
  ines: ["dark", "woman"], juno: ["light", "woman"], lark: ["medium", "woman"], moss: ["light", "man"],
};

/** The Gemfolk: original Amethyst characters, drawn from their traits (see portrait.tsx). */
export const ROSTER: readonly Character[] = [
  c("aster", "Aster", "amethyst", "long", "violet", "none", { earrings: true, smiling: true }),
  c("bram", "Bram", "emerald", "short", "dark", "cap", { beard: true, smiling: true, companion: true }),
  c("cora", "Cora", "sapphire", "curly", "red", "none", { glasses: true, earrings: true }),
  c("dax", "Dax", "ruby", "none", "none", "none", { glasses: true, scarf: true }),
  c("elio", "Elio", "topaz", "short", "gold", "crown", { smiling: true }),
  c("fenna", "Fenna", "emerald", "long", "gold", "flowers", { earrings: true, smiling: true, companion: true }),
  c("gil", "Gil", "sapphire", "short", "silver", "wizard", { glasses: true, beard: true, companion: true }),
  c("hana", "Hana", "amethyst", "curly", "dark", "none", { smiling: true, scarf: true }),
  c("iris", "Iris", "ruby", "long", "silver", "crown", { earrings: true }),
  c("jory", "Jory", "topaz", "curly", "red", "cap", { smiling: true, scarf: true, companion: true }),
  c("kit", "Kit", "amethyst", "short", "red", "none", { glasses: true, smiling: true, companion: true }),
  c("luma", "Luma", "sapphire", "long", "dark", "flowers", { earrings: true, scarf: true }),
  c("milo", "Milo", "ruby", "short", "gold", "none", { beard: true, smiling: true, scarf: true }),
  c("nell", "Nell", "emerald", "curly", "silver", "none", { glasses: true, earrings: true }),
  c("orin", "Orin", "topaz", "none", "none", "wizard", { companion: true }),
  c("pip", "Pip", "amethyst", "short", "gold", "cap", { glasses: true, smiling: true }),
  c("quill", "Quill", "sapphire", "curly", "violet", "crown", { glasses: true, smiling: true }),
  c("rhea", "Rhea", "ruby", "long", "red", "none", { earrings: true, smiling: true, scarf: true }),
  c("sol", "Sol", "topaz", "short", "dark", "none", { scarf: true }),
  c("tamsin", "Tamsin", "emerald", "long", "violet", "wizard", { earrings: true }),
  c("uma", "Uma", "amethyst", "none", "none", "flowers", { earrings: true, smiling: true }),
  c("vale", "Vale", "sapphire", "short", "dark", "none", { beard: true, smiling: true }),
  c("wren", "Wren", "emerald", "short", "red", "none", { companion: true }),
  c("zed", "Zed", "ruby", "curly", "dark", "cap", { glasses: true, beard: true, smiling: true }),
  // The second dozen (20261223000500_who_am_i_turns): a bigger board makes every round last longer.
  c("anya", "Anya", "topaz", "long", "dark", "crown", { earrings: true, scarf: true }),
  c("basil", "Basil", "amethyst", "curly", "silver", "wizard", { glasses: true, beard: true }),
  c("cleo", "Cleo", "ruby", "short", "violet", "flowers", { smiling: true, companion: true }),
  c("dario", "Dario", "emerald", "none", "none", "cap", { beard: true, smiling: true }),
  c("esme", "Esme", "sapphire", "long", "gold", "none", { glasses: true, smiling: true, companion: true }),
  c("finn", "Finn", "topaz", "curly", "gold", "none", { beard: true, scarf: true, companion: true }),
  c("greta", "Greta", "emerald", "short", "silver", "crown", { glasses: true, earrings: true, scarf: true }),
  c("hugo", "Hugo", "sapphire", "none", "none", "none", { beard: true, smiling: true, scarf: true }),
  c("ines", "Ines", "amethyst", "long", "red", "cap", { earrings: true, companion: true }),
  c("juno", "Juno", "ruby", "curly", "violet", "none", { earrings: true, smiling: true }),
  c("lark", "Lark", "topaz", "long", "silver", "flowers", { glasses: true, companion: true }),
  c("moss", "Moss", "emerald", "curly", "dark", "wizard", { smiling: true, scarf: true }),
];

/** Question categories: a UI grouping only (the database mirrors each card's trait, op and value, not its group). */
export type CardGroup = "Person" | "Gem" | "Hair" | "Hair color" | "Headwear" | "Face" | "Extras";
export type Card = {
  id: string;
  group: CardGroup;
  /** Asked about yourself: "Is my gem a ruby?" */
  prompt: string;
  /** Short chip label: "Ruby gem". */
  short: string;
  trait: TraitKey;
  /** `eq`: the trait equals `value`; `ne`: it doesn't (used for "wearing anything on my head?"). */
  op: "eq" | "ne";
  value: string;
  /** Extra search words (synonyms, colors) for the question search. */
  keywords: string;
};

const GEM_WORDS: Record<Gem, string> = { amethyst: "an amethyst (purple)", emerald: "an emerald (green)", sapphire: "a sapphire (blue)", ruby: "a ruby (red)", topaz: "a topaz (gold)" };
const GEM_KEYWORDS: Record<Gem, string> = { amethyst: "purple violet lilac", emerald: "green", sapphire: "blue", ruby: "red crimson", topaz: "gold yellow orange amber" };
const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The predefined questions. Each one is answerable for every character from its traits alone. */
export const CARDS: readonly Card[] = [
  { id: "gender-woman", group: "Person", prompt: "Am I a woman?", short: "Woman", trait: "gender", op: "eq", value: "woman", keywords: "gender female girl lady she her sex" },
  { id: "gender-man", group: "Person", prompt: "Am I a man?", short: "Man", trait: "gender", op: "eq", value: "man", keywords: "gender male boy guy he him sex" },
  ...SKIN_TONES.map((tone): Card => ({
    id: `skin-${tone}`,
    group: "Person",
    prompt: `Is my skin ${tone}?`,
    short: `${cap(tone)} skin`,
    trait: "skin",
    op: "eq",
    value: tone,
    keywords: `skin tone colour color complexion ${{ light: "fair pale", medium: "tan olive brown", dark: "deep brown black" }[tone]}`,
  })),
  ...GEMS.map((gem): Card => ({ id: `gem-${gem}`, group: "Gem", prompt: `Is my gem ${GEM_WORDS[gem]}?`, short: cap(gem), trait: "gem", op: "eq", value: gem, keywords: `gem stone jewel badge color colour ${GEM_KEYWORDS[gem]}` })),
  { id: "hair-none", group: "Hair", prompt: "Am I bald?", short: "Bald", trait: "hair", op: "eq", value: "none", keywords: "hair hairless no hair shaved head" },
  { id: "hair-short", group: "Hair", prompt: "Is my hair short?", short: "Short", trait: "hair", op: "eq", value: "short", keywords: "hair style haircut" },
  { id: "hair-long", group: "Hair", prompt: "Is my hair long?", short: "Long", trait: "hair", op: "eq", value: "long", keywords: "hair style flowing" },
  { id: "hair-curly", group: "Hair", prompt: "Is my hair curly?", short: "Curly", trait: "hair", op: "eq", value: "curly", keywords: "hair style curls wavy afro" },
  ...(["dark", "gold", "red", "silver", "violet"] as const).map((color): Card => ({
    id: `color-${color}`,
    group: "Hair color",
    prompt: `Is my hair ${color}?`,
    short: cap(color),
    trait: "hairColor",
    op: "eq",
    value: color,
    keywords: `hair colour color ${{ dark: "black brown brunette", gold: "blond blonde yellow golden", red: "ginger auburn orange", silver: "grey gray white old", violet: "purple lilac" }[color]}`,
  })),
  { id: "head-any", group: "Headwear", prompt: "Am I wearing anything on my head?", short: "Any headwear", trait: "headwear", op: "ne", value: "none", keywords: "head hat headwear anything wearing" },
  { id: "head-crown", group: "Headwear", prompt: "Am I wearing a crown?", short: "Crown", trait: "headwear", op: "eq", value: "crown", keywords: "head royal king queen tiara gold" },
  { id: "head-wizard", group: "Headwear", prompt: "Am I wearing a pointed hat?", short: "Pointed hat", trait: "headwear", op: "eq", value: "wizard", keywords: "head wizard witch magic star blue" },
  { id: "head-cap", group: "Headwear", prompt: "Am I wearing a cap?", short: "Cap", trait: "headwear", op: "eq", value: "cap", keywords: "head hat baseball orange peak" },
  { id: "head-flowers", group: "Headwear", prompt: "Am I wearing a flower wreath?", short: "Flower wreath", trait: "headwear", op: "eq", value: "flowers", keywords: "head flowers floral garland blossoms" },
  { id: "glasses", group: "Face", prompt: "Do I wear glasses?", short: "Glasses", trait: "glasses", op: "eq", value: "yes", keywords: "face eyes spectacles specs lenses" },
  { id: "beard", group: "Face", prompt: "Do I have a beard?", short: "Beard", trait: "beard", op: "eq", value: "yes", keywords: "face facial hair chin whiskers" },
  { id: "smiling", group: "Face", prompt: "Am I smiling?", short: "Smiling", trait: "smiling", op: "eq", value: "yes", keywords: "face mouth happy grin smile expression" },
  { id: "earrings", group: "Face", prompt: "Do I wear earrings?", short: "Earrings", trait: "earrings", op: "eq", value: "yes", keywords: "ears jewelry jewellery piercing" },
  { id: "scarf", group: "Extras", prompt: "Do I wear a scarf?", short: "Scarf", trait: "scarf", op: "eq", value: "yes", keywords: "neck pink clothing" },
  { id: "companion", group: "Extras", prompt: "Do I have a little companion?", short: "Companion", trait: "companion", op: "eq", value: "yes", keywords: "pet wisp friend sidekick spirit ghost creature" },
];
export const CARD_GROUPS: readonly CardGroup[] = ["Person", "Gem", "Hair", "Hair color", "Headwear", "Face", "Extras"];

const CARD_BY_ID = new Map(CARDS.map((card) => [card.id, card]));
export const cardById = (id: string | null | undefined) => (id ? CARD_BY_ID.get(id) : undefined);

/** The truthful answer to a card for a character. */
export function cardTruth(character: Character, card: Card) {
  const value = character.traits[card.trait];
  return card.op === "eq" ? value === card.value : value !== card.value;
}

const signature = (character: Character) => CARDS.map((card) => (cardTruth(character, card) ? 1 : 0)).join("");

/**
 * Fair play: only characters with every trait set and a card signature no other character shares can be dealt,
 * so the cards can always tell any two candidates apart and every answer is consistent.
 */
function fairRoster(roster: readonly Character[]) {
  const counts = new Map<string, number>();
  for (const character of roster) counts.set(signature(character), (counts.get(signature(character)) ?? 0) + 1);
  return roster.filter((character) => {
    const complete = (Object.keys(character.traits) as TraitKey[]).every((key) => typeof character.traits[key] === "string" && character.traits[key].length > 0);
    const bald = character.traits.hair === "none";
    // Hair color "none" exactly when bald, so the hair color cards never contradict the hair cards.
    const hairConsistent = bald === (character.traits.hairColor === "none");
    return complete && hairConsistent && counts.get(signature(character)) === 1;
  });
}

/** The characters that can be dealt and appear on the board. */
export const PLAYABLE: readonly Character[] = fairRoster(ROSTER);
const CHARACTER_BY_ID = new Map(PLAYABLE.map((character) => [character.id, character]));
export const characterById = (id: string | null | undefined) => (id ? CHARACTER_BY_ID.get(id) : undefined);

/** Plain-language trait sheet, used for answering about the character you can see (and for screen readers). */
export function describeTraits(t: Traits): string[] {
  const hair = t.hair === "none" ? "Bald" : `${cap(t.hair)} ${t.hairColor} hair`;
  const head = { none: "Nothing on their head", crown: "Crown", wizard: "Pointed hat", cap: "Cap", flowers: "Flower wreath" }[t.headwear];
  return [
    cap(t.gender),
    `${cap(t.skin)} skin`,
    `${cap(t.gem)} gem`,
    hair,
    head,
    t.glasses === "yes" ? "Glasses" : "No glasses",
    t.beard === "yes" ? "Beard" : "No beard",
    t.earrings === "yes" ? "Earrings" : "No earrings",
    t.smiling === "yes" ? "Smiling" : "Not smiling",
    t.scarf === "yes" ? "Scarf" : "No scarf",
    t.companion === "yes" ? "Has a companion" : "No companion",
  ];
}

// --- Deduction helpers (the board's auto-cross and the bot) -------------------------------------------

/** What a player has learned about their own identity. */
export type Knowledge = {
  /** Card answers about yourself (card id → answer). Custom questions aren't machine-checkable and aren't here. */
  answers: Record<string, boolean>;
  /** Characters you guessed wrongly. */
  wrong: string[];
  /** The opponent's visible character: identities are always different, so it can't be yours. */
  exclude: string | null;
};

export const emptyKnowledge = (exclude: string | null = null): Knowledge => ({ answers: {}, wrong: [], exclude });

export function candidatesFor(knowledge: Knowledge, roster: readonly Character[] = PLAYABLE) {
  return roster.filter((character) => {
    if (character.id === knowledge.exclude || knowledge.wrong.includes(character.id)) return false;
    return Object.entries(knowledge.answers).every(([id, answer]) => {
      const card = cardById(id);
      return !card || cardTruth(character, card) === answer;
    });
  });
}

/** Cards that would still split the candidates (asking any other card can't teach anything). */
export function usefulCards(candidates: readonly Character[], asked: Iterable<string>) {
  const done = new Set(asked);
  return CARDS.filter((card) => {
    if (done.has(card.id)) return false;
    const yes = candidates.filter((character) => cardTruth(character, card)).length;
    return yes > 0 && yes < candidates.length;
  });
}

// --- The bot ------------------------------------------------------------------------------------------

export type BotLevel = "easy" | "normal" | "sharp";
export const BOT_LEVELS: { id: BotLevel; label: string; hint: string }[] = [
  { id: "easy", label: "Easy", hint: "Asks any useful card and guesses only when sure" },
  { id: "normal", label: "Normal", hint: "Asks the card that splits its options best" },
  { id: "sharp", label: "Sharp", hint: "Splits best and takes a 50/50 guess when it’s worth it" },
];

export type BotMove = { kind: "ask"; card: Card } | { kind: "guess"; character: Character };

/**
 * The bot's move from what it legitimately knows: its own answered cards, its wrong guesses and the player's
 * visible character. It never reads its own identity. `random` makes ties and Easy picks; pass a seeded one for
 * repeatable play.
 */
export function botMove(knowledge: Knowledge, level: BotLevel, random: () => number = Math.random): BotMove {
  const candidates = candidatesFor(knowledge);
  const pick = <T,>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  if (candidates.length === 1) return { kind: "guess", character: candidates[0] };
  if (level === "sharp" && candidates.length === 2) return { kind: "guess", character: pick(candidates) };
  const cards = usefulCards(candidates, Object.keys(knowledge.answers));
  if (cards.length === 0) return { kind: "guess", character: pick(candidates) };
  if (level === "easy") return { kind: "ask", card: pick(cards) };
  const score = (card: Card) => Math.abs(candidates.filter((character) => cardTruth(character, card)).length * 2 - candidates.length);
  const best = Math.min(...cards.map(score));
  return { kind: "ask", card: pick(cards.filter((card) => score(card) === best)) };
}

// --- Wager rounds (server state as each player may see it) ---------------------------------------------

/** One turn: a question (or a guess) and time to read the answer. The opponent has 30 s to answer. */
export const WHO_AM_I_TURN_SECONDS = 60;
export const WHO_AM_I_ANSWER_SECONDS = 30;
export const WHO_AM_I_MAX_STRIKES = 3;
export const WHO_AM_I_MAX_TURNS = 80;
export const CUSTOM_QUESTION_MAX = 140;
export const CUSTOM_QUESTION_MIN = 3;

export type Side = "you" | "them";
export type CustomAnswer = "yes" | "no" | "unsure" | "none";

export type WhoAmIEvent = {
  seq: number;
  by: Side | "system";
  kind: "start" | "ask" | "answer" | "guess" | "timeout" | "pass" | "end";
  card: string | null;
  text: string | null;
  answer: CustomAnswer | null;
  guess: string | null;
  correct: boolean | null;
  auto: boolean;
  at: string;
};

export type WhoAmIState = {
  now: string;
  round: number;
  wagerStatus: string;
  roundOutcome: "host" | "opponent" | "tie" | "void" | null;
  phase: "lobby" | "pick" | "ask" | "answer" | "review" | "done";
  /** While picking: whether you have picked their character, and whether they have picked yours. */
  picked?: { you: boolean; them: boolean };
  seq: number;
  joined: { you: boolean; them: boolean };
  names: { you: string; them: string };
  turn: Side | null;
  deadline: string | null;
  roundDeadline: string;
  /** Your own identity stays null until the round is over. */
  identity: { you: string | null; them: string | null };
  pending: { kind: "card" | "custom"; card: string | null; text: string | null } | null;
  custom: { you: boolean | null; them: boolean | null; enabled: boolean };
  strikes: { you: number; them: number };
  turns: number;
  winner: Side | null;
  reason: "guess" | "timeout" | "no_show" | "turn_limit" | null;
  events: WhoAmIEvent[];
};

const range = (from: number, to: number) => `${String.fromCharCode(from)}-${String.fromCharCode(to)}`;
/** Control, zero-width, bidi-override and line/paragraph separator characters. */
const INVISIBLE = new RegExp(`[${range(0x00, 0x1f)}${range(0x7f, 0x9f)}${range(0x200b, 0x200f)}${range(0x2028, 0x202e)}${range(0x2060, 0x206f)}${String.fromCharCode(0xfeff)}]`, "g");

/** Mirrors the database's cleanup: no control characters, single spaces, trimmed. */
export function cleanQuestion(text: string) {
  return text
    .replace(INVISIBLE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const WHO_AM_I_RULES = [
  "You and your opponent each get a secret character from the same board of Gemfolk. You can see theirs, but not your own. Against the computer the two are always different; in a Wager you pick each other’s, so they can match.",
  "On your turn, ask one yes/no question about yourself, or make a guess. Your opponent answers questions about you; you answer theirs.",
  "Use the board to cross out characters who don’t fit what you’ve learned. In a Wager you press Continue when you’re done; a turn lasts up to a minute.",
  "Guess right and you win the round. Guess wrong and the turn simply passes.",
];
