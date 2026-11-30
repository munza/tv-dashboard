// The next train each way at one station, from NS's Reisinformatie API
// (free key from apiportal.ns.nl, product "Ns-App"; the key stays in the
// settings on the machine that runs the dashboard). Polled every minute;
// changes are pushed to the page over /events like the bus panels.
//
// "Each way" is told apart by the next station the train calls at: trains
// one way all call at the same next station.
import { getConfig, type Trains } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";
import { EMPTY_ROW, minsText, toParts, type Row, type StopParts } from "./transit.js";

export const TRAINS_TARGET = "trains";

type Departure = {
  direction: string;
  plannedDateTime: string; // with offset, "2026-11-30T19:05:00+0100"
  actualDateTime?: string;
  plannedTrack?: string;
  actualTrack?: string;
  product?: { shortCategoryName?: string; categoryCode?: string };
  cancelled?: boolean;
  routeStations?: { mediumName?: string }[];
};

let parts: StopParts | undefined;
let partsFor = "";

export function trainParts(): StopParts | undefined {
  const t = getConfig().trains;
  if (t && partsFor !== JSON.stringify(t)) {
    run();
    return undefined;
  }
  return parts;
}

const hhmm = (iso: string) => iso.slice(11, 16); // NS gives Dutch local time with its offset

// The badge: SPR, IC, … as NS shortens them; replacement transport has long
// names ("NS Taxibus ipv trein", "NS Bus ipv trein"), so it's shown as BUS.
function badge(p: Departure["product"]): string {
  const name = p?.shortCategoryName ?? "";
  if (name.length <= 4) return name;
  if (p?.categoryCode === "BTA" || /bus/i.test(name)) return "BUS";
  return p?.categoryCode ?? name.slice(0, 4);
}

function row(d: Departure | undefined, now: number): Row {
  if (!d) return { ...EMPTY_ROW, dest: "No trains" };
  const planned = Date.parse(d.plannedDateTime);
  const actual = Date.parse(d.actualDateTime ?? d.plannedDateTime);
  const late = Math.round((actual - planned) / 60_000);
  const track = d.actualTrack ?? d.plannedTrack ?? "";
  const moved = d.actualTrack && d.plannedTrack && d.actualTrack !== d.plannedTrack;
  return {
    line: badge(d.product),
    dest: d.direction,
    mins: minsText(Math.floor((actual - now) / 60_000), hhmm(d.actualDateTime ?? d.plannedDateTime)),
    time: hhmm(d.plannedDateTime),
    late: late > 0 ? `+${late}` : "",
    early: "",
    track: track ? `pl. ${track}${moved ? " (changed)" : ""}` : "",
  };
}

async function refresh() {
  const t: Trains | undefined = getConfig().trains;
  if (!t) return;
  const url = `https://gateway.apiportal.ns.nl/reisinformatie-api/api/v2/departures?station=${encodeURIComponent(t.station)}&maxJourneys=25`;
  const res = await fetch(url, {
    headers: { "Ocp-Apim-Subscription-Key": t.key },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`NS: HTTP ${res.status}`);
  const data = (await res.json()) as { payload?: { departures?: Departure[] } };
  const now = Date.now();

  // The first train, not cancelled and not gone, for each next station.
  const ways = new Map<string, Departure>();
  for (const d of data.payload?.departures ?? []) {
    if (d.cancelled || Date.parse(d.actualDateTime ?? d.plannedDateTime) < now - 30_000) continue;
    const way = d.routeStations?.[0]?.mediumName ?? d.direction;
    if (!ways.has(way)) ways.set(way, d);
  }
  const first = [...ways.values()].slice(0, 2);
  const next = toParts([row(first[0], now), row(first[1], now)]);

  const key = JSON.stringify(t);
  if (partsFor !== key || JSON.stringify(next) !== JSON.stringify(parts)) {
    broadcast("parts", { target: TRAINS_TARGET, parts: next });
  }
  parts = next;
  partsFor = key;
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error(`trains: ${(err as Error).message}`))
    .finally(() => (running = undefined));
}

export function startTrains() {
  onConnect(() => parts && { event: "parts", data: { target: TRAINS_TARGET, parts } });
  poll(run, 60_000);
}
