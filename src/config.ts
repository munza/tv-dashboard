// Settings come from a YAML file outside the repo, so personal details stay
// on the machine that runs the dashboard. The path is $TV_DASHBOARD_CONFIG,
// else config.yaml in the project; without one, config.example.yaml is used.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

export type Zone = { label: string; timeZone: string };
export type Weather = { label: string; lat: number; lon: number };
export type Transit = { label: string; stops: string[] };
// route: station codes whose disruptions come first (e.g. Purmerend to
// Schiphol), routeLabel how the board names it ("Purmerend – Schiphol").
export type Trains = { label: string; station: string; key: string; route?: string[]; routeLabel?: string };
export type Calendar = { url: string };
export type Bins = { url: string; postcode: string; number: number };
// mawaqit: the mosque's page name on mawaqit.net (mawaqit.net/en/m/<this>).
export type Prayer = { mawaqit: string };
// A Home Assistant thermostat: entity (climate.*) and a long-lived token; url
// defaults to Home Assistant on the same machine. Leave both out to show the
// panel as not connected yet.
export type Heating = { label?: string; url?: string; entity?: string; token?: string };
// The Home Assistant connection the heating and doors/windows panels share.
export type HomeAssistant = { url?: string; token?: string };
// Doors and windows open; exclude: binary_sensor ids to leave out.
export type Contacts = { exclude?: string[] };
// Dutch news (NOS) in English; deepl: a DeepL API key (free tier is plenty).
export type News = { deepl?: string };
// An appliance from Home Assistant: kind picks the icon (washer, dryer,
// dishwasher, ac, fan, fridge, freezer, oven, vacuum); state, remaining and
// temperature are entity ids (all optional until it's in Home Assistant).
// The learn-Dutch panel: a word a day written by AI through OpenRouter.
// openrouter: an API key (without one, a demo lesson shows); level: CEFR
// (default A2); models: OpenRouter model ids to try in order.
export type DutchLessons = { openrouter?: string; level?: string; models?: string[] };
// Family photos: a folder of JPEG/PNG/WebP files on this machine, one shown
// at random, changing every minutes (default 10).
export type Photos = { dir: string; minutes?: number };
// An exchange rate: 1 from in to (default EUR in BDT).
export type Rate = { from?: string; to?: string };
export type Device = { name: string; kind: string; state?: string; remaining?: string; temperature?: string };
export type Config = {
  // others: the smaller zones under the big time (clock.secondary in the
  // file: one zone or a list).
  clock: { local: Zone; others: Zone[] };
  weather?: Weather;
  transit?: Transit[];
  trains?: Trains;
  calendar?: Calendar;
  bins?: Bins;
  prayer?: Prayer;
  heating?: Heating;
  homeassistant?: HomeAssistant;
  contacts?: Contacts;
  news?: News;
  devices?: Device[];
  rate?: Rate;
  photos?: Photos;
  dutch?: DutchLessons;
};

let root = ".";
let cached: { path: string; mtime: number; config: Config } | undefined;

export function setRoot(dir: string) {
  root = dir;
}

export function configPath(): string {
  const candidates = [process.env.TV_DASHBOARD_CONFIG, join(root, "config.yaml")].filter(Boolean) as string[];
  for (const path of candidates) {
    try {
      statSync(path);
      return path;
    } catch {}
  }
  return join(root, "config.example.yaml");
}

function zone(value: unknown, where: string): Zone {
  const z = value as Partial<Zone> | undefined;
  if (!z || typeof z.label !== "string" || typeof z.timeZone !== "string") {
    throw new Error(`${where} needs a label and a timeZone`);
  }
  new Intl.DateTimeFormat("en", { timeZone: z.timeZone }); // throws on an unknown zone
  return { label: z.label, timeZone: z.timeZone };
}

function weather(value: unknown): Weather | undefined {
  if (value === undefined) return undefined;
  const w = value as Partial<Weather>;
  if (typeof w.label !== "string" || typeof w.lat !== "number" || typeof w.lon !== "number") {
    throw new Error("weather needs a label, lat and lon");
  }
  return { label: w.label, lat: w.lat, lon: w.lon };
}

function transit(value: unknown): Transit[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error("transit needs a list of stops");
  return value.map((t, i) => {
    const s = t as Partial<Transit>;
    if (typeof s.label !== "string" || !Array.isArray(s.stops) || s.stops.length === 0) {
      throw new Error(`transit[${i}] needs a label and a list of stop codes`);
    }
    return { label: s.label, stops: s.stops.map(String) };
  });
}

function trains(value: unknown): Trains | undefined {
  if (value === undefined) return undefined;
  const t = value as Partial<Trains>;
  if (typeof t.station !== "string" || typeof t.key !== "string") throw new Error("trains needs a station and a key");
  const route = Array.isArray(t.route) ? t.route.map(String) : undefined;
  return {
    label: typeof t.label === "string" ? t.label : t.station,
    station: t.station,
    key: t.key,
    route,
    routeLabel: typeof t.routeLabel === "string" ? t.routeLabel : undefined,
  };
}

