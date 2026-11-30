import type { Config } from "../config.js";
import { offsetLabel, zonedTime } from "../time.js";

// The large clock from the design: local time, date, and the secondary
// zone under a hairline, with a day badge only when its date differs.
export function Clock({ now, config }: { now: Date; config: Config }) {
  const { local, secondary } = config.clock;
  const here = zonedTime(now, local.timeZone);
  const there = zonedTime(now, secondary.timeZone);
  const otherDay = here.ymd !== there.ymd;

  return (
    <section class="panel clock" data-tz={local.timeZone} data-tz2={secondary.timeZone}>
      <header class="clock-head">
        <span class="label">{local.label.toUpperCase()}</span>
        <span class="muted" data-part="date">{here.date}</span>
      </header>
      <div class="clock-time" data-part="time">{here.time}</div>
      <footer class="clock-foot">
        <span class="label">{secondary.label.toUpperCase()}</span>
        <span class="clock-time2" data-part="time2">{there.time}</span>
        <span class="badge" data-part="day2" hidden={!otherDay}>{there.day}</span>
        <span class="label clock-offset" data-part="offset">
          {offsetLabel(there.offsetMinutes - here.offsetMinutes)}
        </span>
      </footer>
    </section>
  );
}
