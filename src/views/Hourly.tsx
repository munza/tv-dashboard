import type { Hour } from "../hourly.js";
import { ICON } from "./Weather.js";

// The next hours, across the foot of the weather panel: hour, icon,
// temperature, chance of rain (blue when it's likely). Re-rendered on the
// server and pushed whole.
const COUNT = 7;

export function HourlyBody({ hours }: { hours?: Hour[] }) {
  const shown = (hours ?? []).slice(0, COUNT);
  if (shown.length === 0) return <p class="hourly-empty muted">Loading the next hours…</p>;
  return (
    <div class="hourly-row">
      {shown.map((h, i) => (
        <div class={`hourly-cell${h.rain >= 40 ? " is-wet" : ""}`}>
          <span class="hourly-time mono">{i === 0 ? "NOW" : h.time.slice(11, 13)}</span>
          <svg class={`wx-icon hourly-icon wx-${h.kind}`} viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICON[h.kind as keyof typeof ICON] ?? ICON.cloud} />
          </svg>
          <span class="hourly-temp">{Number.isFinite(h.temp) ? `${Math.round(h.temp)}°` : "–"}</span>
          <span class="hourly-rain mono">{h.rain > 0 ? `${h.rain}%` : "–"}</span>
        </div>
      ))}
    </div>
  );
}
