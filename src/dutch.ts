// A Dutch word to learn each day: its meaning, and easy example sentences
// glossed word by word (each Dutch word with its English underneath), plus
// the whole sentence in English.
//
// Written by an AI model through OpenRouter (dutch.openrouter: a personal
// key, kept only in the settings on the machine that runs the dashboard),
// pitched at dutch.level (CEFR, default A2: the inburgering exam level). One
// lesson a day, made shortly after midnight whether or not the TV is on, and
// kept on disk ($STATE_DIRECTORY) with the words already taught, so restarts
// never ask again and words don't repeat. That's one request a day, far
// inside OpenRouter's free allowance (50 a day). Models are tried in order
// (dutch.models), so a free model being withdrawn doesn't blank the panel.
// Without a key, or until the first lesson arrives, a built-in demo shows.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getConfig } from "./config.js";
import { broadcast, onConnect } from "./live.js";
import { zonedTime } from "./time.js";

export const DUTCH_TARGET = "dutch";

export type Gloss = { nl: string; en: string; focus?: boolean }; // focus: the word being learnt
export type Example = { words: Gloss[]; en: string };
export type Lesson = {
  word: string; // nouns with their article: "de afspraak"
  pronunciation: string; // a reading guide, not IPA
  type: string; // "adjective", "noun (plural: afspraken)"
  meaning: string;
  examples: Example[];
  demo?: boolean;
  level?: string;
};

export const DEFAULT_MODELS = ["google/gemma-4-31b-it:free", "nvidia/nemotron-3-ultra-550b-a55b:free", "openrouter/free"];

const DEMO: Lesson = {
  word: "gezellig",
  pronunciation: "khuh-ZEL-ukh",
  type: "adjective",
  meaning: "cosy, warm and pleasant: the feeling of a good time together",
  examples: [
    {
      words: [
        { nl: "Het", en: "the" },
        { nl: "feest", en: "party" },
        { nl: "was", en: "was" },
        { nl: "heel", en: "very" },
        { nl: "gezellig", en: "cosy", focus: true },
      ],
      en: "The party was really nice and cosy.",
    },
    {
      words: [
        { nl: "We", en: "we" },
        { nl: "drinken", en: "drink" },
        { nl: "thee", en: "tea" },
        { nl: "in", en: "in" },
        { nl: "een", en: "a" },
        { nl: "gezellig", en: "cosy", focus: true },
        { nl: "café", en: "café" },
      ],
      en: "We're drinking tea in a cosy café.",
    },
  ],
  demo: true,
};

// Everyday A2 themes (the inburgering exam's), one per day in turn, so the
// words cover them all instead of circling a favourite few.
const THEMES = [
  "living and housing (renting, rooms, repairs, neighbours)",
  "work and looking for a job",
  "health and the doctor (huisarts, pharmacy, appointments)",
  "shopping and paying",
  "public transport and travel",
  "the weather and seasons",
  "family and relationships",
  "the municipality and official letters (gemeente, forms, registration)",
  "school and children",
  "food, cooking and eating out",
  "free time, hobbies and sport",
  "time, dates and making appointments",
  "the body and feelings",
  "money, bills and the bank",
  "the house and household chores",
  "clothes",
  "phone calls, email and messages",
  "the neighbourhood and directions",
  "celebrations and Dutch customs",
  "common verbs of daily life",
  "useful adjectives and adverbs",
  "small words that glue sentences together (omdat, toch, al, nog, pas)",
];

type Store = { lessons: Record<string, Lesson>; taught: string[] };
let store: Store = { lessons: {}, taught: [] };
let render: ((l: Lesson) => Promise<string>) | undefined;

const file = () => (process.env.STATE_DIRECTORY ? join(process.env.STATE_DIRECTORY, "dutch.json") : undefined);
function load() {
  const f = file();
  if (!f) return;
  try {
    const s = JSON.parse(readFileSync(f, "utf8")) as Store;
    store = { lessons: s.lessons ?? {}, taught: s.taught ?? [] };
  } catch {}
}
function save() {
  const f = file();
  if (!f) return;
  try {
    mkdirSync(join(f, ".."), { recursive: true });
    writeFileSync(f, JSON.stringify(store));
  } catch (err) {
    console.error(`dutch: can't save: ${(err as Error).message}`);
  }
}

const today = () => zonedTime(new Date(), getConfig().clock.local.timeZone).ymd;
const level = () => (getConfig().dutch?.level ?? "A2").toUpperCase();

// Today's lesson, else the latest one (until today's arrives), else the demo.
export function lesson(): Lesson {
  if (!getConfig().dutch?.openrouter) return DEMO;
  const days = Object.keys(store.lessons).sort();
  const day = store.lessons[today()] ? today() : days.at(-1);
  return (day && store.lessons[day]) || DEMO;
}

