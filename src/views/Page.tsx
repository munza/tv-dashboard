import type { Child } from "hono/jsx";
import { raw } from "hono/html";

// The 1920×1080 stage the dashboard is laid out on; public/clock.js scales
// it to whatever the TV's browser reports as its viewport.
export function Page({ children }: { children: Child }) {
  return (
    <>
      {raw("<!doctype html>")}
      <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Home</title>
        <link rel="stylesheet" href="/assets/app.css" />
        <script src="/assets/clock.js" defer></script>
      </head>
      <body>
        <main class="stage">{children}</main>
      </body>
    </html>
    </>
  );
}
