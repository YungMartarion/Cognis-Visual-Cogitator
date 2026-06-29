import { prisma } from "@/lib/prisma";
import { computeAgentMetrics } from "@/lib/metrics/compute";
import type { AgentRole } from "@/generated/prisma/client";
import { TaskLifecycle } from "@/generated/prisma/client";
import type { AchievementRule } from "@/lib/achievements/definitions";

async function computeCompletionStreak(agentId: string): Promise<number> {
  const tasks = await prisma.task.findMany({
    where: { ownerAgentId: agentId },
    orderBy: { updatedAt: "desc" },
    select: { lifecycle: true },
  });

  let streak = 0;
  for (const task of tasks) {
    if (task.lifecycle === TaskLifecycle.DONE) {
      streak++;
      continue;
    }
    if (
      task.lifecycle === TaskLifecycle.FAILED ||
      task.lifecycle === TaskLifecycle.REJECTED
    ) {
      break;
    }
  }
  return streak;
}

export async function evaluateAchievementRule(
  agentId: string,
  agentRole: AgentRole,
  rule: AchievementRule,
): Promise<boolean> {
  switch (rule.type) {
    case "tasks_done": {
      const metrics = await computeAgentMetrics(agentId);
      return metrics.tasksDone >= rule.min;
    }
    case "runs_completed": {
      const metrics = await computeAgentMetrics(agentId);
      return metrics.runsCompleted >= rule.min;
    }
    case "review_pass_rate": {
      const reviews = await prisma.review.findMany({
        where: { task: { ownerAgentId: agentId } },
        select: { verdict: true },
      });
      if (reviews.length < rule.minReviews) return false;
      const passed = reviews.filter((r) => r.verdict === "PASSED").length;
      return passed / reviews.length >= rule.min;
    }
    case "consecutive_completions": {
      const streak = await computeCompletionStreak(agentId);
      return streak >= rule.min;
    }
    case "role_tasks": {
      if (agentRole !== rule.role) return false;
      const metrics = await computeAgentMetrics(agentId);
      return metrics.tasksDone >= rule.min;
    }
    default:
      return false;
  }
}
