// How many doors and windows are open, from Home Assistant's contact sensors,
// and how many cameras are online (camera.* not unavailable or off):
// every binary_sensor whose device class is door, garage_door or window
// (contacts.exclude leaves some out). "on" means open. Polled every 15
// seconds while a page is open; changes are pushed over /events.
import { getConfig } from "./config.js";
import { haConnection, haStates } from "./homeassistant.js";
import { broadcast, onConnect, poll } from "./live.js";

export const CONTACTS_TARGET = "contacts";

export type ContactParts = {
  doors: string;
  windows: string;
  cameras: string;
  "@doors": string;
  "@windows": string;
  "@cameras": string;
};
// "@x" set data-x on the box: "open" / "active" colours that count.
const OFFLINE: ContactParts = { doors: "–", windows: "–", cameras: "–", "@doors": "", "@windows": "", "@cameras": "" };

let parts: ContactParts = OFFLINE;

export function contactParts(): ContactParts {
  return haConnection() ? parts : OFFLINE;
}

async function refresh() {
  if (!getConfig().contacts) return;
  let next = OFFLINE;
  if (haConnection()) {
    const exclude = new Set(getConfig().contacts?.exclude ?? []);
    const states = await haStates();
    const open = (classes: string[]) =>
      states.filter(
        (s) =>
          s.entity_id.startsWith("binary_sensor.") &&
          !exclude.has(s.entity_id) &&
          classes.includes(String(s.attributes.device_class)) &&
          s.state === "on",
      ).length;
    const doors = open(["door", "garage_door"]);
    const windows = open(["window"]);
    // Cameras that are online: idle, streaming or recording.
    const cameras = states.filter(
      (s) => s.entity_id.startsWith("camera.") && !exclude.has(s.entity_id) && !/^(unavailable|unknown|off)$/.test(s.state),
    ).length;
    next = {
      doors: String(doors),
      windows: String(windows),
      cameras: String(cameras),
      "@doors": doors ? "open" : "",
      "@windows": windows ? "open" : "",
      "@cameras": cameras ? "active" : "",
    };
  }
  if (JSON.stringify(next) !== JSON.stringify(parts)) {
    parts = next;
    broadcast("parts", { target: CONTACTS_TARGET, parts });
  }
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error(`contacts: ${(err as Error).message}`))
    .finally(() => (running = undefined));
}

export function startContacts() {
  onConnect(() => ({ event: "parts", data: { target: CONTACTS_TARGET, parts: contactParts() } }));
  poll(run, 15_000);
}
