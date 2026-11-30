// Packages tv-app/ as an IPK for the TV, with the dashboard's URL filled in.
// The URL isn't in the repo, so pass it each time:
//   npm run ipk -- http://<homelab-ip>:8090      (or DASHBOARD_URL=...)
// Output: build/io.github.munza.tvdashboard_<version>_all.ipk
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const url = (process.argv[2] || process.env.DASHBOARD_URL || "").replace(/\/+$/, "");
if (!/^https?:\/\/[^/]+$/.test(url)) {
  console.error("Usage: npm run ipk -- http://<host>:<port>");
  process.exit(1);
}

const build = join(root, "build");
const app = join(build, "tv-app");
rmSync(build, { recursive: true, force: true });
mkdirSync(build);
cpSync(join(root, "tv-app"), app, { recursive: true });
writeFileSync(join(app, "config.js"), `window.TV_DASHBOARD = ${JSON.stringify({ url })};\n`);

execFileSync("npx", ["--yes", "-p", "@webos-tools/cli@3.2.6", "ares-package", app, "-o", build], { stdio: "inherit" });
