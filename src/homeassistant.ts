// Home Assistant's REST API, shared by the panels that read it (heating,
// doors and windows). Connection: homeassistant.url (default: Home Assistant
// on the same machine) and homeassistant.token, a long-lived access token
// (Profile → Security). The token is personal: it lives only in the settings
// on the machine that runs the dashboard.
import { getConfig } from "./config.js";

export type HaState = { entity_id: string; state: string; attributes: Record<string, unknown> };

export function haConnection(): { url: string; token: string } | undefined {
  const c = getConfig();
  const token = c.homeassistant?.token ?? c.heating?.token;
  if (!token) return undefined;
  const url = (c.homeassistant?.url ?? c.heating?.url ?? "http://127.0.0.1:8123").replace(/\/$/, "");
  return { url, token };
}

export async function haGet<T>(path: string): Promise<T> {
  const ha = haConnection();
  if (!ha) throw new Error("Home Assistant isn't connected");
  const res = await fetch(`${ha.url}/api/${path}`, {
    headers: { Authorization: `Bearer ${ha.token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Home Assistant: HTTP ${res.status}`);
  return (await res.json()) as T;
}

// All of Home Assistant's states, shared by the panels that read many
// entities; fetched at most every 5 seconds.
let cached: { at: number; states: Promise<HaState[]> } | undefined;
export function haStates(): Promise<HaState[]> {
  if (!cached || Date.now() - cached.at > 5_000) {
    const states = haGet<HaState[]>("states");
    cached = { at: Date.now(), states };
    states.catch(() => (cached = undefined));
  }
  return cached.states;
}
