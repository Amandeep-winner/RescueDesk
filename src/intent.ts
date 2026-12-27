// A small nearest-neighbor classifier for paraphrases. Examples contain no pilot data.
const training = {
  slot: [
    "can you come back later",
    "could you try another time",
    "bring my package next day",
    "when can you visit again",
    "please attempt again",
    "baad mein aana",
    "phir se aana",
    "बाद में आना",
    "மீண்டும் வரவும்",
  ],
  address: [
    "my building has changed",
    "wrong location on the parcel",
    "please change the destination",
    "moved to another place",
    "update my location",
    "ghar badal gaya",
    "घर बदल गया",
    "வீடு மாறிவிட்டது",
  ],
  payment: [
    "i have no cash",
    "can i use a card",
    "send a link to pay",
    "can i pay digitally",
    "cash nahi hai",
    "पैसे नहीं हैं",
    "பணம் இல்லை",
  ],
  support: [
    "speak with somebody",
    "connect me to a person",
    "get me help from staff",
    "kisi se baat karni hai",
    "किसी से बात",
    "உதவி வேண்டும்",
  ],
};
type Intent = keyof typeof training;
function features(text: string) {
  const clean = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}]+/gu, " ")
    .trim();
  const found = new Set<string>();
  for (const word of clean.split(" ")) {
    const padded = " " + word + " ";
    for (let i = 0; i < padded.length - 2; i++)
      found.add(padded.slice(i, i + 3));
  }
  return found;
}
const model = Object.entries(training).map(([intent, examples]) => ({
  intent: intent as Intent,
  vectors: examples.map(features),
}));
export function classify(text: string) {
  const input = features(text);
  if (input.size < 5) return;
  const [first, second] = model
    .map(({ intent, vectors }) => ({
      intent,
      score: Math.max(
        ...vectors.map((v) => {
          let matches = 0;
          for (const x of v) if (input.has(x)) matches++;
          return matches / Math.sqrt(input.size * v.size);
        }),
      ),
    }))
    .sort((a, b) => b.score - a.score);
  if (first.score > 0.54 && first.score - second.score > 0.12)
    return first.intent;
}
