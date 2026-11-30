import type { DeviceRow } from "../devices.js";

// Appliances (3 × 5), in two columns: one cell each, icon tinted by status (blue running,
// green done, coral alert, dim idle or off), name, status, and a detail such
// as time left or temperature. Re-rendered on the server and pushed whole.
const ICONS: Record<string, string> = {
  washer: "M5 3h14v18H5zM5 7h14M8 5h.01M11 5h.01M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  dryer: "M5 3h14v18H5zM5 7h14M8 5h.01M12 10a4 4 0 1 0 0 8a4 4 0 1 0 0-8M10.5 13.5c1-1 2 1 3 0",
  dishwasher: "M5 3h14v18H5zM5 7h14M8 5h.01M11 5h.01M9 11h6M9 14h6M9 17h6",
  ac: "M3 5h18v8H3zM6 9h12M7 17c0 1-1 2-1 3M12 16v4M17 17c0 1 1 2 1 3",
  fridge: "M6 2h12v20H6zM6 9h12M9 5v2M9 12v3",
  freezer: "M6 2h12v20H6zM6 9h12M12 12v6M9.5 13.5l5 3M14.5 13.5l-5 3",
  oven: "M4 3h16v18H4zM4 8h16M8 5.5h.01M12 5.5h.01M8 12h8v5H8z",
  vacuum: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8",
  fan: "M12 12a2 2 0 1 0 0 .01M12 10c0-3 1-7 4-7 2 0 2 3 0 5l-2.5 2.5M14 12c3 0 7 1 7 4 0 2-3 2-5 0l-2.5-2.5M12 14c0 3-1 7-4 7-2 0-2-3 0-5l2.5-2.5M10 12c-3 0-7-1-7-4 0-2 3-2 5 0l2.5 2.5",
  other: "M5 5h14v14H5z",
};

export function Devices({ children }: { children: unknown }) {
  return (
    <section class="panel devices" data-widget="devices">
      {children}
    </section>
  );
}

export function DevicesBody({ rows }: { rows?: DeviceRow[] }) {
  return (
    <>
      <span class="label">DEVICES</span>
      {!rows || rows.length === 0 ? (
        <p class="devices-empty muted">No devices set up</p>
      ) : (
        <div class="device-list" data-fit>
          {rows.map((r) => (
            <div class={`device is-${r.status}`}>
              <svg class="device-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d={ICONS[r.kind] ?? ICONS.other} />
              </svg>
              <div class="device-text">
                <span class="device-name">{r.name}</span>
                <span class="device-status">
                  {r.label}
                  {r.detail && <span class="device-detail mono"> · {r.detail}</span>}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
