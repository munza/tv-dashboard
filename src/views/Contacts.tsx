import type { ContactParts } from "../contacts.js";

// Doors and windows open, cameras active (3 × 1): three counts side by side with their icons;
// a count above zero turns amber. Updated in place over /events.
const DOOR = "M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14.5 12h.01";
const WINDOW = "M4 3h16v18H4zM4 12h16M12 3v18";
const CAMERA = "M3 7h12v10H3zM15 10l6-3v10l-6-3";

export function Contacts({ parts }: { parts: ContactParts }) {
  return (
    <section
      class="panel contacts"
      data-widget="contacts"
      data-doors={parts["@doors"]}
      data-windows={parts["@windows"]}
      data-cameras={parts["@cameras"]}
    >
      <div class="contact contact-doors">
        <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={DOOR} /></svg>
        <span class="contact-count" data-part="doors">{parts.doors}</span>
        <span class="contact-label label">DOORS<br />OPEN</span>
      </div>
      <div class="contact contact-windows">
        <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={WINDOW} /></svg>
        <span class="contact-count" data-part="windows">{parts.windows}</span>
        <span class="contact-label label">WINDOWS<br />OPEN</span>
      </div>
      <div class="contact contact-cameras">
        <svg class="contact-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={CAMERA} /></svg>
        <span class="contact-count" data-part="cameras">{parts.cameras}</span>
        <span class="contact-label label">CAMERAS<br />ACTIVE</span>
      </div>
    </section>
  );
}
