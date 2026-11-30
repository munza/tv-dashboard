import type { Child } from "hono/jsx";
import { EMPTY_ROW, type StopParts } from "../transit.js";

// One panel listing the next departures at several stops and stations,
// each a section in the order of the settings (buses, then trains).
export function Departures({ children }: { children: Child }) {
  return <section class="panel departures">{children}</section>;
}

// One stop or station: its name, then the next departure each way, one
// line per way: line, destination, (platform), minutes to go, time. Each data-part is updated in place when the server pushes new
// values for its target.
export function DepartureSection({
  target,
  label,
  kind,
  rows,
  parts,
}: {
  target: string;
  label: string;
  kind: "BUS" | "TRAIN";
  rows: number;
  parts?: StopParts;
}) {
  const empty = { ...EMPTY_ROW, dest: kind === "TRAIN" ? "No trains" : "No buses" };
  const get = (key: keyof typeof EMPTY_ROW, i: number) => parts?.[`${key}${i}`] ?? (parts ? "" : empty[key]);
  return (
    <div class="departures-section" data-widget={target}>
      <header class="departures-head">
        <span class="label">{label.toUpperCase()}</span>
        <span class="label">{kind}</span>
      </header>
      {Array.from({ length: rows }, (_, i) => (
        <div class="departure">
          <span class="departure-line mono" data-part={`line${i}`}>{get("line", i)}</span>
          <span class="departure-dest" data-part={`dest${i}`}>{get("dest", i)}</span>
          <span class="departure-track mono muted" data-part={`track${i}`}>{get("track", i)}</span>
          <span class="departure-mins mono muted" data-part={`mins${i}`}>{get("mins", i)}</span>
          <span class="departure-when mono">
            <span class="departure-time" data-part={`time${i}`}>{get("time", i)}</span>
            <span class="departure-delay">
              <span class="departure-late" data-part={`late${i}`}>{get("late", i)}</span>
              <span class="departure-early" data-part={`early${i}`}>{get("early", i)}</span>
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}
