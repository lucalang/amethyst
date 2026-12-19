/**
 * Username moderation: offensive names (English and German) are refused at sign-up and on rename. The database
 * runs the same check (public.username_allowed, migration 20261223001800_username_moderation.sql), so a name
 * can't slip past this code by calling the API directly. Keep both lists and the character map in step; a unit
 * test compares them.
 *
 * A name is folded first: lower case, accents and look-alike digits or symbols mapped to letters (0→o, 1→i,
 * 3→e, 4→a, 5→s, 7→t, 8→b, @→a, $→s, !→i, ß→ss), then everything but a–z removed, so spacing and l33t tricks
 * ("F.u_c k", "sh1t") still match. Repeated letters are squeezed too ("fuuuck").
 */

export const USERNAME_BLOCKED = "That username isn’t allowed. Pick a different one.";

export const FOLD_FROM = "àáâãäåèéêëìíîïòóôõöùúûüýÿñç013457@$!8";
export const FOLD_TO = "aaaaaaeeeeiiiiooooouuuuyyncoieastasib";

/** Matched anywhere in the folded name. */
export const BLOCKED_ANYWHERE = [
  // English
  "fuck", "shit", "bitch", "cunt", "nigger", "nigga", "faggot", "retard", "whore", "slut", "penis", "vagina",
  "pussy", "porn", "hitler", "nazi", "kkk", "pedophile", "paedophile", "molest", "jizz", "wank", "twat", "bastard",
  "asshole", "dildo", "blowjob", "handjob", "tranny", "chink", "kike", "wetback", "siegheil",
  // German
  "scheiss", "arschloch", "fotze", "hurensohn", "wichser", "wixxer", "schlampe", "missgeburt", "spast", "schwuchtel",
  "kanake", "neger", "ficken", "ficker", "nutte", "judensau",
] as const;

/** Matched only as a whole word (or the whole name), because they also hide inside harmless words. */
export const BLOCKED_WORDS = [
  "ass", "arse", "tit", "tits", "cum", "fag", "fags", "hoe", "sex", "rape", "raped", "rapist", "anal", "anus", "cock",
  "dick", "dicks", "coon", "spic", "pedo", "paedo", "hure", "arsch", "fick", "mongo", "behindert",
] as const;

/** Harmless words that contain a blocked one; removed before checking. */
export const ALLOWED_INSIDE = ["scunthorpe", "penistone", "shiitake", "shitake", "snigger"] as const;

function fold(value: string) {
  const map = new Map([...FOLD_FROM].map((char, index) => [char, FOLD_TO[index]]));
  return [...value.toLowerCase().replaceAll("ß", "ss")].map((char) => map.get(char) ?? char).join("");
}

const squeeze = (value: string) => value.replace(/(.)\1+/g, "$1");
const squeezeToTwo = (value: string) => value.replace(/(.)\1\1+/g, "$1$1");

/** True when the name is fine to show other members. */
export function usernameAllowed(name: string) {
  const folded = fold(name);
  let compact = folded.replace(/[^a-z]/g, "");
  for (const word of ALLOWED_INSIDE) compact = compact.replaceAll(word, "");
  const forms = [compact, squeezeToTwo(compact)];
  const squeezed = squeeze(compact);
  for (const word of BLOCKED_ANYWHERE) {
    if (forms.some((form) => form.includes(word))) return false;
    if (squeeze(word) === word && squeezed.includes(word)) return false;
  }
  const tokens = new Set(folded.split(/[^a-z]+/).filter(Boolean));
  tokens.add(compact);
  for (const token of [...tokens]) tokens.add(squeeze(token));
  return !BLOCKED_WORDS.some((word) => tokens.has(word));
}