function calendar(value: unknown): Calendar | undefined {
  if (value === undefined) return undefined;
  const c = value as Partial<Calendar>;
  if (typeof c.url !== "string" || !/^(https?|webcal):\/\//i.test(c.url)) throw new Error("calendar needs a url");
  return { url: c.url };
}

function bins(value: unknown): Bins | undefined {
  if (value === undefined) return undefined;
  const b = value as Partial<Bins> & { number?: unknown };
  if (typeof b.url !== "string" || typeof b.postcode !== "string" || !Number(b.number)) {
    throw new Error("bins needs a url, postcode and number");
  }
  return { url: b.url, postcode: b.postcode, number: Number(b.number) };
}

function prayer(value: unknown): Prayer | undefined {
  if (value === undefined) return undefined;
  const p = value as Partial<Prayer>;
  if (typeof p.mawaqit !== "string" || !/^[a-z0-9-]+$/i.test(p.mawaqit)) throw new Error("prayer needs mawaqit, the mosque's page name");
  return { mawaqit: p.mawaqit };
}

function heating(value: unknown): Heating | undefined {
  if (value === undefined) return undefined;
  const h = (value ?? {}) as Record<string, unknown>;
  const str = (k: string) => (typeof h[k] === "string" ? (h[k] as string) : undefined);
  const entity = str("entity");
  if (entity && !/^climate\.[a-z0-9_]+$/.test(entity)) throw new Error("heating.entity needs to be a climate.* entity");
  return { label: str("label"), url: str("url"), entity, token: str("token") };
}

function devices(value: unknown): Device[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error("devices needs a list");
  return value.map((v, i) => {
    const d = (v ?? {}) as Record<string, unknown>;
    if (typeof d.name !== "string") throw new Error(`devices[${i}] needs a name`);
    const str = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : undefined);
    return { name: d.name, kind: str("kind") ?? "other", state: str("state"), remaining: str("remaining"), temperature: str("temperature") };
  });
}

function photos(value: unknown): Photos | undefined {
  if (value === undefined) return undefined;
  const p = (value ?? {}) as { dir?: unknown; minutes?: unknown };
  if (typeof p.dir !== "string") throw new Error("photos needs a dir");
  const minutes = Number(p.minutes);
  return { dir: p.dir, minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : undefined };
}

function strings(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.map(String) : undefined;
}

function validate(raw: unknown): Config {
  const r = raw as {
    clock?: Record<string, unknown>;
    weather?: unknown;
    transit?: unknown;
    trains?: unknown;
    calendar?: unknown;
    bins?: unknown;
    prayer?: unknown;
    heating?: unknown;
    homeassistant?: { url?: unknown; token?: unknown } | null;
    contacts?: { exclude?: unknown } | null;
    news?: { deepl?: unknown } | null;
    devices?: unknown;
    rate?: { from?: unknown; to?: unknown } | null;
    photos?: { dir?: unknown; minutes?: unknown } | null;
    dutch?: { openrouter?: unknown; level?: unknown; models?: unknown } | null;
  };
  return {
    clock: {
      local: zone(r?.clock?.local, "clock.local"),
      others: (Array.isArray(r?.clock?.secondary) ? r.clock.secondary : [r?.clock?.secondary]).map((z, i) =>
        zone(z, `clock.secondary[${i}]`),
      ),
    },
    weather: weather(r?.weather),
    transit: transit(r?.transit),
    trains: trains(r?.trains),
    calendar: calendar(r?.calendar),
    bins: bins(r?.bins),
    prayer: prayer(r?.prayer),
    heating: heating(r?.heating),
    homeassistant:
      r?.homeassistant === undefined
        ? undefined
        : {
            url: typeof r.homeassistant?.url === "string" ? r.homeassistant.url : undefined,
            token: typeof r.homeassistant?.token === "string" ? r.homeassistant.token : undefined,
          },
    contacts: r?.contacts === undefined ? undefined : { exclude: strings(r.contacts?.exclude) },
    news: r?.news === undefined ? undefined : { deepl: typeof r.news?.deepl === "string" ? r.news.deepl : undefined },
    devices: devices(r?.devices),
    rate:
      r?.rate === undefined
        ? undefined
        : {
            from: typeof r.rate?.from === "string" ? r.rate.from.toUpperCase() : undefined,
            to: typeof r.rate?.to === "string" ? r.rate.to.toUpperCase() : undefined,
          },
    photos: photos(r?.photos),
    dutch:
      r?.dutch === undefined
        ? undefined
        : {
            openrouter: typeof r.dutch?.openrouter === "string" ? r.dutch.openrouter : undefined,
            level: typeof r.dutch?.level === "string" ? r.dutch.level : undefined,
            models: strings(r.dutch?.models),
          },
  };
}

// The current settings, re-read when the file changes. A broken edit keeps
// the last good settings and logs why.
export function getConfig(): Config {
  const path = configPath();
  const mtime = statSync(path).mtimeMs;
  if (cached && cached.path === path && cached.mtime === mtime) return cached.config;
  try {
    const config = validate(parse(readFileSync(path, "utf8")));
    if (!cached || cached.path !== path) console.log(`config: ${path}`);
    cached = { path, mtime, config };
  } catch (err) {
    console.error(`config: ignoring ${path}: ${(err as Error).message}`);
    if (!cached) throw err;
  }
  return cached.config;
}
