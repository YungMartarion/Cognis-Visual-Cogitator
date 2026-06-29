import type { CSSProperties } from "react";

export type PixelGrid = string[];

export interface PixelPalette {
  base: string;
  highlight: string;
  shadow: string;
}

interface PixelSpriteProps {
  sprite: PixelGrid;
  className?: string;
  pixelSize?: number;
  palette?: PixelPalette;
}

type PixelShade = "base" | "highlight" | "shadow";

function getPixelShade(sprite: PixelGrid, x: number, y: number): PixelShade | null {
  if (sprite[y]?.[x] !== "#") return null;

  const above = y > 0 && sprite[y - 1][x] === "#";
  const below = y < sprite.length - 1 && sprite[y + 1][x] === "#";

  if (!above) return "highlight";
  if (!below) return "shadow";
  return "base";
}

export function PixelSprite({
  sprite,
  className = "",
  pixelSize = 3,
  palette,
}: PixelSpriteProps) {
  const cols = sprite[0]?.length ?? 8;
  const rows = sprite.length;

  const style = {
    "--pixel-size": `${pixelSize}px`,
    "--pixel-cols": cols,
    "--pixel-rows": rows,
    ...(palette
      ? ({
          "--pixel-base": palette.base,
          "--pixel-highlight": palette.highlight,
          "--pixel-shadow": palette.shadow,
        } as CSSProperties)
      : {}),
  } as CSSProperties;

  return (
    <div
      className={`pixel-sprite ${palette ? "pixel-sprite--shaded" : ""} ${className}`.trim()}
      style={style}
      aria-hidden
    >
      {sprite.map((row, y) =>
        row.split("").map((cell, x) => {
          if (cell !== "#") return null;

          const shade = palette ? getPixelShade(sprite, x, y) : null;

          return (
            <span
              key={`${y}-${x}`}
              className={
                shade
                  ? `pixel-sprite-cell pixel-sprite-cell--${shade}`
                  : "pixel-sprite-cell"
              }
              style={{ "--px": x, "--py": y } as CSSProperties}
            />
          );
        }),
      )}
    </div>
  );
}
