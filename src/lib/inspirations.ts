/**
 * Other names people type for the works named in "Inspired by: …" descriptions: original and short
 * titles plus the main characters. Keys are the works exactly as the descriptions write them.
 */
export const INSPIRATIONS: Record<string, string> = {
  "A Silent Voice": "koe no katachi shape of voice shoko nishimiya shoya ishida",
  "I Want to Eat Your Pancreas": "kimi no suizou wo tabetai kimisui sakura yamauchi haruki",
  "Tokyo Ghoul": "toukyou guuru kaneki ken touka rize juuzou suzuya arima",
  "Your Lie in April": "shigatsu wa kimi no uso kaori miyazono kousei arima",
  "Devilman Crybaby": "debiruman akira fudo ryo asuka satan amon miki",
  "Cyberpunk: Edgerunners": "2077 david martinez lucy rebecca",
  "JoJo's Bizarre Adventure": "jojo no kimyou na bouken jjba giorno giovanna dio jotaro joseph josuke bucciarati vento aureo",
  Bleach: "burichi ichigo kurosaki rukia zangetsu bankai shinigami yhwach quincy tybw",
  "The Quintessential Quintuplets": "gotoubun no hanayome 5toubun go-toubun ichika nino miku yotsuba itsuki nakano fuutarou",
  "Hokkaido Gals Are Super Adorable!": "dosanko gal wa namara menkoi gyaru minami fuyuki tsubasa",
};

const INSPIRED = /Inspired by: ([^\n]+)/;

/** The work a description names and everything it also goes by, or an empty string. */
export function inspirationText(text: string): string {
  const named = INSPIRED.exec(text)?.[1]?.trim() ?? "";
  const work = named in INSPIRATIONS ? named : named.replace(/\.$/, "");
  return work && `anime manga ${work} ${INSPIRATIONS[work] ?? ""}`;
}
