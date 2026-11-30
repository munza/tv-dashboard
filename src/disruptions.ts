// NS disruptions and engineering works (Reisinformatie API, the same key as
// the train panel), in English. The ones that touch the stations of your
// route (trains.route in the settings, e.g. Purmerend to Schiphol) come
// first, with NS's explanation; the rest of the country follows as one line
// each. Fetched every 5 minutes while a page is open; changes are
// re-rendered and pushed over /events.
import { getConfig, type Trains } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";

export const DISRUPTIONS_TARGET = "disruptions";

export type Disruption = {
  title: string; // "Amsterdam Sloterdijk – Hoorn Kersenboogerd"
  text: string; // "Due to engineering works: between Zaandam and Hoorn buses are running."
  advice: string; // "Between Zaandam and Hoorn travel via Alkmaar."
  end?: string; // ISO, when it's over
  kind: "works" | "disruption" | "notice";
  onRoute: boolean;
  impact: number; // NS's 0–5
};

type Raw = {
  type: "MAINTENANCE" | "DISRUPTION" | "CALAMITY";
  title: string;
  isActive?: boolean;
  end?: string;
  impact?: { value?: number };
  timespans?: { start?: string; end?: string; situation?: { label?: string }; advices?: string[] }[];
  publicationSections?: { section?: { stations?: { stationCode?: string }[] } }[];
  description?: string;
};

let items: Disruption[] | undefined;
let itemsFor = "";
let render: ((d: Disruption[] | undefined) => Promise<string>) | undefined;

export function disruptions(): Disruption[] | undefined {
  const t = getConfig().trains;
  if (t && itemsFor !== JSON.stringify(t)) {
    run();
    return undefined;
  }
  return items;
}

// "Utrecht - Leiden." → "Utrecht – Leiden"
const tidy = (s: string) => s.replace(/\s+-\s+/g, " – ").replace(/\.\s*$/, "").trim();

function parse(raw: Raw[], route: Set<string>, now: number): Disruption[] {
  return raw
    .filter((d) => d.isActive !== false)
    .map((d) => {
      // The timespan going on now, else the first.
      const span =
        d.timespans?.find((s) => (!s.start || Date.parse(s.start) <= now) && (!s.end || Date.parse(s.end) > now)) ??
        d.timespans?.[0];
      const stations = (d.publicationSections ?? []).flatMap((p) => p.section?.stations ?? []).map((s) => s.stationCode);
      return {
        title: tidy(d.title),
        text: span?.situation?.label?.trim() ?? (d.type === "CALAMITY" ? "" : ""),
        advice: span?.advices?.[span.advices.length - 1]?.trim() ?? "",
        end: d.end,
        kind: d.type === "MAINTENANCE" ? "works" : d.type === "DISRUPTION" ? "disruption" : "notice",
        onRoute: stations.some((c) => c && route.has(c)),
        impact: d.impact?.value ?? 0,
      } satisfies Disruption;
    })
    .sort((a, b) => Number(b.onRoute) - Number(a.onRoute) || b.impact - a.impact);
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(disruptions());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: DISRUPTIONS_TARGET, html });
  }
}

async function refresh() {
  const t: Trains | undefined = getConfig().trains;
  if (!t) return;
  const res = await fetch("https://gateway.apiportal.ns.nl/reisinformatie-api/api/v3/disruptions?isActive=true", {
    headers: { "Ocp-Apim-Subscription-Key": t.key, "Accept-Language": "en" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`disruptions: NS: HTTP ${res.status}`);
  items = parse((await res.json()) as Raw[], new Set([t.station, ...(t.route ?? [])]), Date.now());
  itemsFor = JSON.stringify(t);
  await push();
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error((err as Error).message))
    .finally(() => (running = undefined));
}

export function startDisruptions(renderPanel: (d: Disruption[] | undefined) => Promise<string>) {
  render = renderPanel;
  onConnect(() => (lastHtml ? { event: "html", data: { target: DISRUPTIONS_TARGET, html: lastHtml } } : undefined));
  poll(run, 5 * 60_000);
}
