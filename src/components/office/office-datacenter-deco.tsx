import type { CSSProperties } from "react";

/** Decorative pixel layer — raised floor, aisles, cable trays, ambient LEDs */
export function OfficeDatacenterDeco() {
  return (
    <div className="dc-deco" aria-hidden>
      <div className="dc-deco__ambient" />
      <div className="dc-deco__cable-tray dc-deco__cable-tray--top" />
      <div className="dc-deco__cable-tray dc-deco__cable-tray--row-a" />
      <div className="dc-deco__cable-tray dc-deco__cable-tray--row-b" />
      <div className="dc-deco__aisle dc-deco__aisle--v1" />
      <div className="dc-deco__aisle dc-deco__aisle--v2" />
      <div className="dc-deco__aisle dc-deco__aisle--v3" />
      <div className="dc-deco__aisle dc-deco__aisle--h1" />
      <div className="dc-deco__aisle dc-deco__aisle--h2" />
      <div className="dc-deco__aisle dc-deco__aisle--h3" />
      <div className="dc-deco__floor-tiles" />
      <ul className="dc-deco__leds">
        {Array.from({ length: 18 }, (_, i) => (
          <li
            key={i}
            className="dc-deco__led"
            style={{ "--led-i": i } as CSSProperties}
          />
        ))}
      </ul>
    </div>
  );
}
