// Prayer times as a mosque publishes them on Mawaqit (mawaqit.net), the
// platform behind many mosques' prayer screens. Mawaqit's API needs an
// account, so this reads the mosque's public page, which carries its whole
// year's calendar. Fetched once a day whatever the TV is doing (Home
// Assistant reads /prayer.json for its sensors and Adhan automations), and
// the year is kept on disk in $STATE_DIRECTORY, so a restart or a Mawaqit
// outage loses nothing.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getConfig, type Prayer } from "./config.js";
import { broadcast, onConnect } from "./live.js";
import { zonedTime } from "./time.js";

export const PRAYER_TARGET = "prayer";
export const PRAYERS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as const;
export type PrayerName = (typeof PRAYERS)[number];

// What the page publishes: calendar[month 0–11]["day"] = six "HH:MM" times.
type Year = { slug: string; year: number; name: string; jumua: string | null; calendar: Record<string, string[]>[] };

export type Day = {
  date: string; // "YYYY-MM-DD"
  times: Record<PrayerName, string>; // "HH:MM", local
  at: Record<PrayerName, string>; // ISO with offset, for Home Assistant
};
export type Today = {
  mosque: string;
  jumua: string | null;
  today: Day;
  tomorrow: Day;
  next: { name: PrayerName; at: string; time: string; tomorrow: boolean };
};

const TZ = "Europe/Amsterdam";
let year: Year | undefined;
let render: ((t: Today | undefined) => Promise<string>) | undefined;

function stateFile(): string | undefined {
  const dir = process.env.STATE_DIRECTORY;
  return dir ? join(dir, "prayer.json") : undefined;
}

function load() {
  const file = stateFile();
  if (!file) return;
  try {
    year = JSON.parse(readFileSync(file, "utf8")) as Year;
  } catch {}
}

function save() {
  const file = stateFile();
  if (!file || !year) return;
  try {
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, JSON.stringify(year));
  } catch (err) {
    console.error(`prayer: can't save: ${(err as Error).message}`);
  }
}

// "2026-11-30" + "06:35" in Dutch time → "2026-11-30T06:35:00+01:00"
function iso(date: string, hhmm: string): string {
  const offset = zonedTime(new Date(`${date}T12:00:00Z`), TZ).offsetMinutes;
  const sign = offset >= 0 ? "+" : "-";
  const a = Math.abs(offset);
  return `${date}T${hhmm}:00${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

function day(date: string): Day | undefined {
  if (!year) return undefined;
  const [, m, d] = date.split("-").map(Number) as [number, number, number];
  const row = year.calendar[m - 1]?.[String(d)];
  if (!row || row.length < 6) return undefined;
  const times = Object.fromEntries(PRAYERS.map((p, i) => [p, row[i]!])) as Record<PrayerName, string>;
  const at = Object.fromEntries(PRAYERS.map((p) => [p, iso(date, times[p])])) as Record<PrayerName, string>;
  return { date, times, at };
}

export function prayerToday(now = new Date()): Today | undefined {
  const cfg = getConfig().prayer;
  if (!cfg || !year || year.slug !== cfg.mawaqit) return undefined;
  const todayYmd = zonedTime(now, TZ).ymd;
  const tomorrowYmd = zonedTime(new Date(now.getTime() + 86_400_000), TZ).ymd;
  const today = day(todayYmd);
  const tomorrow = day(tomorrowYmd);
  if (!today || !tomorrow) return undefined;
  // The next of the five prayers (sunrise isn't one).
  const five = PRAYERS.filter((p) => p !== "sunrise");
  const upcoming = five.find((p) => Date.parse(today.at[p]) > now.getTime());
  const next = upcoming
    ? { name: upcoming, at: today.at[upcoming], time: today.times[upcoming], tomorrow: false }
    : { name: "fajr" as const, at: tomorrow.at.fajr, time: tomorrow.times.fajr, tomorrow: true };
  return { mosque: year.name, jumua: year.jumua, today, tomorrow, next };
}

async function refresh() {
  const cfg: Prayer | undefined = getConfig().prayer;
  if (!cfg) return;
  const res = await fetch(`https://mawaqit.net/en/m/${encodeURIComponent(cfg.mawaqit)}`, {
    headers: { "User-Agent": "Mozilla/5.0 (tv-dashboard)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`prayer: Mawaqit: HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(/(?:let|var|const)\s+confData\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (!m) throw new Error("prayer: Mawaqit page changed: no calendar found");
  const conf = JSON.parse(m[1]!) as { name?: string; jumua?: string | null; calendar?: Record<string, string[]>[] };
  if (!Array.isArray(conf.calendar) || conf.calendar.length !== 12) throw new Error("prayer: Mawaqit page changed: odd calendar");
  year = {
    slug: cfg.mawaqit,
    year: Number(zonedTime(new Date(), TZ).ymd.slice(0, 4)),
    name: (conf.name ?? cfg.mawaqit).replace(/\s*-\s*[^-]*$/, "").trim() || cfg.mawaqit,
    jumua: conf.jumua ?? null,
    calendar: conf.calendar,
  };
  save();
  await push();
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(prayerToday());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: PRAYER_TARGET, html });
  }
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error((err as Error).message))
    .finally(() => (running = undefined));
}

export function startPrayer(renderPanel: (t: Today | undefined) => Promise<string>) {
  render = renderPanel;
  load();
  onConnect(() => (lastHtml ? { event: "html", data: { target: PRAYER_TARGET, html: lastHtml } } : undefined));
  run();
  // Daily, TV or not; the countdown and "next" move every minute.
  setInterval(run, 24 * 3_600_000);
  setInterval(() => push().catch(() => {}), 60_000);
}
