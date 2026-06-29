import { prisma } from "@/lib/prisma";
import { ACHIEVEMENT_CATALOG } from "@/lib/achievements/definitions";
import type { AchievementRule } from "@/lib/achievements/definitions";
import { evaluateAchievementRule } from "@/lib/achievements/evaluator";
import { emitSystemEvent } from "@/lib/events/emitter";
import { publishRealtime } from "@/lib/realtime/socket";

export interface UnlockedAchievementResult {
  id: string;
  achievementId: string;
  title: string;
  icon: string;
  tier: string;
  unlockedAt: Date;
}

export async function ensureAchievementCatalog() {
  for (const entry of ACHIEVEMENT_CATALOG) {
    await prisma.achievementDefinition.upsert({
      where: { id: entry.id },
      create: {
        id: entry.id,
        title: entry.title,
        description: entry.description,
        icon: entry.icon,
        tier: entry.tier,
        sortOrder: entry.sortOrder,
        rule: entry.rule as object,
      },
      update: {
        title: entry.title,
        description: entry.description,
        icon: entry.icon,
        tier: entry.tier,
        sortOrder: entry.sortOrder,
        rule: entry.rule as object,
      },
    });
  }
}

export async function evaluateAndUnlockAchievements(
  agentId: string,
  triggerEventId?: string,
): Promise<UnlockedAchievementResult[]> {
  await ensureAchievementCatalog();

  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    select: { id: true, role: true },
  });
  if (!agent) return [];

  const [definitions, existing] = await Promise.all([
    prisma.achievementDefinition.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.agentAchievement.findMany({
      where: { agentId },
      select: { achievementId: true },
    }),
  ]);

  const existingIds = new Set(existing.map((e) => e.achievementId));
  const unlocked: UnlockedAchievementResult[] = [];

  for (const def of definitions) {
    if (existingIds.has(def.id)) continue;

    const rule = def.rule as AchievementRule;
    const satisfied = await evaluateAchievementRule(agentId, agent.role, rule);
    if (!satisfied) continue;

    const record = await prisma.agentAchievement.create({
      data: {
        agentId,
        achievementId: def.id,
        eventId: triggerEventId,
      },
    });

    await emitSystemEvent({
      aggregateType: "Agent",
      aggregateId: agentId,
      eventType: "AchievementUnlocked",
      payload: {
        agentId,
        achievementId: def.id,
        title: def.title,
        icon: def.icon,
        tier: def.tier,
      },
    });

    await publishRealtime({
      type: "achievement",
      payload: {
        agentId,
        achievementId: def.id,
        title: def.title,
        icon: def.icon,
        tier: def.tier,
      },
    });

    unlocked.push({
      id: record.id,
      achievementId: def.id,
      title: def.title,
      icon: def.icon,
      tier: def.tier,
      unlockedAt: record.unlockedAt,
    });
  }

  return unlocked;
}

export async function resolveAgentIdFromEvent(
  aggregateType: string,
  aggregateId: string,
  payload: Record<string, unknown>,
): Promise<string | null> {
  if (typeof payload.agentId === "string") return payload.agentId;

  if (aggregateType === "Task") {
    const task = await prisma.task.findUnique({
      where: { id: aggregateId },
      select: { ownerAgentId: true },
    });
    return task?.ownerAgentId ?? null;
  }

  if (aggregateType === "AgentRun") {
    const run = await prisma.agentRun.findUnique({
      where: { id: aggregateId },
      select: { agentId: true },
    });
    return run?.agentId ?? null;
  }

  if (aggregateType === "Agent") return aggregateId;

  return null;
}
