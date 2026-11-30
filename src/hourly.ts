// The next hours' forecast for the weather place: temperature, chance of
// rain and conditions per hour, from Open-Meteo (free, no key; CC BY 4.0).
// Fetched every 30 minutes while a page is open; re-rendered every 10 so
// passed hours drop off, and pushed over /events when it changes.
import { getConfig } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";

export const HOURLY_TARGET = "hourly";

export type Hour = { time: string; temp: number; rain: number; kind: string }; // time "YYYY-MM-DDTHH:00", local

let hours: Hour[] | undefined;
let hoursFor = "";
let render: ((h: Hour[] | undefined) => Promise<string>) | undefined;

// WMO weather code (and day/night) → the panel's icon names.
export function wmoKind(code: number, day: boolean): string {
  if (code === 0) return day ? "sun" : "moon";
  if (code <= 2) return day ? "partly" : "cloud";
  if (code === 3) return "cloud";
  if (code === 45 || code === 48) return "fog";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snow";
  if (code >= 95) return "thunder";
  if (code >= 51) return "rain";
  return "cloud";
}

export function upcomingHours(): Hour[] | undefined {
  const w = getConfig().weather;
  if (w && hoursFor !== JSON.stringify(w)) {
    run();
    return undefined;
  }
  // From the current hour on.
  const now = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", dateStyle: "short", timeStyle: "short" })
    .format(new Date())
    .replace(" ", "T")
    .slice(0, 13);
  return hours?.filter((h) => h.time.slice(0, 13) >= now);
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(upcomingHours());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: HOURLY_TARGET, html });
  }
}

async function refresh() {
  const w = getConfig().weather;
  if (!w) return;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,is_day&forecast_hours=12&timezone=Europe%2FAmsterdam`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`hourly: Open-Meteo: HTTP ${res.status}`);
  const h = ((await res.json()) as {
    hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: number[]; weather_code: number[]; is_day: number[] };
  }).hourly;
  hours = h.time.map((time, i) => ({
    time,
    temp: h.temperature_2m[i] ?? NaN,
    rain: h.precipitation_probability[i] ?? 0,
    kind: wmoKind(h.weather_code[i] ?? 3, h.is_day[i] === 1),
  }));
  hoursFor = JSON.stringify(w);
  await push();
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error((err as Error).message))
    .finally(() => (running = undefined));
}

export function startHourly(renderPanel: (h: Hour[] | undefined) => Promise<string>) {
  render = renderPanel;
  onConnect(() => (lastHtml ? { event: "html", data: { target: HOURLY_TARGET, html: lastHtml } } : undefined));
  poll(run, 30 * 60_000);
  setInterval(() => push().catch(() => {}), 10 * 60_000);
}
