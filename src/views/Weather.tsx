import type { Weather as Place } from "../config.js";
import type { WeatherParts } from "../weather.js";

// Line icons, 24 × 24, drawn with currentColor.
export const ICON = {
  sun: "M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  partly: "M12 2v2M4.9 4.9l1.4 1.4M2 12h2M19.1 4.9l-1.4 1.4M15.9 10.5A4 4 0 0 0 8 12M13 22H7a5 5 0 1 1 4.9-6h1.1a3 3 0 1 1 0 6z",
  cloud: "M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z",
  fog: "M4 14h16M4 18h12M4 10h16M8 6h12",
  rain: "M16 13v8M8 13v8M12 15v8M20 16.6A5 5 0 0 0 18 7h-1.3A8 8 0 1 0 4 15.3",
  thunder: "M19 16.9A5 5 0 0 0 18 7h-1.3a8 8 0 1 0-11.7 9M13 11l-4 6h6l-4 6",
  snow: "M20 17.6A5 5 0 0 0 18 8h-1.3A8 8 0 1 0 4 16.2M8 16h.01M8 20h.01M12 18h.01M12 22h.01M16 16h.01M16 20h.01",
  up: "M12 19V5M5 12l7-7 7 7",
  down: "M12 5v14M19 12l-7 7-7-7",
  feels: "M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z",
  sunrise: "M17 18a5 5 0 0 0-10 0M12 2v7M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M8 6l4-4 4 4",
  sunset: "M17 18a5 5 0 0 0-10 0M12 9V2M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M16 5l-4 4-4-4",
};
const KINDS = ["sun", "moon", "partly", "cloud", "fog", "rain", "thunder", "snow"] as const;

const Icon = ({ d, cls }: { d: string; cls: string }) => (
  <svg class={`wx-icon ${cls}`} viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);

// The weather summary. Each data-part is updated in place when the server
// pushes new values (public/live.js, "parts" event); "@kind" sets the
// panel's data-kind, which picks the condition icon.
export function Weather({ place, parts, children }: { place: Place; parts: WeatherParts; children?: unknown }) {
  return (
    <section class="panel weather" data-widget="weather" data-kind={parts["@kind"]}>
      <header class="weather-head">
        <span class="label">{place.label.toUpperCase()}</span>
        <span class="weather-credit">buienradar.nl · open-meteo.com</span>
      </header>
      {/* Two rows: the temperature beside the condition and stats, then
          "feels like" level with sunrise and sunset. */}
      <div class="weather-main">
        <div class="weather-temp" data-part="temp">{parts.temp}</div>
        <div class="weather-side">
          <span class="weather-condition">
            {KINDS.map((k) => (
              <Icon d={ICON[k]} cls={`wx-cond wx-${k}`} />
            ))}
            <span data-part="condition">{parts.condition}</span>
          </span>
          <div class="weather-stats">
            <span class="weather-stat"><Icon d={ICON.up} cls="wx-small" /><span class="mono" data-part="high">{parts.high}</span></span>
            <span class="weather-stat"><Icon d={ICON.down} cls="wx-small" /><span class="mono" data-part="low">{parts.low}</span></span>
            <span class="weather-stat"><Icon d={ICON.rain} cls="wx-small wx-drop" /><span class="mono" data-part="rain">{parts.rain}</span></span>
          </div>
        </div>
        <div class="weather-feels muted"><Icon d={ICON.feels} cls="wx-small" /><span data-part="feels">{parts.feels}</span></div>
        <div class="weather-sun mono">
          <span class="weather-stat"><Icon d={ICON.sunrise} cls="wx-small wx-sunicon" /><span data-part="sunrise">{parts.sunrise}</span></span>
          <span class="weather-stat"><Icon d={ICON.sunset} cls="wx-small wx-sunicon" /><span data-part="sunset">{parts.sunset}</span></span>
        </div>
      </div>
      <p class="weather-summary" data-part="summary">{parts.summary}</p>
      {/* The next hours (views/Hourly.tsx), re-rendered and pushed on their own. */}
      {children && (
        <div class="weather-hourly" data-widget="hourly">
          {children}
        </div>
      )}
    </section>
  );
}
