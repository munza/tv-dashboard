// The euro in Bangladeshi taka (or any pair in the settings), from
// ExchangeRate-API's open endpoint (open.er-api.com: free, no key, updated
// daily; credit shown on the panel). The last days' rates are kept on disk
// ($STATE_DIRECTORY) for the change since yesterday. Fetched every 6 hours,
// TV or not, it's that cheap; pushed over /events when it changes.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getConfig } from "./config.js";
import { broadcast, onConnect } from "./live.js";

export const RATE_TARGET = "rate";

export type Rate = { from: string; to: string; rate: number; change?: number; date: string };

let history: Record<string, number> = {}; // "YYYY-MM-DD" → rate
let current: Rate | undefined;
let render: ((r: Rate | undefined) => Promise<string>) | undefined;

const file = () => (process.env.STATE_DIRECTORY ? join(process.env.STATE_DIRECTORY, "rate.json") : undefined);
const pair = () => ({ from: getConfig().rate?.from ?? "EUR", to: getConfig().rate?.to ?? "BDT" });

export function rate(): Rate | undefined {
  const p = pair();
  return current && current.from === p.from && current.to === p.to ? current : undefined;
}

function compute(p: { from: string; to: string }): Rate | undefined {
  const days = Object.keys(history).sort();
  const today = days.at(-1);
  if (!today) return undefined;
  const before = days.at(-2);
  return { ...p, rate: history[today]!, change: before ? history[today]! - history[before]! : undefined, date: today };
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(rate());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: RATE_TARGET, html });
  }
}

async function refresh() {
  if (!getConfig().rate) return;
  const p = pair();
  const res = await fetch(`https://open.er-api.com/v6/latest/${p.from}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`rate: HTTP ${res.status}`);
  const data = (await res.json()) as { result: string; rates: Record<string, number>; time_last_update_unix: number };
  const value = data.rates[p.to];
  if (data.result !== "success" || typeof value !== "number") throw new Error(`rate: no ${p.from}→${p.to}`);
  const key = `${p.from}${p.to}`;
  const day = new Date(data.time_last_update_unix * 1000).toISOString().slice(0, 10);
  const all = JSON.parse(JSON.stringify(loadAll()));
  all[key] = { ...(all[key] ?? {}), [day]: value };
  // A week is plenty.
  all[key] = Object.fromEntries(Object.entries(all[key] as Record<string, number>).sort().slice(-7));
  history = all[key];
  saveAll(all);
  current = compute(p);
  await push();
}

function loadAll(): Record<string, Record<string, number>> {
  const f = file();
  if (!f) return { [`${pair().from}${pair().to}`]: history };
  try {
    return JSON.parse(readFileSync(f, "utf8"));
  } catch {
    return {};
  }
}
function saveAll(all: Record<string, Record<string, number>>) {
  const f = file();
  if (!f) return;
  try {
    mkdirSync(join(f, ".."), { recursive: true });
    writeFileSync(f, JSON.stringify(all));
  } catch (err) {
    console.error(`rate: can't save: ${(err as Error).message}`);
  }
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch((err) => console.error((err as Error).message))
    .finally(() => (running = undefined));
}

export function startRate(renderPanel: (r: Rate | undefined) => Promise<string>) {
  render = renderPanel;
  const p = pair();
  history = loadAll()[`${p.from}${p.to}`] ?? {};
  current = compute(p);
  onConnect(() => (lastHtml ? { event: "html", data: { target: RATE_TARGET, html: lastHtml } } : undefined));
  run();
  setInterval(run, 6 * 3_600_000);
}
