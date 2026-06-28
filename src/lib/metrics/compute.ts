import { prisma } from "@/lib/prisma";
import {
  AgentRunStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";

export interface AgentMetrics {
  throughput: number;
  cycleTimeMs: number | null;
  failRate: number;
  reworkCount: number;
  reviewPassRate: number;
  blockedTimeMs: number;
  tokenCost: number;
  tasksDone: number;
  tasksFailed: number;
  runsCompleted: number;
}

export interface ProjectMetrics {
  epicLeadTimeMs: number | null;
  approvalLatencyMs: number | null;
  parallelismEfficiency: number;
  blockedTasks: number;
  tasksDone: number;
  tasksTotal: number;
  activeAgents: number;
}

export async function computeAgentMetrics(agentId: string): Promise<AgentMetrics> {
  const [runs, ownedTasks, reviews] = await Promise.all([
    prisma.agentRun.findMany({
      where: { agentId },
      select: {
        status: true,
        startedAt: true,
        endedAt: true,
        tokenCost: true,
      },
    }),
    prisma.task.findMany({
      where: { ownerAgentId: agentId },
      select: { lifecycle: true, createdAt: true, updatedAt: true },
    }),
    prisma.review.findMany({
      where: { task: { ownerAgentId: agentId } },
      select: { verdict: true },
    }),
  ]);

  const tasksDone = ownedTasks.filter((t) => t.lifecycle === TaskLifecycle.DONE).length;
  const tasksFailed = ownedTasks.filter(
    (t) => t.lifecycle === TaskLifecycle.FAILED || t.lifecycle === TaskLifecycle.REJECTED,
  ).length;
  const totalTasks = ownedTasks.length;
  const failRate = totalTasks > 0 ? tasksFailed / totalTasks : 0;

  const completedRuns = runs.filter((r) => r.status === AgentRunStatus.COMPLETED);
  const cycleTimes = completedRuns
    .filter((r) => r.startedAt && r.endedAt)
    .map((r) => r.endedAt!.getTime() - r.startedAt!.getTime());
  const cycleTimeMs =
    cycleTimes.length > 0
      ? Math.round(cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length)
      : null;

  const blockedTasks = ownedTasks.filter((t) => t.lifecycle === TaskLifecycle.BLOCKED);
  const blockedTimeMs = blockedTasks.reduce(
    (sum, t) => sum + (Date.now() - t.updatedAt.getTime()),
    0,
  );

  const passedReviews = reviews.filter((r) => r.verdict === "PASSED").length;
  const reviewPassRate = reviews.length > 0 ? passedReviews / reviews.length : 1;

  const reworkCount = ownedTasks.filter((t) => t.lifecycle === TaskLifecycle.REJECTED).length;
  const tokenCost = runs.reduce((sum, r) => sum + (r.tokenCost ?? 0), 0);

  return {
    throughput: tasksDone,
    cycleTimeMs,
    failRate: Math.round(failRate * 100) / 100,
    reworkCount,
    reviewPassRate: Math.round(reviewPassRate * 100) / 100,
    blockedTimeMs,
    tokenCost,
    tasksDone,
    tasksFailed,
    runsCompleted: completedRuns.length,
  };
}

export async function computeProjectMetrics(
  projectId: string,
): Promise<ProjectMetrics> {
  const [tasks, agents, approval, project] = await Promise.all([
    prisma.task.findMany({
      where: { projectId },
      select: { lifecycle: true, createdAt: true, updatedAt: true },
    }),
    prisma.agent.findMany({
      where: { projectId },
      select: { status: true },
    }),
    prisma.approvalRequest.findFirst({
      where: { projectId, status: "APPROVED" },
      orderBy: { resolvedAt: "asc" },
    }),
    prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { createdAt: true },
    }),
  ]);

  const tasksDone = tasks.filter((t) => t.lifecycle === TaskLifecycle.DONE).length;
  const blockedTasks = tasks.filter((t) => t.lifecycle === TaskLifecycle.BLOCKED).length;
  const inProgress = tasks.filter(
    (t) =>
      t.lifecycle === TaskLifecycle.IN_PROGRESS ||
      t.lifecycle === TaskLifecycle.ASSIGNED,
  ).length;

  const activeAgents = agents.filter(
    (a) => a.status === "RUNNING" || a.status === "ASSIGNED",
  ).length;

  const parallelismEfficiency =
    agents.length > 0 ? Math.min(1, inProgress / Math.max(1, agents.length)) : 0;

  let approvalLatencyMs: number | null = null;
  if (approval?.resolvedAt) {
    approvalLatencyMs = approval.resolvedAt.getTime() - approval.createdAt.getTime();
  }

  const doneTasks = tasks.filter((t) => t.lifecycle === TaskLifecycle.DONE);
  const epicLeadTimeMs =
    doneTasks.length > 0
      ? Math.round(
          doneTasks.reduce(
            (sum, t) => sum + (t.updatedAt.getTime() - project.createdAt.getTime()),
            0,
          ) / doneTasks.length,
        )
      : null;

  return {
    epicLeadTimeMs,
    approvalLatencyMs,
    parallelismEfficiency: Math.round(parallelismEfficiency * 100) / 100,
    blockedTasks,
    tasksDone,
    tasksTotal: tasks.length,
    activeAgents,
  };
}

