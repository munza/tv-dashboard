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
import { DepartureSection, Departures } from "./views/Departures.js";
import { Weather } from "./views/Weather.js";
import { startTransit, transitParts, transitTarget } from "./transit.js";
import { startTrains, trainParts, TRAINS_TARGET } from "./trains.js";
import { calendarAgenda, startCalendar } from "./calendar.js";
import { Calendar, CalendarBody } from "./views/Calendar.js";
import { binPickups, startBins } from "./bins.js";
import { Bins, BinsBody } from "./views/Bins.js";
import { disruptions, startDisruptions, DISRUPTIONS_TARGET } from "./disruptions.js";
import { DisruptionsBody } from "./views/Disruptions.js";
import { prayerToday, startPrayer } from "./prayer.js";
import { Prayer, PrayerBody } from "./views/Prayer.js";
import { heatingParts, startHeating } from "./heating.js";
import { Heating } from "./views/Heating.js";
import { contactParts, startContacts } from "./contacts.js";
import { Contacts } from "./views/Contacts.js";
import { news, startNews } from "./news.js";
import { News, NewsBody } from "./views/News.js";
import { deviceRows, startDevices } from "./devices.js";
import { Devices, DevicesBody } from "./views/Devices.js";
import { startHourly, upcomingHours } from "./hourly.js";
import { HourlyBody } from "./views/Hourly.js";
import { rate, startRate } from "./rate.js";
import { Rate, RateBody } from "./views/Rate.js";
import { photo, photoFile, startPhotos } from "./photos.js";
import { Photo, PhotoBody } from "./views/Photo.js";
import { lesson, startDutch } from "./dutch.js";
import { Dutch, DutchBody } from "./views/Dutch.js";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { zonedTime } from "./time.js";
import { startWeather, weatherParts } from "./weather.js";
import { Page } from "./views/Page.js";

// The project root, from src/ in development and dist/ when built.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fromCwd = (path: string) => relative(process.cwd(), join(root, path));
setRoot(root);
getConfig(); // fail at start on a broken config, not on the first request
startLive(root, basename(dirname(fileURLToPath(import.meta.url))));
startWeather();
startTransit();
startTrains();
startHeating();
startContacts();
startPhotos(async (name) => String(await (<PhotoBody name={name} />)));
startRate(async (data) => String(await (<RateBody data={data} />)));
startHourly(async (hours) => String(await (<HourlyBody hours={hours} />)));
startDevices(async (rows) => String(await (<DevicesBody rows={rows} />)));
startNews(async (state) => String(await (<NewsBody state={state} now={Date.now()} />)));
startDutch(async (l) => String(await (<DutchBody lesson={l} />)));
startPrayer(async (data) => String(await (<PrayerBody data={data} now={Date.now()} />)));
const routeName = () => {
  const label = getConfig().trains?.routeLabel;
  return label ? `between ${label.replace(/\s*[–-]\s*/, " and ")}` : "on your route";
};
startDisruptions(async (items) =>
  String(await (<DisruptionsBody items={items} routeName={routeName()} timeZone={getConfig().clock.local.timeZone} />)),
);
const todayYmd = () => zonedTime(new Date(), getConfig().clock.local.timeZone).ymd;
startBins(async (pickups) =>
  String(await (<BinsBody pickups={pickups} today={todayYmd()} timeZone={getConfig().clock.local.timeZone} />)),
);
startCalendar(async (agenda) =>
  String(await (<CalendarBody agenda={agenda} now={Date.now()} timeZone={getConfig().clock.local.timeZone} />)),
);

const app = new Hono();

