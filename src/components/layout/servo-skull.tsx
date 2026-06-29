import type { CSSProperties } from "react";
import { PixelSprite, type PixelGrid, type PixelPalette } from "@/components/pixel/pixel-sprite";

/** 12×12 — simple dark-green servitor skull */
const SKULL_SPRITE: PixelGrid = [
  "...######...",
  "..########..",
  ".##########.",
  ".##.####.##.",
  ".##......##.",
  ".##.####.##.",
  "..########..",
  "...######...",
  "....####....",
  ".....##.....",
  ".....##.....",
  "............",
];

const SERVITOR_PALETTE: PixelPalette = {
  base: "#1a4d2e",
  highlight: "#2d6b3f",
  shadow: "#071a0c",
};

type ServoSkullSize = "sm" | "md" | "lg";

const PIXEL_SIZES: Record<ServoSkullSize, number> = {
  sm: 2,
  md: 3,
  lg: 4,
};

interface ServoSkullProps {
  size?: ServoSkullSize;
  className?: string;
}

export function ServoSkull({ size = "md", className = "" }: ServoSkullProps) {
  const pixelSize = PIXEL_SIZES[size];

  return (
    <div
      className={`servo-skull servo-skull--${size} ${className}`.trim()}
      style={{ "--skull-pixel": `${pixelSize}px` } as CSSProperties}
      role="img"
      aria-label="Servitor skull"
    >
      <div className="servo-skull__body" aria-hidden>
        <PixelSprite
          sprite={SKULL_SPRITE}
          palette={SERVITOR_PALETTE}
          pixelSize={pixelSize}
          className="servo-skull__skull"
        />
        <span className="servo-skull__eye servo-skull__eye--left" />
        <span className="servo-skull__eye servo-skull__eye--right" />
      </div>
    </div>
  );
}