function prompt(theme: string, avoid: string[]): string {
  return `You write a daily Dutch vocabulary card for an English-speaking adult in the Netherlands preparing for the Dutch ${level()} exam (inburgering, CEFR ${level()}).

Pick ONE Dutch word or short fixed expression that:
- belongs to the ${level()} vocabulary list: common, concrete, useful in daily life in the Netherlands; not too easy (no "ja", "huis", "fiets"-level basics) and nothing above ${level()};
- fits today's theme: ${theme};
- is NOT one of these, already taught: ${avoid.length ? avoid.join(", ") : "(none yet)"}.

Reply with ONLY a JSON object, no markdown, in exactly this shape:
{
  "word": "the word; nouns with their article, e.g. \\"de afspraak\\"; verbs in the infinitive",
  "pronunciation": "a reading guide for English speakers, syllables separated by hyphens, stressed syllable in capitals, 'kh' for the Dutch g/ch sound, e.g. \\"af-SPRAAK\\"",
  "type": "noun (plural: afspraken) | verb (past: ...) | adjective | adverb | expression | ...",
  "meaning": "a short, plain English explanation, at most 90 characters",
  "examples": [
    {
      "words": [{ "nl": "Ik", "en": "I" }, { "nl": "heb", "en": "have" }, { "nl": "een", "en": "an" }, { "nl": "afspraak", "en": "appointment", "focus": true }],
      "en": "natural English translation of the whole sentence"
    }
  ]
}

Rules:
- Exactly 2 examples, each a simple, natural ${level()} sentence of 4 to 8 words about everyday life in the Netherlands, ending with its punctuation on the last word.
- "words" lists every word of the Dutch sentence in order, each with its literal English meaning (1 to 3 words); mark the word being learnt (in whatever form it takes) with "focus": true.
- Correct, natural Dutch as a native speaker would say it.`;
}

type Raw = Partial<Lesson> & { examples?: { words?: Partial<Gloss>[]; en?: unknown }[] };
const str = (v: unknown, max = 200) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

// The model's reply, checked into a Lesson; throws saying what's off.
export function check(text: string): Lesson {
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  if (!json) throw new Error(`no JSON in reply: ${JSON.stringify(text.slice(0, 120))}`);
  let r: Raw;
  try {
    r = JSON.parse(json) as Raw;
  } catch {
    throw new Error(`broken JSON: ${JSON.stringify(json.slice(0, 120))}`);
  }
  const need = (ok: boolean, what: string) => {
    if (!ok) throw new Error(`bad ${what}`);
  };
  need(str(r.word, 60), "word");
  need(str(r.pronunciation, 80), "pronunciation");
  need(str(r.type, 80), "type");
  need(str(r.meaning, 200), "meaning");
  need(Array.isArray(r.examples) && r.examples.length > 0, "examples");
  const examples: Example[] = r.examples!.slice(0, 2).map((ex, i) => {
    need(str(ex.en, 300), `example ${i + 1} translation`);
    need(Array.isArray(ex.words) && ex.words.length >= 2 && ex.words.length <= 14, `example ${i + 1} words`);
    need(ex.words!.every((w) => str(w.nl, 40) && str(w.en, 50)), `example ${i + 1} glosses`);
    const words = ex.words!.map((w) => ({ nl: w.nl!.trim(), en: w.en!.trim(), ...(w.focus === true ? { focus: true } : {}) }));
    // No word marked: mark the one that matches the word being learnt.
    if (!words.some((w) => w.focus)) {
      const stem = r.word!.trim().replace(/^(de|het|een)\s+/i, "").toLowerCase().slice(0, 4);
      const hit = words.find((w) => w.nl.toLowerCase().replace(/[^\p{L}]/gu, "").startsWith(stem));
      need(!!hit, `example ${i + 1} focus`);
      hit!.focus = true;
    }
    return { words, en: (ex.en as string).trim() };
  });
  return { word: r.word!.trim(), pronunciation: r.pronunciation!.trim(), type: r.type!.trim(), meaning: r.meaning!.trim(), examples };
}

async function ask(key: string, model: string, text: string): Promise<string> {
  // Free models often think first; leave room for that and the answer.
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "TV dashboard" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: text }], temperature: 0.8, max_tokens: 6000 }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { choices?: { finish_reason?: string; message?: { content?: string } }[] };
  const choice = data.choices?.[0];
  if (choice?.finish_reason === "length") throw new Error("reply cut off");
  return choice?.message?.content ?? "";
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(lesson());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: DUTCH_TARGET, html });
  }
}

// Failed tries today: after a few, wait for tomorrow rather than spend the
// day's free requests.
let tries = { day: "", count: 0 };
const MAX_TRIES = 4;

async function refresh() {
  const d = getConfig().dutch;
  const day = today();
  if (!d?.openrouter || store.lessons[day]) return push();
  if (tries.day !== day) tries = { day, count: 0 };
  if (tries.count >= MAX_TRIES) return;
  tries.count++;
  const dayNumber = Math.floor(Date.parse(day) / 86_400_000);
  const theme = THEMES[dayNumber % THEMES.length]!;
  const text = prompt(theme, store.taught.slice(-120));
  const problems: string[] = [];
  for (const model of d.models?.length ? d.models : DEFAULT_MODELS) {
    try {
      const l = check(await ask(d.openrouter, model, text));
      if (store.taught.some((w) => w.toLowerCase() === l.word.toLowerCase())) {
        problems.push(`${model}: repeated "${l.word}"`);
        continue;
      }
      store.lessons[day] = { ...l, level: level() };
      // Only the last few days' lessons; every word taught, to avoid repeats.
      store.lessons = Object.fromEntries(Object.entries(store.lessons).sort().slice(-3));
      store.taught.push(l.word);
      save();
      console.log(`dutch: ${day}: "${l.word}" (${theme.split(" (")[0]}) from ${model}`);
      return push();
    } catch (err) {
      problems.push(`${model}: ${(err as Error).message}`);
    }
  }
  throw new Error(`dutch: no lesson (try ${tries.count} of ${MAX_TRIES}): ${problems.join("; ")}`);
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error((err as Error).message))
    .finally(() => (running = undefined));
}

export function startDutch(renderPanel: (l: Lesson) => Promise<string>) {
  render = renderPanel;
  load();
  onConnect(() => (lastHtml ? { event: "html", data: { target: DUTCH_TARGET, html: lastHtml } } : undefined));
  run();
  // Every 15 minutes, TV or not: cheap, and it only asks once a day.
  setInterval(run, 15 * 60_000);
}
