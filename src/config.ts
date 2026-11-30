// Settings come from a YAML file outside the repo, so personal details stay
// on the machine that runs the dashboard. The path is $TV_DASHBOARD_CONFIG,
// else config.yaml in the project; without one, config.example.yaml is used.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

export type Zone = { label: string; timeZone: string };
export type Weather = { label: string; lat: number; lon: number };
export type Config = { clock: { local: Zone; secondary: Zone }; weather?: Weather };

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

function validate(raw: unknown): Config {
  const r = raw as { clock?: Record<string, unknown>; weather?: unknown };
  return {
    clock: { local: zone(r?.clock?.local, "clock.local"), secondary: zone(r?.clock?.secondary, "clock.secondary") },
    weather: weather(r?.weather),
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
