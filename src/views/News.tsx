import { WITH_SUMMARY, type NewsState } from "../news.js";

// Dutch news in English (NOS, translated by DeepL). The latest stories with
// their summary, then headlines only, as many as fit (data-fit, live.js).
// Re-rendered on the server and pushed whole when it changes.
export function News({ children }: { children: unknown }) {
  return (
    <section class="panel news" data-widget="news">
      {children}
    </section>
  );
}

function ago(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

export function NewsBody({ state, now }: { state: NewsState; now: number }) {
  return (
    <>
      <header class="weather-head">
        <span class="label">NATIONAL NEWS</span>
        <span class="weather-credit">NOS · DeepL</span>
      </header>
      {state.problem || !state.stories ? (
        <p class="news-empty muted">{state.problem ?? "Loading…"}</p>
      ) : (
        <div class="news-list" data-fit>
          {state.stories.map((s, i) => (
            <article class={`news-item${i < WITH_SUMMARY ? " has-summary" : ""}`}>
              <span class="news-time mono">{ago(now - s.at)}</span>
              <h3 class="news-title">{s.title}</h3>
              {i < WITH_SUMMARY && s.summary && <p class="news-summary">{s.summary}</p>}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
