import type { Heating as Settings } from "../config.js";
import type { HeatingParts } from "../heating.js";

// The heating panel (2 × 2): the room temperature big with a flame icon
// (amber while heating), what it's doing and the target, then mode and
// preset under a hairline. Each data-part is
// updated in place; "@state" sets data-state on the panel.
const FLAME = "M12 22c4 0 7-2.7 7-6.6 0-3.9-3.2-6.4-4.2-10.4-.3 2-1.4 3.4-2.8 4.4.2-2.9-1.4-5.6-3.8-7.4.1 3.3-3.2 6.2-3.2 10.4C5 18.6 8 22 12 22z";

export function Heating({ settings, parts }: { settings: Settings; parts: HeatingParts }) {
  return (
    <section class="panel heating" data-widget="heating" data-state={parts["@state"]}>
      <header class="weather-head">
        <span class="label">HEATING</span>
        <span class="label">{(settings.label ?? "Home").toUpperCase()}</span>
      </header>
      {/* 2 × 2: the room temperature big with the flame beside it, then
          what it's doing and the target, then mode and preset. */}
      <div class="heating-main">
        <div class="heating-temp" data-part="current">{parts.current}</div>
        <svg class="heating-flame" viewBox="0 0 24 24" aria-hidden="true">
          <path d={FLAME} />
        </svg>
      </div>
      <div class="heating-status">
        <span class="heating-action" data-part="action">{parts.action}</span>
        <span class="muted">
          Set to <span class="mono" data-part="target">{parts.target}</span>
        </span>
      </div>
      <div class="heating-foot">
        <span class="weather-stat"><span class="label">MODE</span><span data-part="mode">{parts.mode}</span></span>
        <span class="weather-stat"><span class="label">PRESET</span><span data-part="preset">{parts.preset}</span></span>
      </div>
    </section>
  );
}
