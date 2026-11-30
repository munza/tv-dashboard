// Pushes changes to the open dashboard over Server-Sent Events, so the TV
// never polls. The page holds one connection to /events (public/live.js).
//
// "version" identifies what the page shows: a hash of the code and assets
// this server runs plus the current settings. It's sent on connect and
// whenever the settings change; the page reloads when it differs from the one
// it was rendered with. A deploy restarts the server, the connection drops,
// the browser reconnects on its own and gets the new version. A restart with
// nothing changed gives the same version, so no reload.
//
// Widgets can push their own events with broadcast("name", data).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, unwatchFile, watchFile } from "node:fs";
import { join } from "node:path";
import type { Context } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import { configPath, getConfig } from "./config.js";

const clients = new Set<SSEStreamingApi>();
let codeHash = "";
let version = "";

function hashDir(hash: ReturnType<typeof createHash>, dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) hashDir(hash, path);
    else hash.update(entry.name).update(readFileSync(path));
  }
}

function computeVersion(): string {
  return createHash("sha256").update(codeHash).update(JSON.stringify(getConfig())).digest("hex").slice(0, 16);
}

export function currentVersion(): string {
  return version;
}

const encode = (event: string, data: unknown) => ({ event, data: typeof data === "string" ? data : JSON.stringify(data) });

// Sent to each page as it connects, after the version, so a page that missed
// a push (rendered before the first fetch finished) still gets current values.
type Snapshot = { event: string; data: unknown };
const snapshots: (() => Snapshot | Snapshot[] | undefined)[] = [];
export function onConnect(snapshot: () => Snapshot | Snapshot[] | undefined) {
  snapshots.push(snapshot);
}

// Repeating fetches run only while a page is connected: when the TV is off,
// nothing asks NS, OVapi or Buienradar. The first page to connect starts
// them straight away.
const pollers: (() => void)[] = [];
export function poll(fn: () => void, everyMs: number) {
  pollers.push(fn);
  setInterval(() => clients.size > 0 && fn(), everyMs);
}

export function broadcast(event: string, data: unknown) {
  const message = encode(event, data);
  for (const client of clients) client.writeSSE(message).catch(() => clients.delete(client));
}

// Hashes the served code (dist/ in production, src/ in development) and
// public/, and watches the settings file.
export function startLive(root: string, codeDir: string) {
  const hash = createHash("sha256");
  hashDir(hash, join(root, codeDir));
  hashDir(hash, join(root, "public"));
  codeHash = hash.digest("hex");
  version = computeVersion();

  // A stat every 2 s, which also survives editors that replace the file.
  let watched = configPath();
  const onChange = () => {
    const path = configPath();
    if (path !== watched) {
      unwatchFile(watched, onChange);
      watchFile((watched = path), { interval: 2000 }, onChange);
    }
    const next = computeVersion(); // a broken edit keeps the old settings, so no change
    if (next !== version) {
      version = next;
      broadcast("version", version);
    }
  };
  watchFile(watched, { interval: 2000 }, onChange);
}

// GET /events
export function events(c: Context) {
  return streamSSE(c, async (stream) => {
    clients.add(stream);
    if (clients.size === 1) for (const fn of pollers) fn();
    // A ping keeps idle connections from being dropped by the network, and
    // lets the server notice a TV that went away.
    const ping = setInterval(() => stream.writeSSE({ event: "ping", data: "" }).catch(() => {}), 30_000);
    const closed = new Promise<void>((resolve) => stream.onAbort(resolve));
    await stream.writeSSE({ event: "version", data: version, retry: 3000 });
    for (const snapshot of snapshots) {
      for (const s of [snapshot() ?? []].flat()) await stream.writeSSE(encode(s.event, s.data));
    }
    await closed;
    clearInterval(ping);
    clients.delete(stream);
  });
}
