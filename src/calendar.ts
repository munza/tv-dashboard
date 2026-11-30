// The shared calendar: what's left of today, then upcoming events (up to a
// year ahead), from a private iCal link (Google Calendar's "Secret
// address in iCal format", iCloud's public link, …). The link is a secret:
// it lives only in the settings on the machine that runs the dashboard and
// is never logged. Fetched every 10 minutes while a page is open; when the
// list changes, the panel is re-rendered and pushed over /events.
import ICAL from "ical.js";
import { getConfig, type Calendar } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";

export const CALENDAR_TARGET = "calendar";

export type Event = {
  start: number; // ms; for all-day events, midnight local
  end: number;
  allDay: boolean;
  title: string;
};

let events: Event[] | undefined;
let eventsFor = "";
let render: ((agenda: Agenda | undefined) => Promise<string>) | undefined;

const AHEAD_DAYS = 366; // a year: upcoming fills the panel, however far off
const DAY = 86_400_000;

function ymdIn(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

// Every occurrence between from and to, recurring events expanded (with
// their moved and cancelled instances).
export function parse(ics: string, from: number, to: number): Event[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  for (const tz of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(tz);

  const byUid = new Map<string, { master?: ICAL.Event; exceptions: ICAL.Event[] }>();
  for (const v of root.getAllSubcomponents("vevent")) {
    const e = new ICAL.Event(v);
    const entry = byUid.get(e.uid) ?? { exceptions: [] };
    if (e.isRecurrenceException()) entry.exceptions.push(e);
    else entry.master = e;
    byUid.set(e.uid, entry);
  }

  const out: Event[] = [];
  const add = (start: ICAL.Time, end: ICAL.Time, title: string, status: string | null) => {
    if (status === "CANCELLED") return;
    const s = start.toJSDate().getTime();
    const e = end ? end.toJSDate().getTime() : s;
    if (e > from && s < to) out.push({ start: s, end: Math.max(e, s), allDay: start.isDate, title: title || "(no title)" });
  };

  for (const { master, exceptions } of byUid.values()) {
    if (!master) {
      for (const ex of exceptions) add(ex.startDate, ex.endDate, ex.summary, ex.component.getFirstPropertyValue("status") as string | null);
      continue;
    }
    for (const ex of exceptions) master.relateException(ex);
    if (!master.isRecurring()) {
      add(master.startDate, master.endDate, master.summary, master.component.getFirstPropertyValue("status") as string | null);
      continue;
    }
    const it = master.iterator();
    for (let next = it.next(), n = 0; next && n < 2000; next = it.next(), n++) {
      if (next.toJSDate().getTime() >= to) break;
      const d = master.getOccurrenceDetails(next);
      add(d.startDate, d.endDate, d.item.summary, d.item.component.getFirstPropertyValue("status") as string | null);
    }
  }
  return out.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
}

// What's left of today, and what comes after (each event once, at the
// first day it's on after today), in order.
export type Agenda = { today: Event[]; upcoming: Event[] };
export function agenda(all: Event[], now: number, timeZone: string): Agenda {
  const today = ymdIn(now, timeZone);
  const dayOf = (e: Event) => ymdIn(e.allDay ? e.start + 12 * 3_600_000 : e.start, timeZone);
  const onToday = (e: Event) => e.end > now && dayOf(e) <= today; // started today or earlier, not over
  return {
    today: all.filter(onToday),
    upcoming: all.filter((e) => !onToday(e) && dayOf(e) > today),
  };
}

export function calendarAgenda(): Agenda | undefined {
  const c = getConfig().calendar;
  if (c && eventsFor !== JSON.stringify(c)) {
    run();
    return undefined;
  }
  return events && agenda(events, Date.now(), getConfig().clock.local.timeZone);
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(calendarAgenda());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: CALENDAR_TARGET, html });
  }
}

async function refresh() {
  const c: Calendar | undefined = getConfig().calendar;
  if (!c) return;
  const url = c.url.replace(/^webcal:/i, "https:");
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  // The status only: the link itself is a secret.
  if (!res.ok) throw new Error(`calendar: HTTP ${res.status}`);
  const now = Date.now();
  events = parse(await res.text(), now - DAY, now + AHEAD_DAYS * DAY);
  eventsFor = JSON.stringify(c);
  await push();
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error((err as Error).message.replace(/https?:\/\/\S+/g, "<calendar link>")))
    .finally(() => (running = undefined));
}

// renderPanel turns the days into the panel's inner HTML (views/Calendar.tsx).
export function startCalendar(renderPanel: (agenda: Agenda | undefined) => Promise<string>) {
  render = renderPanel;
  onConnect(() => (lastHtml ? { event: "html", data: { target: CALENDAR_TARGET, html: lastHtml } } : undefined));
  poll(run, 10 * 60_000);
  // Ended events drop off and "now" moves without a new fetch.
  setInterval(() => push().catch(() => {}), 60_000);
}
