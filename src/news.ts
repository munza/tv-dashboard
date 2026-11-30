// Dutch national and political news from NOS (feeds.nos.nl), translated to English by DeepL (API
// Free: a personal key in news.deepl, kept only in the settings on the
// machine that runs the dashboard).
//
// DeepL's free allowance may be a lifetime total, so translation is frugal:
// headlines only, plus the summary of the few stories that show one; each
// text is translated once and kept on disk ($STATE_DIRECTORY), so restarts
// and deploys never send it again; and DeepL's usage is logged daily.
// Fetched every 10 minutes while a page is open; changes are re-rendered and
// pushed over /events. Without a key, nothing is shown untranslated: the
// panel says what's missing.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getConfig, type News } from "./config.js";
import { broadcast, onConnect, poll } from "./live.js";

export const NEWS_TARGET = "news";
// National news and politics only, merged newest first.
const FEEDS = ["https://feeds.nos.nl/nosnieuwsbinnenland", "https://feeds.nos.nl/nosnieuwspolitiek"];
// Not news items: podcast episodes and the like.
const SKIP = /^(podcast|column|quiz|video)\b/i;

export type Story = { id: string; at: number; title: string; summary: string };
export type NewsState = { stories?: Story[]; problem?: string };

let state: NewsState = {};
let render: ((s: NewsState) => Promise<string>) | undefined;
// Translations by story id; a summary only once a story shows one.
type Translation = { title: string; summary?: string };
const translated = new Map<string, Translation>();
export const WITH_SUMMARY = 2; // stories shown with their summary

function cacheFile(): string | undefined {
  return process.env.STATE_DIRECTORY ? join(process.env.STATE_DIRECTORY, "news.json") : undefined;
}
function loadCache() {
  const f = cacheFile();
  if (!f) return;
  try {
    for (const [k, v] of Object.entries(JSON.parse(readFileSync(f, "utf8")) as Record<string, Translation>)) translated.set(k, v);
  } catch {}
}
function saveCache() {
  const f = cacheFile();
  if (!f) return;
  try {
    mkdirSync(join(f, ".."), { recursive: true });
    writeFileSync(f, JSON.stringify(Object.fromEntries(translated)));
  } catch (err) {
    console.error(`news: can't save translations: ${(err as Error).message}`);
  }
}

let stateFor = ""; // the key state was fetched with

// What the panel shows now. When the key changes in the settings, it starts
// a fetch, which is pushed when it arrives.
export function news(): NewsState {
  const key = getConfig().news?.deepl;
  if (!key) return { problem: "Add a DeepL key to show the news in English." };
  if (stateFor !== key) {
    run();
    return {};
  }
  return state;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") return String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}
const tag = (item: string, name: string) => decode(item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "").trim();

// The first sentence or two of the summary, as plain text.
function lead(html: string): string {
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [text];
  let out = "";
  for (const s of sentences) {
    if (out && out.length + s.length > 220) break;
    out += s;
  }
  return out.trim();
}

export function parse(xml: string): { id: string; at: number; title: string; summary: string }[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => ({
    id: tag(item!, "guid") || tag(item!, "link"),
    at: Date.parse(tag(item!, "pubDate")),
    title: tag(item!, "title"),
    summary: lead(tag(item!, "description")),
  }));
}

async function translate(key: string, texts: string[]): Promise<string[]> {
  // Free keys end in ":fx" and use the free endpoint.
  const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
  const res = await fetch(`https://${host}/v2/translate`, {
    method: "POST",
    headers: { Authorization: `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: texts, source_lang: "NL", target_lang: "EN-GB" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`news: DeepL: HTTP ${res.status}`);
  const data = (await res.json()) as { translations: { text: string }[] };
  return data.translations.map((t) => t.text);
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(news());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: NEWS_TARGET, html });
  }
}

async function refresh() {
  const n: News | undefined = getConfig().news;
  if (!n?.deepl) return push();
  const feeds = await Promise.all(
    FEEDS.map(async (url) => {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`news: NOS: HTTP ${res.status}`);
      return parse(await res.text());
    }),
  );
  const seen = new Set<string>();
  const items = feeds
    .flat()
    .filter((i) => !SKIP.test(i.title) && !seen.has(i.id) && (seen.add(i.id), true))
    .sort((a, b) => b.at - a.at)
    .slice(0, 15);
  // What still needs translating: new headlines, and the summaries of the
  // stories at the top (a story that moves up later gets its summary then).
  const jobs: { id: string; field: "title" | "summary"; text: string }[] = [];
  items.forEach((it, i) => {
    const t = translated.get(it.id);
    if (!t) jobs.push({ id: it.id, field: "title", text: it.title });
    if (i < WITH_SUMMARY && it.summary && t?.summary === undefined) jobs.push({ id: it.id, field: "summary", text: it.summary });
  });
  if (jobs.length) {
    const out = await translate(n.deepl, jobs.map((j) => j.text));
    jobs.forEach((j, k) => {
      const t = translated.get(j.id) ?? { title: "" };
      t[j.field] = out[k]!;
      translated.set(j.id, t);
    });
  }
  // Forget stories that left the feed, then keep the rest on disk.
  const ids = new Set(items.map((i) => i.id));
  for (const id of translated.keys()) if (!ids.has(id)) translated.delete(id);
  if (jobs.length) saveCache();
  stateFor = n.deepl;
  state = {
    stories: items.map((i) => ({ id: i.id, at: i.at, title: translated.get(i.id)!.title, summary: translated.get(i.id)!.summary ?? "" })),
  };
  await push();
}

let running: Promise<void> | undefined;
function run() {
  running ??= refresh()
    .catch(async (err) => {
      console.error((err as Error).message);
      if (!state.stories) state = { problem: "News unavailable, retrying." };
      await push();
    })
    .finally(() => (running = undefined));
}

// DeepL's own count of characters used, logged once a day.
async function logUsage() {
  const key = getConfig().news?.deepl;
  if (!key) return;
  const host = key.endsWith(":fx") ? "api-free.deepl.com" : "api.deepl.com";
  const res = await fetch(`https://${host}/v2/usage`, {
    headers: { Authorization: `DeepL-Auth-Key ${key}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`news: DeepL usage: HTTP ${res.status}`);
  const u = (await res.json()) as { character_count?: number; character_limit?: number };
  console.log(`news: DeepL usage ${u.character_count} of ${u.character_limit} characters`);
}

export function startNews(renderPanel: (s: NewsState) => Promise<string>) {
  render = renderPanel;
  loadCache();
  const usage = () => logUsage().catch((err) => console.error((err as Error).message));
  usage();
  setInterval(usage, 24 * 3_600_000);
  onConnect(() => (lastHtml ? { event: "html", data: { target: NEWS_TARGET, html: lastHtml } } : undefined));
  poll(run, 10 * 60_000);
  // "12 min ago" moves without a fetch.
  setInterval(() => push().catch(() => {}), 60_000);
}
