import type { Disruption } from "../disruptions.js";

// The disruptions section at the foot of the departures board. On your
// route: a warning line each with NS's explanation and when it ends. The
// rest of the country: one muted line each, as many as fit.
const ROUTE_MAX = 2;
const OTHER_MAX = 3;

export function DisruptionsBody({ items, routeName, timeZone }: { items?: Disruption[]; routeName: string; timeZone: string }) {
  const until = (iso?: string) =>
    iso
      ? `until ${new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short" })
          .format(Date.parse(iso))
          .replace(",", "")}`
      : "";
  const route = (items ?? []).filter((d) => d.onRoute).slice(0, ROUTE_MAX);
  const others = (items ?? []).filter((d) => !d.onRoute).slice(0, OTHER_MAX);

  return (
    <>
      <header class="departures-head">
        <span class="label">DISRUPTIONS</span>
        <span class="label">NS</span>
      </header>
      {!items ? (
        <p class="disruption-none muted">Loading…</p>
      ) : (
        <>
          {route.length === 0 ? (
            <p class="disruption-none">
              <span class="disruption-ok">●</span> No disruptions {routeName}
            </p>
          ) : (
            route.map((d) => (
              <div class="disruption is-route">
                <svg class="disruption-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3l10 18H2zM12 10v5M12 18v.01" />
                </svg>
                <div class="disruption-body">
                  <span class="disruption-title">{d.title}</span>
                  {d.text && <p class="disruption-text">{d.text}</p>}
                  {d.advice && <p class="disruption-advice">{d.advice}</p>}
                  {d.end && <span class="disruption-until mono">{until(d.end)}</span>}
                </div>
              </div>
            ))
          )}
          {others.length > 0 && (
            <div class="disruption-others">
              {others.map((d) => (
                <div class="disruption-other">
                  <span class="disruption-dot">●</span>
                  <span class="disruption-other-title">{d.title}</span>
                  <span class="disruption-until mono">{until(d.end)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