app.get("/", (c) => {
  const config = getConfig();
  c.header("Cache-Control", "no-cache");
  return c.html(
    <Page version={currentVersion()}>
      <Grid>
        <Cell col={1} row={1} w={3} h={2}>
          <Clock now={new Date()} config={config} />
        </Cell>
        {config.weather && (
          <Cell col={7} row={1} w={3} h={3}>
            <Weather place={config.weather} parts={weatherParts()}>
              <HourlyBody hours={upcomingHours()} />
            </Weather>
          </Cell>
        )}
        {/* Buses, then trains, in one board under the clock. */}
        {(config.transit?.length || config.trains) && (
          <Cell col={1} row={3} w={3} h={6}>
            <Departures>
              {(config.transit ?? []).map((stop, i) => (
                <DepartureSection target={transitTarget(i)} label={stop.label} kind="BUS" rows={stop.stops.length} parts={transitParts(i)} />
              ))}
              {config.trains && (
                <DepartureSection target={TRAINS_TARGET} label={config.trains.label} kind="TRAIN" rows={2} parts={trainParts()} />
              )}
              {config.trains && (
                <div class="departures-section disruptions" data-widget={DISRUPTIONS_TARGET}>
                  <DisruptionsBody items={disruptions()} routeName={routeName()} timeZone={config.clock.local.timeZone} />
                </div>
              )}
            </Departures>
          </Cell>
        )}
        {config.calendar && (
          <Cell col={4} row={3} w={3} h={4}>
            <Calendar>
              <CalendarBody agenda={calendarAgenda()} now={Date.now()} timeZone={config.clock.local.timeZone} />
            </Calendar>
          </Cell>
        )}
        {config.heating && (
          <Cell col={10} row={1} w={3} h={2}>
            <Heating settings={config.heating} parts={heatingParts()} />
          </Cell>
        )}
        {/* Learn Dutch where the news was; the news panel can come back here. */}
        {config.dutch ? (
          <Cell col={7} row={4} w={3} h={5}>
            <Dutch>
              <DutchBody lesson={lesson()} />
            </Dutch>
          </Cell>
        ) : (
          config.news && (
            <Cell col={7} row={4} w={3} h={5}>
              <News>
                <NewsBody state={news()} now={Date.now()} />
              </News>
            </Cell>
          )
        )}
        {config.rate && (
          <Cell col={6} row={7} w={1} h={2}>
            <Rate>
              <RateBody data={rate()} />
            </Rate>
          </Cell>
        )}
        {config.devices && (
          <Cell col={10} row={4} w={3} h={3}>
            <Devices>
              <DevicesBody rows={deviceRows()} />
            </Devices>
          </Cell>
        )}
        {config.photos && (
          <Cell col={10} row={7} w={3} h={2}>
            <Photo>
              <PhotoBody name={photo()} />
            </Photo>
          </Cell>
        )}
        {config.contacts && (
          <Cell col={10} row={3} w={3} h={1}>
            <Contacts parts={contactParts()} />
          </Cell>
        )}
        {config.prayer && (
          <Cell col={4} row={1} w={3} h={2}>
            <Prayer>
              <PrayerBody data={prayerToday()} now={Date.now()} />
            </Prayer>
          </Cell>
        )}
        {config.bins && (
          <Cell col={4} row={7} w={2} h={2}>
            <Bins>
              <BinsBody pickups={binPickups()} today={todayYmd()} timeZone={config.clock.local.timeZone} />
            </Bins>
          </Cell>
        )}
      </Grid>
    </Page>,
  );
});

app.get("/events", events);
// A family photo, by its file name in photos.dir (only the folder's pictures).
app.get("/photos/:name", (c) => {
  const f = photoFile(c.req.param("name"));
  if (!f) return c.notFound();
  c.header("Content-Type", f.type);
  c.header("Content-Length", String(f.size));
  c.header("Cache-Control", "public, max-age=86400");
  return c.body(Readable.toWeb(createReadStream(f.path)) as ReadableStream);
});
// Today's prayer times for Home Assistant (config/home-assistant/packages/
// prayer.yaml in the dotfiles): six times as ISO timestamps, plus the next.
app.get("/prayer.json", (c) => {
  const t = prayerToday();
  if (!t) return c.json({ error: "no prayer times (yet)" }, 503);
  return c.json({ mosque: t.mosque, jumua: t.jumua, date: t.today.date, ...t.today.at, next: t.next.name, next_at: t.next.at, tomorrow: t.tomorrow.at });
});
app.get("/health", (c) => c.text("ok"));

// Assets are linked with ?v=<version> (views/Page.tsx), so a deploy gives
// them new addresses: those can be cached for good. The Nix store dates
// every file 1970, which browsers otherwise take as "cache for ages".
app.use("/assets/*", async (c, next) => {
  await next();
  c.header("Cache-Control", c.req.query("v") ? "public, max-age=31536000, immutable" : "no-cache");
});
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
