import type { Language, Mutation } from "./tms";
export interface Policy {
  tone: "friendly" | "formal" | "direct";
  languages: readonly Language[];
  actions: readonly Exclude<Mutation, "opt-out">[];
}
const defaults: Policy = {
  tone: "direct",
  languages: ["en", "hinglish", "hi", "ta"],
  actions: ["reattempt", "address", "payment-mode", "rto"],
};
// Illustrative pilot choices. Do not restrict a brand without the client's approval.
const overrides: Record<string, Partial<Policy>> = {
  boAt: { tone: "friendly" },
  Plum: { tone: "friendly" },
  Bewakoof: { tone: "friendly" },
  Mamaearth: { tone: "formal" },
  Wakefit: { tone: "formal" },
};
export function policy(brand: string): Policy {
  return { ...defaults, ...overrides[brand] };
}
export function permitted(p: Policy, language: Language, action?: Mutation) {
  return (
    action === "opt-out" ||
    (p.languages.includes(language) && (!action || p.actions.includes(action)))
  );
}
export function greeting(brand: string, lang: Language) {
  const tone = policy(brand).tone;
  const hello = { en: "Hello", hi: "नमस्ते", hinglish: "Namaste", ta: "வணக்கம்" }[
    lang
  ];
  return tone === "direct" ? "" : hello + (tone === "formal" ? ". " : "! ");
}
