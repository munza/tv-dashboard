import type { Child } from "hono/jsx";
import { raw } from "hono/html";

// The 1920×1080 stage the dashboard is laid out on; public/clock.js scales
// it to whatever the TV's browser reports as its viewport.
// data-version is what public/live.js compares against the server's.
export function Page({ children, version }: { children: Child; version: string }) {
  return (
    <>
      {raw("<!doctype html>")}
      <html lang="en" data-version={version}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Home</title>
        <link rel="stylesheet" href={`/assets/app.css?v=${version}`} />
        <script src={`/assets/clock.js?v=${version}`} defer></script>
        <script src={`/assets/tv.js?v=${version}`} defer></script>
        <script src={`/assets/live.js?v=${version}`} defer></script>
      </head>
      <body>
        <main class="stage">{children}</main>
      </body>
    </html>
    </>
  );
}
