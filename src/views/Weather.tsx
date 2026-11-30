import type { Weather as Place } from "../config.js";
import type { WeatherParts } from "../weather.js";

// The weather summary beside the clock. Each data-part is updated in place
// when the server pushes new values (public/live.js, "parts" event).
export function Weather({ place, parts }: { place: Place; parts: WeatherParts }) {
  return (
    <section class="panel weather" data-widget="weather">
      <header class="weather-head">
        <span class="label">{place.label.toUpperCase()}</span>
        <span class="label">buienradar.nl</span>
      </header>
      <div class="weather-main">
        <div class="weather-temp" data-part="temp">{parts.temp}</div>
        <div class="weather-side">
          <span class="weather-condition" data-part="condition">{parts.condition}</span>
          <span class="muted mono">
            <span data-part="hilo">{parts.hilo}</span>  ·  <span data-part="feels">{parts.feels}</span>
          </span>
          <span class="muted mono" data-part="nowcast">{parts.nowcast}</span>
        </div>
      </div>
      <footer class="weather-foot">
        <span class="label">RAIN</span>
        <span class="mono" data-part="rain">{parts.rain}</span>
        <span class="weather-sun mono">
          <span class="label">SUN</span>
          <span>↑ <span data-part="sunrise">{parts.sunrise}</span></span>
          <span>↓ <span data-part="sunset">{parts.sunset}</span></span>
        </span>
      </footer>
    </section>
  );
}
