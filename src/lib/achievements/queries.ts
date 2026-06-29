import { prisma } from "@/lib/prisma";
import { ensureAchievementCatalog } from "@/lib/achievements/service";
import type { AchievementRule } from "@/lib/achievements/definitions";

export async function listAchievementCatalog() {
  await ensureAchievementCatalog();
  return prisma.achievementDefinition.findMany({
    orderBy: { sortOrder: "asc" },
  });
}

export async function getAgentAchievements(agentId: string) {
  await ensureAchievementCatalog();

  const [catalog, unlocked] = await Promise.all([
    prisma.achievementDefinition.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.agentAchievement.findMany({
      where: { agentId },
      include: { achievement: true },
      orderBy: { unlockedAt: "desc" },
    }),
  ]);

  const unlockedMap = new Map(
    unlocked.map((u) => [u.achievementId, u]),
  );

  return {
    unlocked: unlocked.map((u) => ({
      id: u.id,
      achievementId: u.achievementId,
      title: u.achievement.title,
      description: u.achievement.description,
      icon: u.achievement.icon,
      tier: u.achievement.tier,
      unlockedAt: u.unlockedAt,
    })),
    catalog: catalog.map((def) => {
      const record = unlockedMap.get(def.id);
      return {
        id: def.id,
        title: def.title,
        description: def.description,
        icon: def.icon,
        tier: def.tier,
        sortOrder: def.sortOrder,
        rule: def.rule as AchievementRule,
        unlocked: Boolean(record),
        unlockedAt: record?.unlockedAt ?? null,
      };
    }),
    stats: {
      total: catalog.length,
      unlocked: unlocked.length,
    },
  };
}

export async function getAgentAchievementSummary(agentId: string) {
  const data = await getAgentAchievements(agentId);
  return {
    stats: data.stats,
    recent: data.unlocked.slice(0, 3),
  };
}
