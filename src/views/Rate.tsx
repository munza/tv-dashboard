import type { Rate as RateData } from "../rate.js";

// The exchange rate (1 × 2): "1 EUR", the rate in big light digits, the
// currency, and the change since yesterday (▲ green: a euro buys more taka;
// ▼ coral: fewer). Re-rendered on the server and pushed whole.
export function Rate({ children }: { children: unknown }) {
  return (
    <section class="panel rate" data-widget="rate">
      {children}
    </section>
  );
}

export function RateBody({ data }: { data?: RateData }) {
  if (!data) {
    return (
      <>
        <span class="label">EUR · BDT</span>
        <p class="rate-empty muted">Loading…</p>
      </>
    );
  }
  const up = (data.change ?? 0) > 0;
  const down = (data.change ?? 0) < 0;
  return (
    <>
      <span class="label">1 {data.from}</span>
      <div class="rate-main">
        <span class="rate-value">{data.rate.toFixed(2)}</span>
        <span class="rate-to label">{data.to}</span>
      </div>
      <span class={`rate-change mono${up ? " is-up" : ""}${down ? " is-down" : ""}`}>
        {data.change === undefined ? "today" : `${up ? "▲" : down ? "▼" : "="} ${Math.abs(data.change).toFixed(2)}`}
      </span>
      <span class="rate-credit">er-api.com</span>
    </>
  );
}
