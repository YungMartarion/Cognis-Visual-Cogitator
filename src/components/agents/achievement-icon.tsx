import type { AchievementTier } from "@/generated/prisma/client";
import { getAchievementSprite } from "@/lib/achievements/sprites";
import {
  PixelSprite,
  type PixelPalette,
} from "@/components/pixel/pixel-sprite";

const TIER_PALETTES: Record<AchievementTier, PixelPalette> = {
  BRONZE: {
    base: "#b87333",
    highlight: "#e8a857",
    shadow: "#6b3f1f",
  },
  SILVER: {
    base: "#94a3b8",
    highlight: "#e2e8f0",
    shadow: "#475569",
  },
  GOLD: {
    base: "#ca8a04",
    highlight: "#fde68a",
    shadow: "#854d0e",
  },
};

interface AchievementIconProps {
  icon: string;
  tier?: AchievementTier;
  className?: string;
  pixelSize?: number;
}

export function AchievementIcon({
  icon,
  tier,
  className = "",
  pixelSize,
}: AchievementIconProps) {
  const sprite = getAchievementSprite(icon);
  if (!sprite) {
    return (
      <span className={`text-base ${className}`.trim()} aria-hidden>
        {icon}
      </span>
    );
  }

  return (
    <PixelSprite
      sprite={sprite}
      palette={tier ? TIER_PALETTES[tier] : undefined}
      className={`achievement-icon ${className}`.trim()}
      pixelSize={pixelSize}
    />
  );
}
