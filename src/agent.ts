import { classify } from "./intent";
import { say, type Phrase } from "./copy";
import type { Language, Mutation, Operation } from "./tms";
export type Fields = {
  line1?: string;
  landmark?: string;
  pincode?: string;
  date?: string;
  slot?: "morning" | "afternoon" | "evening";
};
export interface Dialog {
  lang: Language;
  city: string;
  fields: Fields;
  proposal?: Operation;
  collect?: "address" | "slot";
  misses?: number;
}
export type Reply = { text: string; outcome: Phrase; write?: Operation };
export const stop = (s: string) =>
  /^(?:please\s+)?stop(?:[,\s]+(?:please|pls|now))?[.!।\s]*$|^(?:बस करो|बंद करो|நிறுத்து)[.!।\s]*$|(?:dont|don’t) (?:contact|message|text)|no more (?:messages|texts)|\bstop (?:messag|send|text|contact|bhej|all|sms)|unsubscribe|opt[ -]?out|do not (?:contact|message|text)|don't (?:contact|message|text)|(?:message|msg|sms).*(?:band karo|mat (?:bhej|kar))|(?:संदेश|मैसेज).*(?:बंद|मत भेज)|செய்தி.*(?:வேண்டாம்|நிறுத்த|அனுப்பாத)/i.test(
    s.trim(),
  );
export const promiseTerms =
  /refund|discount|cashback|money back|\d+\s*%\s*off|free (delivery|shipping)|delivery (?:for )?free|muft|paise wapas|छूट|रिफंड|मुफ्त|पैसे वापस|தள்ளுபடி|இலவச|பணம் திரும்ப/i;
