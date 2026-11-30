// The weather summary. Free sources, each credited on the panel:
//   data.buienradar.nl/2.0/feed/json       stations, sunrise/sunset, 5-day forecast (the Netherlands; every 10 min)
//   gpsgadget.buienradar.nl/data/raintext  rain for one spot, 5-minute steps for 2 hours
//   api.open-meteo.com                     hourly forecast, for what's coming after that (CC BY 4.0)
// Fetched every 5 minutes (Open-Meteo every 15); when what the panel shows
// changes, the new text is pushed to the page over /events, which updates it
// in place.
import { getConfig, type Weather } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";
import { parseRaintext, summary, type Hour, type RainStep } from "./summary.js";
import { zonedTime } from "./time.js";

export type WeatherParts = {
  temp: string; // "6°"
  feels: string; // "Feels like 2°"
  condition: string; // "Cloudy"
  "@kind": string; // which icon: sun, moon, partly, cloud, fog, rain, thunder, snow (sets data-kind)
  high: string; // "8°"
  low: string; // "2°"
  rain: string; // "30%", today's chance
  summary: string; // "Rain expected in 5 minutes."
  sunrise: string; // "08:23"
  sunset: string; // "16:28"
};

const EMPTY: WeatherParts = {
  temp: "–°",
  feels: "",
  condition: "",
  "@kind": "",
  high: "–",
  low: "–",
  rain: "–",
  summary: "",
  sunrise: "––:––",
  sunset: "––:––",
};

let parts: WeatherParts = EMPTY;
let partsFor = ""; // the settings parts was fetched for

// What the panel shows now. After the place changes in the settings, it starts
// a fetch for the new place, which is pushed when it arrives.
export function weatherParts(): WeatherParts {
  const place = getConfig().weather;
  if (place && partsFor !== JSON.stringify(place)) run();
  return partsFor === JSON.stringify(place) ? parts : EMPTY;
}

// Buienradar's icon codes (the file name of iconurl), as Home Assistant's
// Buienradar integration reads them; a doubled letter is the night version.
const CONDITIONS: Record<string, string> = {
  a: "Sunny",
  b: "Partly cloudy",
  j: "Partly cloudy",
  o: "Partly cloudy",
  r: "Partly cloudy",
  c: "Cloudy",
  p: "Cloudy",
  d: "Fog",
  n: "Fog",
  f: "Rain",
  h: "Rain",
  k: "Rain",
  m: "Rain",
  l: "Heavy rain",
  q: "Heavy rain",
  g: "Thunder",
  s: "Thunderstorm",
  i: "Snow",
  t: "Snow",
  u: "Snow",
  v: "Snow",
  w: "Sleet",
};

// The panel's icon for a condition.
function iconKind(condition: string): string {
  const c = condition.toLowerCase();
  if (c === "sunny") return "sun";
  if (c === "clear") return "moon";
  if (c.includes("partly")) return "partly";
  if (c.includes("thunder")) return "thunder";
  if (c.includes("snow") || c.includes("sleet")) return "snow";
  if (c.includes("rain") || c.includes("drizzle")) return "rain";
  if (c.includes("fog")) return "fog";
  return c ? "cloud" : "";
}

function condition(iconurl: string | undefined): string {
  const code = iconurl?.match(/\/([a-z]+)\.png$/i)?.[1]?.toLowerCase() ?? "";
  if (code === "aa") return "Clear";
  return CONDITIONS[code[0] ?? ""] ?? "";
}

type Station = { lat: number; lon: number; temperature?: number | null; feeltemperature?: number | null; iconurl?: string };
type Day = { mintemperature: string; maxtemperature: string; rainChance: number };
type Feed = {
  actual: { sunrise: string; sunset: string; stationmeasurements: Station[] };
  forecast: { fivedayforecast: Day[] };
};

function nearest(stations: Station[], { lat, lon }: Weather): Station | undefined {
  const d = (s: Station) => (s.lat - lat) ** 2 + ((s.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
  return stations
    .filter((s) => typeof s.temperature === "number" && s.iconurl)
    .sort((a, b) => d(a) - d(b))[0];
}

const hhmm = (iso: string) => iso.slice(11, 16); // the feed's times are already Dutch local time

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

// Open-Meteo's hours change slowly; fetched at most every 15 minutes.
let hourly: { key: string; at: number; hours: Hour[] } | undefined;
async function hours(place: Weather): Promise<Hour[]> {
  const key = JSON.stringify(place);
  if (hourly?.key === key && Date.now() - hourly.at < 15 * 60_000) return hourly.hours;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
    `&hourly=weather_code&forecast_hours=24&timezone=Europe%2FAmsterdam`;
  const data = (await (await get(url)).json()) as { hourly: { time: string[]; weather_code: number[] } };
  const list = data.hourly.time.map((time, i) => ({ time, code: data.hourly.weather_code[i] ?? 0 }));
  hourly = { key, at: Date.now(), hours: list };
  return list;
}

async function refresh() {
  const place = getConfig().weather;
  if (!place) return;
  const [feed, rain, ahead] = await Promise.allSettled([
    get("https://data.buienradar.nl/2.0/feed/json").then((r) => r.json() as Promise<Feed>),
    get(`https://gpsgadget.buienradar.nl/data/raintext?lat=${place.lat}&lon=${place.lon}`).then((r) => r.text()),
    hours(place),
  ]);
  for (const r of [feed, rain, ahead]) {
    if (r.status === "rejected") console.error(`weather: ${(r.reason as Error).message}`);
  }

  const key = JSON.stringify(place);
  const next = { ...(partsFor === key ? parts : EMPTY) }; // a failed fetch keeps what was there
  if (feed.status === "fulfilled") {
    const station = nearest(feed.value.actual.stationmeasurements, place);
    const today = feed.value.forecast.fivedayforecast[0];
    if (station) {
      next.temp = `${Math.round(station.temperature!)}°`;
      next.condition = condition(station.iconurl);
      next["@kind"] = iconKind(next.condition);
      next.feels =
        typeof station.feeltemperature === "number" ? `Feels like ${Math.round(station.feeltemperature)}°` : "";
    }
    if (today) {
      next.high = `${today.maxtemperature}°`;
      next.low = `${today.mintemperature}°`;
      next.rain = `${today.rainChance}%`;
    }
    next.sunrise = hhmm(feed.value.actual.sunrise);
    next.sunset = hhmm(feed.value.actual.sunset);
  }
  if (rain.status === "fulfilled" || ahead.status === "fulfilled") {
    const steps: RainStep[] = rain.status === "fulfilled" ? parseRaintext(rain.value) : [];
    const list: Hour[] = ahead.status === "fulfilled" ? ahead.value : [];
    const now = zonedTime(new Date(), "Europe/Amsterdam");
    const [h, m] = now.time.split(":").map(Number) as [number, number];
    next.summary = summary(steps, list, { h, m }, now.ymd);
  }

  partsFor = key;
  if (JSON.stringify(next) !== JSON.stringify(parts)) {
    parts = next;
    broadcast("parts", { target: "weather", parts });
  }
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error(`weather: ${(err as Error).message}`))
    .finally(() => (running = undefined));
}

export function startWeather() {
  onConnect(() => (parts === EMPTY ? undefined : { event: "parts", data: { target: "weather", parts } }));
  poll(run, 5 * 60_000);
}
