// Next departures at the stops in the settings, from OVapi (v0.ovapi.nl), the
// free real-time feed for Dutch buses, trams and metros. One request every
// 30 seconds covers every stop; when what a panel shows changes, the new text
// is pushed to the page over /events.
//
// A stop is a list of timing point codes, usually one per direction. To find
// one: http://v0.ovapi.nl/tpc lists every code, and /tpc/<code> gives its
// name and live departures.
import { getConfig, type Transit } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";

// One departure as the panel shows it; track is a train's platform.
export type Row = { line: string; dest: string; mins: string; time: string; late: string; early: string; track: string };
export type StopParts = Record<string, string>; // line0, dest0, mins0, time0, late0, line1, …

type Pass = {
  LinePublicNumber: string;
  DestinationName50: string;
  TargetDepartureTime: string; // Dutch local time, no offset
  ExpectedDepartureTime: string;
  TripStopStatus: string; // PLANNED, DRIVING, ARRIVED, PASSED, CANCEL, UNKNOWN
};
type Tpc = Record<string, { Passes?: Record<string, Pass> }>;

export const EMPTY_ROW: Row = { line: "", dest: "No buses", mins: "", time: "", late: "", early: "", track: "" };

let panels: StopParts[] = [];
let panelsFor = "";

export const transitTarget = (i: number) => `transit-${i}`;

// What panel i shows now. After the stops change in the settings, it starts
// a fetch for the new ones, which is pushed when it arrives.
export function transitParts(i: number): StopParts | undefined {
  if (panelsFor !== JSON.stringify(getConfig().transit ?? [])) {
    run();
    return undefined;
  }
  return panels[i];
}

// Dutch local time now, as "YYYY-MM-DDTHH:MM:SS" to compare with OVapi's.
export function nowLocal(): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Amsterdam",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
}
const local = (t: string) => Date.parse(`${t}Z`);

// "now", "4 min", or the clock time an hour or more ahead.
export function minsText(mins: number, clock: string): string {
  return mins <= 0 ? "now" : mins < 60 ? `${mins} min` : clock;
}

function row(passes: Pass[], now: number): Row {
  const next = passes
    .filter((p) => !["PASSED", "CANCEL"].includes(p.TripStopStatus))
    .filter((p) => local(p.ExpectedDepartureTime) >= now - 30_000)
    .sort((a, b) => local(a.ExpectedDepartureTime) - local(b.ExpectedDepartureTime))[0];
  if (!next) return EMPTY_ROW;
  const expected = local(next.ExpectedDepartureTime);
  const mins = Math.max(0, Math.floor((expected - now) / 60_000));
  const late = Math.round((expected - local(next.TargetDepartureTime)) / 60_000);
  return {
    line: next.LinePublicNumber,
    dest: next.DestinationName50,
    mins: minsText(mins, next.ExpectedDepartureTime.slice(11, 16)),
    time: next.TargetDepartureTime.slice(11, 16),
    late: late > 0 ? `+${late}` : "",
    early: late < 0 ? `${late}` : "",
    track: "",
  };
}

export function toParts(rows: Row[]): StopParts {
  const parts: StopParts = {};
  rows.forEach((r, i) => {
    for (const [k, v] of Object.entries(r)) parts[`${k}${i}`] = v;
  });
  return parts;
}

async function refresh() {
  const stops: Transit[] = getConfig().transit ?? [];
  if (stops.length === 0) return;
  const codes = [...new Set(stops.flatMap((s) => s.stops))];
  const res = await fetch(`http://v0.ovapi.nl/tpc/${codes.join(",")}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`OVapi: HTTP ${res.status}`);
  const data = (await res.json()) as Tpc;
  const now = nowLocal();

  const key = JSON.stringify(stops);
  const next = stops.map((s) => toParts(s.stops.map((code) => row(Object.values(data[code]?.Passes ?? {}), now))));
  next.forEach((parts, i) => {
    if (panelsFor !== key || JSON.stringify(parts) !== JSON.stringify(panels[i])) {
      broadcast("parts", { target: transitTarget(i), parts });
    }
  });
  panels = next;
  panelsFor = key;
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error(`transit: ${(err as Error).message}`))
    .finally(() => (running = undefined));
}

export function startTransit() {
  onConnect(() => panels.map((parts, i) => ({ event: "parts", data: { target: transitTarget(i), parts } })));
  poll(run, 30_000);
}