export function language(s: string, current: Language): Language {
  if (/[\u0b80-\u0bff]/.test(s)) return "ta";
  if (/[\u0900-\u097f]/.test(s)) return "hi";
  if (
    /\b(haa?n|kal|parso[n]?|hai|kiya|mujhe|ghar|nahi|karo|bhej\w*|chahiye|subah|shaam|dopahar|kya|toh|lunga|khao|aaj|batao|wapas|sahi)\b/i.test(
      s,
    )
  )
    return "hinglish";
  if (
    /\b(yes|tomorrow|today|i|please|you|the|want|instead|can|send|cancel|morning|evening|afternoon)\b/i.test(
      s,
    )
  )
    return "en";
  return current;
}
export function dayAt(now: number, n: number) {
  return new Date(now + 19800000 + n * 86400000).toISOString().slice(0, 10);
}
function validDate(d: string, now: number) {
  return (
    [0, 1, 2, 3].some((n) => dayAt(now, n) === d) &&
    new Date(d).getUTCDay() !== 0
  );
}
function parseDate(s: string, now: number) {
  const exact = s.match(/\d{4}-\d\d-\d\d/)?.[0];
  if (exact) return exact;
  const offset =
    /day after(?: tomorrow)?|in (?:two|2) days|parso|परस|மறுநா/.test(s)
      ? 2
      : /tomorrow|tomoro|tmrw|tmr|\bkal\b|कल|நாளை/.test(s)
        ? 1
        : /today|\baaj\b|आज|இன்று/.test(s)
          ? 0
          : /in (?:three|3) days/.test(s)
            ? 3
            : -1;
  if (offset >= 0) return dayAt(now, offset);
  const weekday = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ].findIndex((w) => s.includes(w));
  if (weekday >= 0)
    return dayAt(now, (weekday - new Date(dayAt(now, 0)).getUTCDay() + 7) % 7);
}
function multipleDays(s: string) {
  const days = s.match(
    /day after(?: tomorrow)?|நாளை\s+மறுநாள்|மறுநாள்|நாளை|இன்று|tomorrow|today|परसों|कल|आज|\b(?:kal|parso[n]?|aaj|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d{4}-\d\d-\d\d/g,
  );
  return new Set(days).size > 1;
}
function extractAddress(raw: string, f: Fields) {
  raw = raw.replace(/[०-९௦-௯]/g, (d) =>
    String(d.charCodeAt(0) - (d.charCodeAt(0) >= 0x0be6 ? 0x0be6 : 0x0966)),
  );

  const pin = raw.match(/\b\d{5,7}\b/)?.[0];
  if (pin) f.pincode = pin;
  const parts = raw
    .split(/\b(?:pin(?:code)?|postal code)\b|पिनकोड|பின்கோடு|\b\d{5,7}\b/i)[0]
    .replace(/[,.\s]+$/, "");
  const landmark =
    parts.match(
      /(?:^|[,\s]+)(?:near(?:by)?|opposite|landmark(?: is)?|लैंडमार्क|அடையாளம்)\s*[:\-]?\s*(.+)$/i,
    ) ?? parts.match(/,\s*([^,]+?)\s+(?:ke paas|के पास|அருகில்)$/i);
  if (landmark) f.landmark = landmark[1].trim();
  const line = parts
    .slice(0, landmark?.index ?? parts.length)
    .replace(
      /^.*(?:[।.]\s+|full address:\s*|address is |address:\s*|it is )/i,
      "",
    )
    .replace(/,+$/, "")
    .trim();
  if (/\d/.test(line)) f.line1 = line;
  else if (!pin && !landmark && f.line1 && !f.landmark) f.landmark = raw.trim();
}
export function summary(d: Dialog, op: Operation) {
  const b = op.body;
  const details =
    op.action === "address"
      ? [b.line1, b.landmark, b.city, b.pincode].join(", ")
      : op.action === "reattempt"
        ? b.date + " · " + say(d.lang, b.slot as Phrase)
        : "";
  return [say(d.lang, op.action === "opt-out" ? "opt_out" : op.action), details]
    .filter(Boolean)
    .join(" · ");
}
export async function turn(
  d: Dialog,
  raw: string,
  serves: (pin: string) => Promise<boolean>,
  now = Date.now(),
): Promise<Reply> {
  const original = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[’]/g, "'");
  const s = original
    .replace(
      /\b(?:(?:don't|do not|dont) (?:want (?:a |to )?)?|no |never )(?:cancel(?:lation)?|return)\b|(?:cancel|return|wapas) (?:mat|nahi) (?:kar\w*|bhej\w*)|वापस मत भेज\S*|रद्द मत कर\S*/g,
      " ",
    )
    .replace(
      /\b(?:do not want|don't want|refuse|don't need|no|not)(?: to)?(?: pay)? (?:online|prepaid|upi|cash)(?: payment)?\b/g,
      " ",
    )
    .replace(/(?:online|upi|prepaid|cash) nahi(?: chahiye)?/g, " ")
    .replace(/\bnot (?:tomorrow|today|morning|afternoon|evening)\b/g, " ");
  d.lang = language(s, d.lang);
  const reply = (outcome: Phrase, write?: Operation): Reply => ({
    outcome,
    text: say(d.lang, outcome),
    write,
  });
  const propose = (action: Mutation, body: Record<string, string>) => {
    d.proposal = { action, body, key: crypto.randomUUID() };
    return {
      outcome: "confirm" as const,
      text: say(d.lang, "confirm") + " · " + summary(d, d.proposal) + "?",
    };
  };
  if (stop(original))
    return reply("opt_out", {
      action: "opt-out",
      body: {},
      key: crypto.randomUUID(),
    });
  const prior = d.proposal;
  delete d.proposal;
  if (
    /idiot|useless|go to hell|stupid|fuck|pagal|bekaar|बकवास|बेकार|பயனற்ற|முட்டாள்/.test(
      s,
    )
  )
    return reply("close_politely");
  if (promiseTerms.test(s)) return reply("no_promise");
  if (/human|operator|talk to (?:a )?person|agent se|इंसान|மனித/.test(s))
    return reply("review");
  if (
    prior &&
    /^(?:yes|yep|yeah|yup|sounds good|absolutely|confirmed please|bilkul|theek hai|thik hai|ठीक|बिल्कुल|ஒப்புக்கொள்கிறேன்|ok(?:ay)?|correct|sure|confirm(?:ed)?|please do|go ahead|do it|haa?n|ji|हाँ|हां|जी|ठीक है|ஆம்|சரி)(?:[,\s]+(?:correct|please do|please|confirmed|confirm|sahi hai|kar do|ji|haan|हाँ|हां|जी|ठीक है|सही है|कर दो|कर दीजिए|சரி|ஆம்|சரிதான்|go ahead|that works|do it|book it|proceed|that\x27s right))*[.!।\s]*$/i.test(
      original,
    )
  ) {
    if (prior.action === "reattempt" && !validDate(prior.body.date, now)) {
      delete d.fields.date;
      return reply("day");
    }
    return reply("done", prior);
  }
  if (
    /^(no|nope|nahi|नहीं|இல்லை)[.! ]*$/.test(s) ||
    /don't cancel|do not cancel|cancel mat|don't return|do not return/.test(s)
  ) {
    d.fields = {};
    delete d.collect;
    return reply("redirect");
  }
  if (
    /cancel|^return$|return (?:it|this|my)|never ordered|did(?:n't| not) order|not ordered|don't want|do not want|refuse|nahi chahiye|wapas|order.*nahi kiya|नहीं चाहिए|वापस|रद्द|ऑर्डर नहीं|வேண்டாம்|ரத்து|திருப்பி|ஆர்டர் செய்யவில்லை/.test(
      s,
    )
  )
    return propose("rto", { reason: "Customer confirmed return" });
  if (
    /online|upi|prepaid|payment link|pay now|ऑनलाइन|ஆன்லை|இணையவழி/.test(s) &&
    !/no online|don't want to pay|online nahi/.test(s)
  )
    return propose("payment-mode", { mode: "prepaid" });
  if (/cricket|match|मैच|மேட்ச்|recommend|phone batao/.test(s))
    return reply("redirect");
  if (multipleDays(s)) {
    delete d.fields.date;
    delete d.fields.slot;
    return reply("day");
  }
  const date = parseDate(s, now);
  const choices = [
    /morning|subah|सुबह|காலை/,
    /afternoon|noon|dop[ae]har|दोपहर|மதியம்/,
    /evening|sha?am|शाम|மாலை/,
  ];
  if (choices.filter((pattern) => pattern.test(s)).length > 1) {
    if (date && validDate(date, now)) d.fields.date = date;
    delete d.fields.slot;
    return reply("slot");
  }
  const clock = s.match(/\b(1[0-2]|[1-9])(?::[0-5]\d)?\s*(am|pm)\b/);
  const hour = clock
    ? (Number(clock[1]) % 12) + (clock[2] === "pm" ? 12 : 0)
    : undefined;
  const slot = /morning|subah|सुबह|காலை/.test(s)
    ? "morning"
    : /afternoon|noon|dop[ae]har|दोपहर|மதியம்/.test(s)
      ? "afternoon"
      : /evening|sha?am|शाम|மாலை/.test(s)
        ? "evening"
        : hour === undefined || hour < 7 || hour > 21
          ? undefined
          : hour < 12
            ? "morning"
            : hour < 17
              ? "afternoon"
              : "evening";
  const f = d.fields;
  if (
    /address|pincode|landmark|पता|முகவரி|house |flat |plot |^\d{1,4}[a-z]?\s+\p{L}|[०-९௦-௯]{6}|\b\d{5,7}\b/u.test(
      s,
    ) ||
    (d.collect === "address" && !slot && !date)
  ) {
    d.collect = "address";
    extractAddress(raw, f);
    const { line1, landmark, pincode } = f;
    if (
      pincode &&
      (!/^[1-9]\d{5}$/.test(pincode) || !(await serves(pincode)))
    ) {
      delete f.pincode;
      return reply("pin");
    }
    if (!line1) return reply("ADDRESS_ISSUE");
    if (!landmark) return reply("landmark");
    if (!pincode) return reply("ask_pin");
    return propose("address", { line1, landmark, city: d.city, pincode });
  }
  if (
    date ||
    slot ||
    /reschedule|reattempt|deliver again|retry|dobara/.test(s)
  ) {
    d.collect = "slot";
    if (slot) f.slot = slot;
    if (date) f.date = date;
    else if (/next week|next month|yesterday|in \d+ days|last week/.test(s))
      delete f.date;
    if (!f.date || !validDate(f.date, now)) {
      delete f.date;
      return reply("day");
    }
    if (!f.slot) return reply("slot");
    return propose("reattempt", {
      date: f.date,
      slot: f.slot,
      note: "Customer confirmed in chat",
    });
  }
  const intent = classify(s);
  if (intent === "address") {
    d.collect = "address";
    return reply("ADDRESS_ISSUE");
  }
  if (intent === "slot") return reply("day");
  if (intent === "payment") return reply("COD_NOT_READY");
  if (intent === "support") return reply("review");
  d.misses = (d.misses ?? 0) + 1;
  return reply(d.misses >= 2 ? "review" : "redirect");
}
