// The heating, from a Home Assistant thermostat (a climate.* entity) through
// Home Assistant (homeassistant.ts: the shared connection and token). Polled
// every 30 seconds while a page is open; changes are pushed over /events.
//
// Until heating.entity and a token are set, the panel shows that it isn't
// connected.
import { getConfig, type Heating } from "./config.js";
import { haConnection, haGet } from "./homeassistant.js";
import { broadcast, onConnect, poll } from "./live.js";

export const HEATING_TARGET = "heating";

export type HeatingParts = {
  current: string; // "20.5°"
  action: string; // "Heating", "Idle", "Off", "Not connected"
  target: string; // "21°"
  mode: string; // "Heat"
  preset: string; // "Comfort"
  "@state": string; // heating | idle | off | offline: sets data-state (icon colour)
};

const OFFLINE: HeatingParts = { current: "–°", action: "Not connected", target: "–", mode: "–", preset: "–", "@state": "offline" };

let parts: HeatingParts = OFFLINE;
let partsFor = "";

export function heatingParts(): HeatingParts {
  return partsFor === JSON.stringify(getConfig().heating ?? null) ? parts : OFFLINE;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : "–");
const deg = (n: unknown) => (typeof n === "number" ? `${Number.isInteger(n) ? n : n.toFixed(1)}°` : "–");

type State = {
  state: string; // hvac mode: heat, off, auto, …
  attributes: { current_temperature?: number; temperature?: number; hvac_action?: string; preset_mode?: string };
};

async function refresh() {
  const h: Heating | undefined = getConfig().heating;
  const key = JSON.stringify(h ?? null);
  let next = OFFLINE;
  if (h?.entity && haConnection()) {
    const s = await haGet<State>(`states/${encodeURIComponent(h.entity)}`);
    const action = s.state === "off" ? "off" : (s.attributes.hvac_action ?? "idle");
    next = {
      current: deg(s.attributes.current_temperature),
      action: cap(action),
      target: s.state === "off" ? "–" : deg(s.attributes.temperature),
      mode: cap(s.state),
      preset: cap(s.attributes.preset_mode ?? ""),
      "@state": action === "heating" ? "heating" : action === "off" ? "off" : "idle",
    };
  }
  if (partsFor !== key || JSON.stringify(next) !== JSON.stringify(parts)) {
    parts = next;
    partsFor = key;
    broadcast("parts", { target: HEATING_TARGET, parts });
  }
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error((err as Error).message))
    .finally(() => (running = undefined));
}

export function startHeating() {
  onConnect(() => ({ event: "parts", data: { target: HEATING_TARGET, parts: heatingParts() } }));
  poll(run, 30_000);
}
