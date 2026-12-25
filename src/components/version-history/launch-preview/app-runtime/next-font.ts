/**
 * `next/font/google` and `next/font/local` for whole-app demos. Only Manrope ships with the demos;
 * any other font keeps its CSS variable and falls back to a system font of the same kind. The exports
 * cover every Google font the app has imported; add new ones here.
 */
const FALLBACKS: Record<string, string> = { mono: "ui-monospace, monospace", serif: "ui-serif, Georgia, serif" };

function font(family: string) {
  return (options: { variable?: string } = {}) => {
    const kind = /mono|vt323|press_start|jetbrains/i.test(family) ? "mono" : /playfair|literata|cinzel|serif|special_elite/i.test(family) ? "serif" : "";
    const stack = `"${family.replace(/_/g, " ")}", ${FALLBACKS[kind] ?? "Manrope, ui-sans-serif, sans-serif"}`;
    if (options.variable) document.documentElement.style.setProperty(options.variable, stack);
    return { className: "", variable: "", style: { fontFamily: stack } };
  };
}

export const Barlow_Semi_Condensed = font("Barlow_Semi_Condensed");
export const Anybody = font("Anybody");
export const Bungee = font("Bungee");
export const Caveat = font("Caveat");
export const Cinzel = font("Cinzel");
export const Fredoka = font("Fredoka");
export const JetBrains_Mono = font("JetBrains_Mono");
export const Jost = font("Jost");
export const Literata = font("Literata");
export const Manrope = font("Manrope");
export const Patrick_Hand = font("Patrick_Hand");
export const Permanent_Marker = font("Permanent_Marker");
export const Playfair_Display = font("Playfair_Display");
export const Press_Start_2P = font("Press_Start_2P");
export const Special_Elite = font("Special_Elite");
export const Syne = font("Syne");
export const VT323 = font("VT323");
/** next/font/local */
const local = font("Local");
export default local;
