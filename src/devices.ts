// Household appliances from Home Assistant (washing machine, dryer,
// dishwasher, air conditioning, fridge, …), one row each. Each device in the
// settings names its entities: state (its program or mode), and optionally
// remaining (time left or finish time) and temperature. Makes report state in
// different words (Home Connect, SmartThings, LG ThinQ, …), so common words
// are sorted into running, done, idle, off and alert. Polled every 15
// seconds while a page is open; changes are re-rendered and pushed.
import { getConfig, type Device } from "./config.js";
import { haConnection, haStates, type HaState } from "./homeassistant.js";
import { broadcast, onConnect, poll } from "./live.js";

export const DEVICES_TARGET = "devices";

export type Status = "running" | "done" | "idle" | "off" | "alert" | "offline";
export type DeviceRow = { name: string; kind: string; status: Status; label: string; detail: string };

const WORDS: [Status, RegExp][] = [
  ["alert", /error|fault|alarm|door.?open|problem/],
  ["done", /finish|complete|done|^end$/],
  ["running", /run|wash|dry|rins|spin|clean|cool|heat|fan|auto|active|^on$|program/],
  ["off", /^off$|unavailable|unknown/],
  ["idle", /idle|ready|standby|stop|pause|dock|inactive|delayed/],
];

function status(raw: string): Status {
  const s = raw.toLowerCase();
  for (const [st, re] of WORDS) if (re.test(s)) return st;
  return "idle";
}

const pretty = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ").toLowerCase() : "–");

// "35 min left" from minutes or a finish timestamp; "4°" from a temperature.
function detail(rem?: HaState, temp?: HaState): string {
  if (rem && !/unavailable|unknown/.test(rem.state)) {
    const n = Number(rem.state);
    let min: number | undefined;
    if (Number.isFinite(n)) min = String(rem.attributes.unit_of_measurement ?? "min").startsWith("h") ? n * 60 : n;
    else if (!Number.isNaN(Date.parse(rem.state))) min = (Date.parse(rem.state) - Date.now()) / 60_000;
    if (min !== undefined && min > 0) {
      const m = Math.round(min);
      return m < 60 ? `${m} min left` : `${Math.floor(m / 60)} h ${m % 60} min left`;
    }
  }
  if (temp && Number.isFinite(Number(temp.state))) return `${Math.round(Number(temp.state) * 10) / 10}°`;
  return "";
}

let rows: DeviceRow[] | undefined;
let render: ((r: DeviceRow[] | undefined) => Promise<string>) | undefined;

const offlineRows = (devices: Device[]): DeviceRow[] =>
  devices.map((d) => ({ name: d.name, kind: d.kind, status: "offline", label: "Not connected", detail: "" }));

export function deviceRows(): DeviceRow[] | undefined {
  const devices = getConfig().devices ?? [];
  return haConnection() && rows ? rows : offlineRows(devices);
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(deviceRows());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: DEVICES_TARGET, html });
  }
}

async function refresh() {
  const devices = getConfig().devices;
  if (!devices) return;
  if (!haConnection()) {
    rows = undefined;
    return push();
  }
  const byId = new Map((await haStates()).map((s) => [s.entity_id, s]));
  rows = devices.map((d) => {
    const st = d.state ? byId.get(d.state) : undefined;
    if (!st) return { name: d.name, kind: d.kind, status: "offline", label: d.state ? "Not found" : "Not connected", detail: "" };
    // A door sensor as the state: open is the thing to notice.
    if (st.entity_id.startsWith("binary_sensor.") && /door|opening/.test(String(st.attributes.device_class))) {
      const open = st.state === "on";
      const t = d.temperature ? byId.get(d.temperature) : undefined;
      return { name: d.name, kind: d.kind, status: open ? "alert" : "idle", label: open ? "Door open" : "Closed", detail: detail(undefined, t) };
    }
    const s = status(st.state);
    return {
      name: d.name,
      kind: d.kind,
      status: s,
      label: pretty(st.state),
      detail: s === "off" ? "" : detail(d.remaining ? byId.get(d.remaining) : undefined, d.temperature ? byId.get(d.temperature) : undefined),
    };
  });
  await push();
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error(`devices: ${(err as Error).message}`))
    .finally(() => (running = undefined));
}

export function startDevices(renderPanel: (r: DeviceRow[] | undefined) => Promise<string>) {
  render = renderPanel;
  onConnect(() => (lastHtml ? { event: "html", data: { target: DEVICES_TARGET, html: lastHtml } } : undefined));
  poll(run, 15_000);
}
