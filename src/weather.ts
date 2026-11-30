// The weather summary, from Buienradar's free feeds (the Netherlands only;
// free to use with credit to buienradar.nl, which the panel shows):
//   data.buienradar.nl/2.0/feed/json    stations, sunrise/sunset, 5-day forecast (every 10 min)
//   gpsgadget.buienradar.nl/data/raintext  rain for one spot, 5-minute steps for 2 hours
// Fetched every 5 minutes; when what the panel shows changes, the new text is
// pushed to the page over /events, which updates it in place.
import { getConfig, type Weather } from "./config.js";
import { broadcast, onConnect } from "./live.js";

export type WeatherParts = {
  temp: string; // "6°"
  condition: string; // "Cloudy"
  hilo: string; // "H 8°  L 2°"
  feels: string; // "Feels 2°"
  rain: string; // "30%", today's chance
  nowcast: string; // "Dry for 2 h", "Rain from 18:40"
  sunrise: string; // "08:23"
  sunset: string; // "16:28"
};

const EMPTY: WeatherParts = {
  temp: "–°",
  condition: "",
  hilo: "",
  feels: "",
  rain: "–",
  nowcast: "",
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

// Each raintext line is "value|HH:MM"; mm/h = 10^((value - 109) / 32), so
// 77 is about 0.1 mm/h, the least worth mentioning.
function nowcast(text: string): string {
  const steps = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split("|"))
    .filter((p) => p.length === 2)
    .map(([v, time]) => ({ wet: Number(v) >= 77, time: time!.trim() }));
  if (steps.length === 0) return "";
  const firstWet = steps.findIndex((s) => s.wet);
  if (firstWet === -1) return "Dry for 2 h";
  if (firstWet > 0) return `Rain from ${steps[firstWet]!.time}`;
  const firstDry = steps.findIndex((s) => !s.wet);
  return firstDry === -1 ? "Rain for 2 h" : `Rain until ${steps[firstDry]!.time}`;
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

async function refresh() {
  const place = getConfig().weather;
  if (!place) return;
  const [feed, rain] = await Promise.allSettled([
    get("https://data.buienradar.nl/2.0/feed/json").then((r) => r.json() as Promise<Feed>),
    get(`https://gpsgadget.buienradar.nl/data/raintext?lat=${place.lat}&lon=${place.lon}`).then((r) => r.text()),
  ]);
  if (feed.status === "rejected") console.error(`weather: ${(feed.reason as Error).message}`);
  if (rain.status === "rejected") console.error(`weather: ${(rain.reason as Error).message}`);

  const key = JSON.stringify(place);
  const next = { ...(partsFor === key ? parts : EMPTY) }; // a failed fetch keeps what was there
  if (feed.status === "fulfilled") {
    const station = nearest(feed.value.actual.stationmeasurements, place);
    const today = feed.value.forecast.fivedayforecast[0];
    if (station) {
      next.temp = `${Math.round(station.temperature!)}°`;
      next.condition = condition(station.iconurl);
      next.feels = typeof station.feeltemperature === "number" ? `Feels ${Math.round(station.feeltemperature)}°` : "";
    }
    if (today) {
      next.hilo = `H ${today.maxtemperature}°  L ${today.mintemperature}°`;
      next.rain = `${today.rainChance}%`;
    }
    next.sunrise = hhmm(feed.value.actual.sunrise);
    next.sunset = hhmm(feed.value.actual.sunset);
  }
  if (rain.status === "fulfilled") next.nowcast = nowcast(rain.value);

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
  run();
  setInterval(run, 5 * 60_000);
}
