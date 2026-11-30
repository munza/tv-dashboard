import { PRAYERS, type PrayerName, type Today } from "../prayer.js";

// Prayer times: the next prayer big, with its time and how long until it,
// then all six of today's times in a row (passed ones dimmed, the next in
// amber). Re-rendered on the server and pushed when it changes.
const NAMES: Record<PrayerName, string> = {
  fajr: "Fajr",
  sunrise: "Sunrise",
  dhuhr: "Dhuhr",
  asr: "Asr",
  maghrib: "Maghrib",
  isha: "Isha",
};

export function Prayer({ children }: { children: unknown }) {
  return (
    <section class="panel prayer" data-widget="prayer">
      {children}
    </section>
  );
}

function until(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 60) return `in ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `in ${h} h ${m} min` : `in ${h} h`;
}

export function PrayerBody({ data, now }: { data?: Today; now: number }) {
  const hijri = new Intl.DateTimeFormat("en-GB-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric" })
    .format(now)
    .replace(/\s*AH$/, "");
  if (!data) {
    return (
      <>
        <header class="prayer-head">
          <span class="label">PRAYER</span>
        </header>
        <p class="prayer-empty muted">Loading…</p>
      </>
    );
  }
  const passed = (p: PrayerName) => !data.next.tomorrow && Date.parse(data.today.at[p]) <= now;
  return (
    <>
      <header class="prayer-head">
        <span class="label">PRAYER</span>
        <span class="label">{hijri}</span>
      </header>
      <div class="prayer-next">
        <div class="prayer-next-name">
          <span class="prayer-next-label">{NAMES[data.next.name]}</span>
          <span class="prayer-next-until mono">
            {until(Date.parse(data.next.at) - now)}
          </span>
        </div>
        <span class="prayer-next-time">{data.next.time}</span>
      </div>
      <div class="prayer-row">
        {PRAYERS.map((p) => (
          <div class={`prayer-cell${passed(p) ? " is-passed" : ""}${p === data.next.name ? " is-next" : ""}`}>
            <span class="prayer-cell-name">{NAMES[p].toUpperCase()}</span>
            <span class="prayer-cell-time mono">{(data.next.tomorrow ? data.tomorrow : data.today).times[p]}</span>
          </div>
        ))}
      </div>
    </>
  );
}
