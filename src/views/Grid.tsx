import type { Child } from "hono/jsx";

// The dashboard is a 12 × 8 grid on the 1920×1080 stage (public/app.css).
// Each widget sits in a Cell: col and row are where it starts (from 1),
// w and h how many columns and rows it spans.
export function Grid({ children }: { children: Child }) {
  return <div class="grid">{children}</div>;
}

export function Cell({ col, row, w, h, children }: { col: number; row: number; w: number; h: number; children: Child }) {
  return (
    <div class="cell" style={`grid-column: ${col} / span ${w}; grid-row: ${row} / span ${h}`}>
      {children}
    </div>
  );
}
