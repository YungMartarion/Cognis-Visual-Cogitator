import type { AchievementTier } from "@/generated/prisma/client";
import { AchievementIcon } from "@/components/agents/achievement-icon";

const TIER_STYLES: Record<AchievementTier, string> = {
  BRONZE: "border-amber-700/50 bg-amber-950/30 text-amber-400",
  SILVER: "border-slate-400/40 bg-slate-900/40 text-slate-300",
  GOLD: "border-yellow-500/50 bg-yellow-950/30 text-yellow-300",
};

export interface AchievementBadgeItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  tier: AchievementTier;
  unlocked: boolean;
  unlockedAt?: Date | string | null;
}

interface AgentAchievementsPanelProps {
  achievements: AchievementBadgeItem[];
  stats: { total: number; unlocked: number };
  compact?: boolean;
}

export function AgentAchievementsPanel({
  achievements,
  stats,
  compact = false,
}: AgentAchievementsPanelProps) {
  if (achievements.length === 0) {
    return <p className="text-sm text-muted">No achievements configured.</p>;
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
          {stats.unlocked} / {stats.total} unlocked
        </p>
        {!compact && stats.unlocked < stats.total ? (
          <p className="font-mono text-[10px] text-matrix-dim">
            Serve the Omnissiah to earn more
          </p>
        ) : null}
      </div>

      <ul
        className={
          compact
            ? "flex flex-wrap gap-2"
            : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        }
      >
        {achievements.map((item) => (
          <li
            key={item.id}
            title={item.unlocked ? item.title : `${item.title} — locked`}
            className={
              compact
                ? `flex h-10 w-10 items-center justify-center rounded border text-lg ${
                    item.unlocked
                      ? TIER_STYLES[item.tier]
                      : "border-border/50 bg-surface/30 opacity-35 grayscale"
                  }`
                : `rounded border px-3 py-2 ${
                    item.unlocked
                      ? TIER_STYLES[item.tier]
                      : "border-border/50 bg-surface/30 opacity-50"
                  }`
            }
          >
            {compact ? (
              <AchievementIcon
                icon={item.icon}
                tier={item.unlocked ? item.tier : undefined}
                pixelSize={2}
              />
            ) : (
              <div className="flex items-start gap-2">
                <AchievementIcon
                  icon={item.icon}
                  tier={item.unlocked ? item.tier : undefined}
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] opacity-80">
                    {item.description}
                  </p>
                  {item.unlocked && item.unlockedAt ? (
                    <p className="mt-1 font-mono text-[9px] uppercase opacity-60">
                      {new Date(item.unlockedAt).toLocaleDateString()}
                    </p>
                  ) : (
                    <p className="mt-1 font-mono text-[9px] uppercase opacity-60">
                      Sealed
                    </p>
                  )}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
