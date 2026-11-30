import { binsFailed, type Kind, type Pickup } from "../bins.js";
import { isDayOff } from "../holidays.js";

// The next bin collection laid out like the prayer panel (its name big with
// day and date, how long until it, its icon big), and the three after it
// across a row.
// Re-rendered on the server and pushed whole when it changes.
export function Bins({ children }: { children: unknown }) {
  return (
    <section class="panel prayer bins" data-widget="bins">
      {children}
    </section>
  );
}

// Simple line icons, 24 × 24, drawn with currentColor.
const ICONS: Record<Kind, string> = {
  paper: "M4 8l8-4 8 4v10l-8 4-8-4zM4 8l8 4 8-4M12 12v10",
  bio: "M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l8-8",
  rest: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  plastic: "M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z",
  glass: "M10 3h4v5c2 1 3 3 3 5v7a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-7c0-2 1-4 3-5z",
  textile: "M8 4l4 2 4-2 4 4-3 3v9H7v-9L4 8z",
  other: "M5 7h14l-1 13H6zM9 7V4h6v3",
};

const COUNT = 4; // the next one, bigger, and three after it

export function BinsBody({ pickups, today, timeZone }: { pickups?: Pickup[]; today: string; timeZone: string }) {
  const fmt = (ymd: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(new Date(`${ymd}T12:00:00Z`)).toUpperCase();
  const daysTo = (ymd: string) => Math.round((Date.parse(`${ymd}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const when = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`);
  // "WED  2 DEC" / "WED 16 DEC": the day padded so dates line up in mono.
  const date = (ymd: string) =>
    `${fmt(ymd, { weekday: "short" })} ${fmt(ymd, { day: "numeric" }).padStart(2, "\u00a0")} ${fmt(ymd, { month: "short" })}`;
  const next = (pickups ?? []).filter((p) => p.date >= today).slice(0, COUNT);
  void timeZone;

  if (!pickups || next.length === 0) {
    return (
      <>
        <span class="label">BINS</span>
        <p class="bins-empty muted">
          {pickups ? "No collections planned" : binsFailed() ? "Collection calendar unavailable, retrying" : "Loading…"}
        </p>
      </>
    );
  }
  const [first, ...later] = next;
  const n = daysTo(first!.date);
  const icon = (p: Pickup, cls: string) => (
    <svg class={cls} viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[p.kind]} />
    </svg>
  );
  const short = (ymd: string) => `${fmt(ymd, { weekday: "short" })} ${fmt(ymd, { day: "numeric", month: "short" })}`;
  const soon = n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`;
  // Laid out like the prayer panel: how long until it top right; the next
  // bin's name big with its day and date, its icon big on the right; then
  // the three after it across a row.
  return (
    <>
      <header class="prayer-head">
        <span class="label">BINS</span>
        <span class={`label bins-soon${n <= 1 ? " is-soon" : ""}`}>{soon.toUpperCase()}</span>
      </header>
      <div class={`prayer-next bin-${first!.kind}`}>
        <div class="prayer-next-name">
          <span class="bins-next-label">{first!.name}</span>
          <span class="bins-next-date mono">{short(first!.date)}</span>
        </div>
        {icon(first!, "bin-icon bin-icon-big")}
      </div>
      <div class="bins-rows">
        {later.map((p) => (
          <div class={`bins-cell bin-${p.kind}`}>
            <span class="bins-cell-name">
              {icon(p, "bin-icon")}
              {p.name}
            </span>
            <span class="bins-cell-date mono">{short(p.date)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
