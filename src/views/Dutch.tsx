import type { Lesson } from "../dutch.js";

// Learn Dutch (3 × 5): the word big with how to say it, its type and
// meaning; then example sentences glossed word by word (Dutch above, English
// below, the word being learnt in amber) with the whole sentence in English.
export function Dutch({ children }: { children: unknown }) {
  return (
    <section class="panel dutch" data-widget="dutch">
      {children}
    </section>
  );
}

export function DutchBody({ lesson }: { lesson: Lesson }) {
  return (
    <>
      <header class="weather-head">
        <span class="label">LEARN DUTCH</span>
        <span class="weather-credit">{lesson.demo ? "demo lesson" : `word of the day · ${lesson.level ?? "A2"}`}</span>
      </header>
      <div class="dutch-word">
        <span class="dutch-term">{lesson.word}</span>
        <span class="dutch-say mono">
          {lesson.pronunciation} · {lesson.type}
        </span>
        <p class="dutch-meaning">{lesson.meaning}</p>
      </div>
      {lesson.examples.map((ex) => (
        <div class="dutch-example">
          <div class="dutch-gloss">
            {ex.words.map((w) => (
              <span class={`dutch-pair${w.focus ? " is-focus" : ""}`}>
                <span class="dutch-nl">{w.nl}</span>
                <span class="dutch-en mono">{w.en}</span>
              </span>
            ))}
          </div>
          <p class="dutch-translation">{ex.en}</p>
        </div>
      ))}
    </>
  );
}
