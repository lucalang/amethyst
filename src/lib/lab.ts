/**
 * The Lab: harmless, deliberately silly interface experiments. Every experiment is a self-contained
 * demo with fake data; none of them touch real settings, purchases, sign-in or subscriptions.
 * To add one, give it an entry here and a component in `components/lab/experiments`.
 */
export type LabExperiment = { id: string; title: string; blurb: string; tags: readonly string[] };

export const LAB_EXPERIMENTS = [
  {
    id: "uphill-volume",
    title: "Uphill Volume",
    blurb: "A volume slider on a hill. Louder means pushing the knob uphill, and gravity has opinions.",
    tags: ["slider", "physics", "sound"],
  },
  {
    id: "runaway-button",
    title: "The Shy Button",
    blurb: "A button that would really rather not be clicked. It gets tired eventually.",
    tags: ["button", "chase", "pointer"],
  },
  {
    id: "cancel-maze",
    title: "Cancel Anything",
    blurb: "Cancel eight made-up subscriptions, each with its own wildly persuasive retention flow.",
    tags: ["forms", "dark patterns", "parody"],
  },
  {
    id: "awkward-date",
    title: "Date of Birth, Eventually",
    blurb: "A date picker with a year stepper, a spinning month wheel and days entered in binary.",
    tags: ["date", "forms", "binary"],
  },
  {
    id: "password-gauntlet",
    title: "Password Gauntlet",
    blurb: "Invent a pretend password that satisfies an ever-growing list of unreasonable rules.",
    tags: ["text", "rules", "parody"],
  },
  {
    id: "shuffling-pin",
    title: "Shuffling PIN",
    blurb: "A deeply paranoid keypad that rearranges itself after every digit, then starts spelling the numbers out.",
    tags: ["keypad", "numbers", "security theatre"],
  },
  {
    id: "overqualified-calculator",
    title: "Overqualified Calculator",
    blurb: "Any simple sum, reviewed by five desks, one department stamp and a committee that can be bribed with biscuits.",
    tags: ["calculator", "forms", "bureaucracy"],
  },
  {
    id: "autocomplete-chaos",
    title: "Autocomplete Chaos",
    blurb: "Send three short messages while an eager autocomplete keeps improving what you meant. Undo teaches it.",
    tags: ["text", "typing", "autocorrect"],
  },
  {
    id: "progress-negotiator",
    title: "Progress Bar Negotiator",
    blurb: "A pretend download whose progress bar stalls until it gets cheers, compliments and, eventually, a hug.",
    tags: ["progress", "loading", "feelings"],
  },
  {
    id: "checkbox-cascade",
    title: "Checkbox Cascade",
    blurb: "Tick every box on a sign-up form where each box has strong opinions about the others.",
    tags: ["checkbox", "forms", "puzzle"],
  },
] as const satisfies readonly LabExperiment[];

export type LabExperimentId = (typeof LAB_EXPERIMENTS)[number]["id"];

export const findLabExperiment = (id: string) => LAB_EXPERIMENTS.find((experiment) => experiment.id === id) ?? null;
