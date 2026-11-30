// A Dutch word to learn: its meaning, and easy example sentences glossed word
// by word (each Dutch word with its English underneath), plus the whole
// sentence in English. For now a built-in demo lesson; later AI writes a new
// one each day (kept in $STATE_DIRECTORY) and it's pushed over /events.

export const DUTCH_TARGET = "dutch";

export type Gloss = { nl: string; en: string; focus?: boolean }; // focus: the word being learnt
export type Example = { words: Gloss[]; en: string };
export type Lesson = {
  word: string;
  pronunciation: string; // a reading guide, not IPA
  type: string; // "adjective"
  meaning: string;
  examples: Example[];
  demo?: boolean;
};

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

export function lesson(): Lesson {
  return DEMO;
}
