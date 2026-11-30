#!/usr/bin/env node
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { getConfig, setRoot } from "./config.js";
import { currentVersion, events, startLive } from "./live.js";
import { Clock } from "./views/Clock.js";
import { Cell, Grid } from "./views/Grid.js";
import { Weather } from "./views/Weather.js";
import { startWeather, weatherParts } from "./weather.js";
import { Page } from "./views/Page.js";

// The project root, from src/ in development and dist/ when built.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fromCwd = (path: string) => relative(process.cwd(), join(root, path));
setRoot(root);
getConfig(); // fail at start on a broken config, not on the first request
startLive(root, basename(dirname(fileURLToPath(import.meta.url))));
startWeather();

const app = new Hono();

app.get("/", (c) => {
  const config = getConfig();
  return c.html(
    <Page version={currentVersion()}>
      <Grid>
        <Cell col={1} row={1} w={3} h={2}>
          <Clock now={new Date()} config={config} />
        </Cell>
        {config.weather && (
          <Cell col={4} row={1} w={3} h={2}>
            <Weather place={config.weather} parts={weatherParts()} />
          </Cell>
        )}
      </Grid>
    </Page>,
  );
});

app.get("/events", events);
app.get("/health", (c) => c.text("ok"));

app.use("/assets/*", serveStatic({ root: fromCwd("public"), rewriteRequestPath: (p) => p.replace(/^\/assets/, "") }));
app.use(
  "/fonts/geist.woff2",
  serveStatic({ path: fromCwd("node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2") }),
);
app.use(
  "/fonts/geist-mono.woff2",
  serveStatic({ path: fromCwd("node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2") }),
);

const port = Number(process.env.PORT ?? 8090);
const hostname = process.env.HOST ?? "0.0.0.0";
serve({ fetch: app.fetch, port, hostname }, () => console.log(`tv-dashboard on http://${hostname}:${port}`));
