import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import {
  computeProjectMetrics,
  getBottleneckHint,
  getGlobalApprovalLatencyMs,
  getProjectMetricTrend,
} from "@/lib/metrics/compute";
import { getExecutorStatusSummary } from "@/lib/orchestration/executor-status";

export async function GET() {
  try {
  const [
    blockedTasks,
    pendingApprovals,
    runningAgents,
    queuedJobs,
    recentApprovals,
    activeProjects,
  ] = await Promise.all([
    prisma.task.count({ where: { lifecycle: "BLOCKED" } }),
    prisma.approvalRequest.count({ where: { status: "PENDING" } }),
    prisma.agent.count({ where: { status: { in: ["RUNNING", "ASSIGNED"] } } }),
    Promise.all([
      redis.llen("bull:orchestration:wait").catch(() => 0),
      redis.llen("bull:orchestration:active").catch(() => 0),
    ]),
    prisma.approvalRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { project: { select: { id: true, name: true } } },
    }),
    prisma.project.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true },
      take: 5,
    }),
  ]);

  const [orchestrationWait, orchestrationActive] = queuedJobs;
  const inProgressTasks = await prisma.task.count({
    where: { lifecycle: { in: ["IN_PROGRESS", "ASSIGNED"] } },
  });

  const projectMetrics = await Promise.all(
    activeProjects.map(async (p) => ({
      projectId: p.id,
      name: p.name,
      metrics: await computeProjectMetrics(p.id),
    })),
  );

  const avgParallelism =
    projectMetrics.length > 0
      ? projectMetrics.reduce((s, p) => s + p.metrics.parallelismEfficiency, 0) /
        projectMetrics.length
      : 0;

  const [approvalLatencyMs, bottleneck, throughputTrend, executor] = await Promise.all([
    getGlobalApprovalLatencyMs(),
    getBottleneckHint(),
    activeProjects[0]
      ? getProjectMetricTrend(activeProjects[0].id)
      : Promise.resolve([]),
    getExecutorStatusSummary(),
  ]);

  return NextResponse.json({
    queue: {
      orchestrationWait,
      orchestrationActive,
      healthy: orchestrationWait < 100,
    },
    blockedTasks,
    pendingApprovals,
    runningAgents,
    inProgressTasks,
    parallelismHint: Math.round(avgParallelism * 100),
    approvalLatencyMs,
    bottleneck,
    throughputTrend: throughputTrend.map((t) => t.tasksDone),
    recentApprovals,
    activeProjects,
    executor,
  });
  } catch {
    return NextResponse.json({ error: "Failed to load mission control stats" }, { status: 500 });
  }
}
