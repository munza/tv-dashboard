// A random family photo from a folder on the machine that runs the
// dashboard (photos.dir; the pictures never leave it or go into git). A new
// one every photos.minutes (default 10), never the same twice in a row, and
// the folder is re-read each time, so new pictures just appear. Browsers
// can't show HEIC (iPhone) files; JPEG, PNG and WebP are used.
import { readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { getConfig } from "./config.js";
import { broadcast, onConnect } from "./live.js";

export const PHOTO_TARGET = "photo";
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

let current: string | undefined; // a file name in photos.dir
let render: ((name: string | undefined) => Promise<string>) | undefined;

function list(): string[] {
  const dir = getConfig().photos?.dir;
  if (!dir) return [];
  try {
    return readdirSync(dir).filter((f) => !f.startsWith(".") && TYPES[extname(f).toLowerCase()]);
  } catch (err) {
    console.error(`photos: ${(err as Error).message}`);
    return [];
  }
}

export function photo(): string | undefined {
  if (current && list().includes(current)) return current;
  pick();
  return current;
}

function pick() {
  const files = list();
  const others = files.length > 1 ? files.filter((f) => f !== current) : files;
  current = others[Math.floor(Math.random() * others.length)];
}

// The file for /photos/<name>, if it's one of the folder's pictures.
export function photoFile(name: string): { path: string; type: string; size: number } | undefined {
  const dir = getConfig().photos?.dir;
  if (!dir || !list().includes(name)) return undefined;
  const path = join(dir, name);
  return { path, type: TYPES[extname(name).toLowerCase()]!, size: statSync(path).size };
}

let lastHtml = "";
async function push() {
  if (!render) return;
  const html = await render(photo());
  if (html !== lastHtml) {
    lastHtml = html;
    broadcast("html", { target: PHOTO_TARGET, html });
  }
}

export function startPhotos(renderPanel: (name: string | undefined) => Promise<string>) {
  render = renderPanel;
  onConnect(() => (lastHtml ? { event: "html", data: { target: PHOTO_TARGET, html: lastHtml } } : undefined));
  const next = () => {
    pick();
    push().catch(() => {});
  };
  setInterval(next, (getConfig().photos?.minutes ?? 10) * 60_000);
}
