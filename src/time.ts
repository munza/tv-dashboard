// Time in a named time zone, independent of the server's own zone.
// public/clock.js does the same in the browser, to keep it ticking.

export type ZonedTime = {
  time: string; // "20:45"
  date: string; // "MON 30 NOV"
  day: string; // "TUE"
  ymd: string; // "2026-11-30", to compare days across zones
  offsetMinutes: number; // from UTC
};

export function zonedTime(now: Date, timeZone: string): ZonedTime {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hourCycle: "h23",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const month = new Intl.DateTimeFormat("en-GB", { timeZone, month: "2-digit" }).format(now);
  const asUtc = Date.UTC(+parts.year, +month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return {
    time: `${parts.hour}:${parts.minute}`,
    date: `${parts.weekday} ${parts.day} ${parts.month}`.toUpperCase(),
    day: String(parts.weekday).toUpperCase(),
    ymd: `${parts.year}-${month}-${String(parts.day).padStart(2, "0")}`,
    offsetMinutes: Math.round((asUtc - Math.floor(now.getTime() / 1000) * 1000) / 60000),
  };
}

// "+5h", "+4h", "+5h30" for the difference between two zones.
export function offsetLabel(minutes: number): string {
  const sign = minutes < 0 ? "−" : "+";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h}h${m ? String(m).padStart(2, "0") : ""}`;
}
