import type { Config } from "../config.js";
import { offsetLabel, zonedTime } from "../time.js";

// The large clock: local time and date, and under a hairline the other
// zones side by side, each with its offset from here and a day badge when
// its date differs. public/clock.js keeps every part ticking.
export function Clock({ now, config }: { now: Date; config: Config }) {
  const { local, others } = config.clock;
  const here = zonedTime(now, local.timeZone);

  return (
    <section class="panel clock" data-tz={local.timeZone}>
      <header class="clock-head">
        <span class="label">{local.label.toUpperCase()}</span>
        <span class="muted" data-part="date">{here.date}</span>
      </header>
      <div class="clock-time" data-part="time">{here.time}</div>
      <footer class="clock-foot">
        {others.map((zone) => {
          const there = zonedTime(now, zone.timeZone);
          return (
            <div class="clock-zone" data-tz={zone.timeZone}>
              <div class="clock-zone-head">
                <span class="label">{zone.label.toUpperCase()}</span>
                <span class="label" data-part="offset">{offsetLabel(there.offsetMinutes - here.offsetMinutes)}</span>
              </div>
              <div class="clock-zone-time">
                <span class="clock-time2" data-part="time">{there.time}</span>
                <span class="badge" data-part="day" hidden={here.ymd === there.ymd}>{there.day}</span>
              </div>
            </div>
          );
        })}
      </footer>
    </section>
  );
}
