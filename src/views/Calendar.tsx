import type { Agenda, Event } from "../calendar.js";
import { isDayOff } from "../holidays.js";

// The calendar panel: today's events with their start times, then upcoming
// events with their dates. The body is re-rendered on the server and pushed
// whole when it changes.
export function Calendar({ children }: { children: unknown }) {
  return (
    <section class="panel calendar" data-widget="calendar">
      {children}
    </section>
  );
}

// Today's events come first, up to TODAY_MAX; upcoming ones fill the rest of
// the panel. The server sends up to UPCOMING_MAX and the page shows as many
// as fit (data-fit, public/live.js), so a busy day leaves fewer.
const TODAY_MAX = 6;
const UPCOMING_MAX = 25;

export function CalendarBody({ agenda, now, timeZone }: { agenda?: Agenda; now: number; timeZone: string }) {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone, ...o });
  const day = (ms: number) => fmt({ weekday: "short", day: "numeric", month: "short" }).format(ms).replace(",", "").toUpperCase();
  const start = (e: Event) => (e.allDay ? "All day" : fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(e.start));
  const startOf = (e: Event) => (e.allDay ? e.start + 12 * 3_600_000 : e.start);
  const upcomingDay = (e: Event) => day(startOf(e));
  const ymdOf = (ms: number) => fmt({ year: "numeric", month: "2-digit", day: "2-digit" }).format(ms).split("/").reverse().join("-");
  const weekday = (e: Event) => fmt({ weekday: "short" }).format(startOf(e)).toUpperCase();
  const date = (e: Event) => fmt({ day: "numeric", month: "short" }).format(startOf(e)).toUpperCase();

  const today = agenda?.today ?? [];
  const todayShown = today.slice(0, TODAY_MAX);
  const todayMore = today.length - todayShown.length;
  const upcoming = (agenda?.upcoming ?? []).slice(0, UPCOMING_MAX);

  return (
    <>
      <header class="calendar-head">
        <span class="calendar-heading">TODAY</span>
        <span class="label">{day(now)}</span>
      </header>
      {!agenda ? (
        <p class="calendar-empty muted">Loading…</p>
      ) : today.length === 0 ? (
        <p class="calendar-empty muted">Nothing else today</p>
      ) : (
        <div class="calendar-list">
          {todayShown.map((e) => {
            const now_ = !e.allDay && e.start <= now;
            return (
              <div class={`calendar-event${now_ ? " is-now" : ""}`}>
                <span class="calendar-when mono">{start(e)}</span>
                <span class="calendar-title">{e.title}</span>
                {now_ && <span class="badge">NOW</span>}
              </div>
            );
          })}
          {todayMore > 0 && <p class="calendar-more label">+{todayMore} more today</p>}
        </div>
      )}
      {agenda && (
        <div class="calendar-upcoming">
          <span class="calendar-heading">UPCOMING</span>
          {upcoming.length === 0 ? (
            <p class="calendar-empty muted">Nothing in the coming year</p>
          ) : (
            <div class="calendar-list" data-fit>
              {upcoming.map((e, i) => {
                // The date once per day: later events that day leave it blank.
                const same = i > 0 && upcomingDay(upcoming[i - 1]!) === upcomingDay(e);
                const off = isDayOff(ymdOf(startOf(e)));
                return (
                  <div class={`calendar-event${same ? " is-same" : ""}`}>
                    <span class={`calendar-weekday mono${off ? " is-off" : ""}`}>{weekday(e)}</span>
                    <span class="calendar-date mono">{date(e)}</span>
                    <span class="calendar-title">{e.title}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
}
