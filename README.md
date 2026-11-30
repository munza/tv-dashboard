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
- `public/`: CSS (Hybrid design tokens) and the small client script that keeps the clock ticking and scales the 1920×1080 stage to the screen.

## Design system

Hybrid: graphite surfaces, warm amber accent, Geist for words, Geist Mono for data. The tokens are CSS variables at the top of `public/app.css`.
