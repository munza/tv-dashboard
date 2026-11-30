# tv-dashboard

The dashboard for the living room TV (LG webOS). The homelab renders it on the server and serves it on port 8090; the TV shows it full screen.

- **Now:** Home Assistant opens the TV's browser at the dashboard when the TV turns on.
- **Later:** a thin IPK shell on the TV loads the dashboard in a full-screen iframe, and its bridge script gives the page access to TV features (launch apps, switch inputs, volume, on-screen messages). The UI changes on the server, so the IPK is installed once.

## Configure

Personal settings live outside the repo. Copy `config.example.yaml` to `config.yaml` (git-ignored), or set `TV_DASHBOARD_CONFIG` to a file elsewhere; on the homelab that's `/etc/tv-dashboard/config.yaml`. The server re-reads it when it changes; an invalid edit is logged and the last good settings stay.

## Develop

```sh
nix develop
npm install
npm run dev      # http://localhost:8090, reloads on change
```

## Build

```sh
nix build        # result/bin/tv-dashboard
```

After changing dependencies, update `npmDepsHash` in `flake.nix` (build once, copy the hash from the error).

## Layout

- `src/server.tsx`: routes, static files, fonts.
- `src/views/`: server-rendered components (Hono JSX).
- `src/config.ts`: loads and checks the YAML settings.
- `src/live.ts` and `public/live.js`: one Server-Sent Events connection (`/events`) that pushes changes to the page. The page reloads when the server's version (a hash of the code, assets and settings) differs from the one it was rendered with, so a deploy or a settings edit shows up on the TV within seconds; a restart with nothing changed doesn't reload. Widgets can push their own events with `broadcast("name", data)` and listen with `live.on("name", fn)`.
- `src/weather.ts`: the weather summary from Buienradar's free feeds (credit to buienradar.nl required, shown on the panel), fetched every 5 minutes and pushed in place. Set `weather` in the config to show it.
- `src/views/Grid.tsx`: the 12 × 8 grid; each widget is a `Cell` with a start column and row and a size.
- `src/transit.ts`: next bus, tram or metro each way at up to two stops, from OVapi (free, no key), polled every 30 seconds and pushed in place. Set `transit` in the config.
- `src/summary.ts`: the weather sentence, from Buienradar's 2-hour radar forecast and Open-Meteo's hourly forecast.
- `src/calendar.ts`: what's left of today and upcoming events, from a private iCal link (recurring events expanded with ical.js). Set `calendar` in the config.
- `src/bins.ts`: the next three bin collections from the municipality's collection calendar (postcode and house number). Set `bins` in the config.
- `src/holidays.ts`: Dutch public holidays, for the weekend and holiday colour on dates.
- `public/`: CSS (Hybrid design tokens) and the small client script that keeps the clock ticking and scales the 1920×1080 stage to the screen.

## TV app (IPK)

`tv-app/` is the thin webOS app: a full-screen iframe of the dashboard, an offline screen that retries, and `bridge.js`, which runs a fixed list of TV actions (`launch`, `input`, `toast`, `apps`, `exit`) for messages from the dashboard's own origin. The dashboard calls them through `public/tv.js` (`tv.launch("netflix")`, …), which does nothing outside the app.

Install once with the TV in Developer Mode:

```sh
npm run tv:setup                           # add the TV as device "tv" (IP, port 9922, user prisoner)
npx -p @webos-tools/cli@3.2.6 ares-novacom --device tv --getkey   # passphrase from the Developer Mode app
npm run ipk -- http://<homelab-ip>:8090    # the URL isn't in the repo
npm run tv:install && npm run tv:launch
```

Rebuild the IPK only when `tv-app/` changes; the UI itself updates on the server. `toast` and `apps` use webOS APIs LG doesn't document for third-party apps, so they may be refused; the bridge returns the error.

## Design system

Hybrid: graphite surfaces, warm amber accent, Geist for words, Geist Mono for data. The tokens are CSS variables at the top of `public/app.css`.