export async function persistMetricSnapshot(input: {
  scope: "agent" | "project";
  agentId?: string;
  projectId?: string;
}) {
  const metrics =
    input.scope === "agent" && input.agentId
      ? await computeAgentMetrics(input.agentId)
      : input.projectId
        ? await computeProjectMetrics(input.projectId)
        : null;

  if (!metrics) return null;

  return prisma.metricSnapshot.create({
    data: {
      scope: input.scope,
      agentId: input.agentId,
      projectId: input.projectId,
      metrics: metrics as object,
    },
  });
}

export async function getLatestAgentMetrics(agentId: string) {
  const snapshot = await prisma.metricSnapshot.findFirst({
    where: { agentId, scope: "agent" },
    orderBy: { capturedAt: "desc" },
  });
  if (snapshot) return snapshot.metrics as unknown as AgentMetrics;
  return computeAgentMetrics(agentId);
}

export async function getAgentMetricTrend(agentId: string, limit = 12) {
  const snapshots = await prisma.metricSnapshot.findMany({
    where: { agentId, scope: "agent" },
    orderBy: { capturedAt: "desc" },
    take: limit,
  });

  return snapshots
    .reverse()
    .map((s) => ({
      at: s.capturedAt,
      throughput: (s.metrics as unknown as AgentMetrics).throughput,
      failRate: (s.metrics as unknown as AgentMetrics).failRate,
    }));
}

export async function getProjectMetricTrend(projectId: string, limit = 12) {
  const snapshots = await prisma.metricSnapshot.findMany({
    where: { projectId, scope: "project" },
    orderBy: { capturedAt: "desc" },
    take: limit,
  });

  return snapshots
    .reverse()
    .map((s) => ({
      at: s.capturedAt,
      tasksDone: (s.metrics as unknown as ProjectMetrics).tasksDone,
      blockedTasks: (s.metrics as unknown as ProjectMetrics).blockedTasks,
    }));
}

export async function getGlobalApprovalLatencyMs() {
  const approvals = await prisma.approvalRequest.findMany({
    where: { status: "APPROVED", resolvedAt: { not: null } },
    select: { createdAt: true, resolvedAt: true },
    orderBy: { resolvedAt: "desc" },
    take: 20,
  });

  if (approvals.length === 0) return null;

  const total = approvals.reduce(
    (sum, a) => sum + (a.resolvedAt!.getTime() - a.createdAt.getTime()),
    0,
  );
  return Math.round(total / approvals.length);
}

export async function getBottleneckHint() {
  const grouped = await prisma.task.groupBy({
    by: ["ownerAgentId"],
    where: {
      ownerAgentId: { not: null },
      lifecycle: { in: ["IN_PROGRESS", "BLOCKED", "IN_REVIEW"] },
    },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
    take: 1,
  });

  const top = grouped[0];
  if (!top?.ownerAgentId) return null;

  const agent = await prisma.agent.findUnique({
    where: { id: top.ownerAgentId },
    select: { displayName: true, role: true, project: { select: { name: true } } },
  });

  if (!agent) return null;

  return {
    agentId: top.ownerAgentId,
    count: top._count.id,
    displayName: agent.displayName,
    role: agent.role,
    projectName: agent.project.name,
  };
}
