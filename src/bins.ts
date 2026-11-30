// Bin collection days from the municipality's collection calendar, the
// "Opzet" platform many Dutch councils run (Purmerend: afvalkalender.
// purmerend.nl; HVC, GAD, Cyclus and others on their own domains). Free, no
// key: an address (postcode and house number) gives a building id, and that
// the year's collection calendar. Fetched every 6 hours while a page is open;
// changes are re-rendered and pushed over /events.
import { getConfig, type Bins } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";

export const BINS_TARGET = "bins";

// What the panel knows about a bin, from the platform's icon names.
export type Kind = "paper" | "bio" | "rest" | "plastic" | "glass" | "textile" | "other";
export type Pickup = { kind: Kind; name: string; date: string }; // date "YYYY-MM-DD"

const KINDS: [RegExp, Kind, string][] = [
  [/papier|karton/i, "paper", "Paper"],
  [/gft|bio/i, "bio", "Bio"],
  [/rest/i, "rest", "Rest"],
  [/plastic|pmd|blik|pak/i, "plastic", "Plastic"],
  [/glas/i, "glass", "Glass"],
  [/textiel/i, "textile", "Textile"],
];

function kindOf(icon: string, title: string): { kind: Kind; name: string } {
  for (const [re, kind, name] of KINDS) if (re.test(icon) || re.test(title)) return { kind, name };
  return { kind: "other", name: title };
}

let pickups: Pickup[] | undefined;
let pickupsFor = "";
let render: ((p: Pickup[] | undefined) => Promise<string>) | undefined;

export function binPickups(): Pickup[] | undefined {
  const b = getConfig().bins;
  if (b && pickupsFor !== JSON.stringify(b)) {
    run();
    return undefined;
  }
  return pickups;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`bins: HTTP ${res.status}`); // not the url: it has the address
  return (await res.json()) as T;
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(binPickups());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: BINS_TARGET, html });
  }
}

async function refresh() {
  const b: Bins | undefined = getConfig().bins;
  if (!b) return;
  const base = b.url.replace(/\/$/, "");
  const postcode = b.postcode.replace(/\s/g, "").toUpperCase();
  const [address] = await getJson<{ bagId: string }[]>(`${base}/rest/adressen/${postcode}-${b.number}`);
  if (!address) throw new Error("bins: address not found");
  const streams = await getJson<{ id: number; title: string; icon: string }[]>(
    `${base}/rest/adressen/${address.bagId}/afvalstromen`,
  );
  // The year's calendar, and next year's too around new year.
  const year = new Date().getFullYear();
  const calendars = await Promise.all(
    [year, year + 1].map((y) =>
      getJson<{ afvalstroom_id: number; ophaaldatum: string }[]>(`${base}/rest/adressen/${address.bagId}/kalender/${y}`).catch(
        () => [],
      ),
    ),
  );
  const seen = new Set<string>();
  const dates = calendars.flat().filter((d) => {
    const key = `${d.afvalstroom_id}:${d.ophaaldatum}`;
    return !seen.has(key) && (seen.add(key), true);
  });
  const byId = new Map(streams.map((s) => [s.id, s]));
  pickups = dates
    .map((d) => {
      const s = byId.get(d.afvalstroom_id);
      return { ...kindOf(s?.icon ?? "", s?.title ?? ""), date: d.ophaaldatum };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  pickupsFor = JSON.stringify(b);
  await push();
}

// The calendar server has bad moments: after a failure, try again in 10
// minutes (not 6 hours), and let the panel say so if there's nothing yet.
let failed = false;
export const binsFailed = () => failed;
let retry: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .then(() => {
      failed = false;
    })
    .catch(async (err) => {
      console.error((err as Error).message);
      failed = true;
      clearTimeout(retry);
      retry = setTimeout(run, 10 * 60_000);
      await push();
    })
    .finally(() => (running = undefined));
}

export function startBins(renderPanel: (p: Pickup[] | undefined) => Promise<string>) {
  render = renderPanel;
  onConnect(() => (lastHtml ? { event: "html", data: { target: BINS_TARGET, html: lastHtml } } : undefined));
  poll(run, 6 * 3_600_000);
  // "Tomorrow" becomes "today" at midnight without a new fetch.
  setInterval(() => push().catch(() => {}), 10 * 60_000);
}
