import {
  AgentRunStatus,
  AgentStatus,
  ProjectStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";
import { emitSystemEvent } from "@/lib/events/emitter";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { getOrchestrationQueue } from "@/lib/orchestration/queue";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

const HALT_KEY = "cvw:system:halted";
const HALT_REASON_KEY = "cvw:system:halt:reason";
const HALT_AT_KEY = "cvw:system:halt:at";
const HALT_STATS_KEY = "cvw:system:halt:stats";

const ACTIVE_AGENT_STATUSES: AgentStatus[] = [
  AgentStatus.RUNNING,
  AgentStatus.ASSIGNED,
  AgentStatus.REVIEWING,
];

const IN_FLIGHT_TASK_LIFECYCLES: TaskLifecycle[] = [
  TaskLifecycle.QUEUED,
  TaskLifecycle.ASSIGNED,
  TaskLifecycle.IN_PROGRESS,
  TaskLifecycle.IN_REVIEW,
];

export interface SystemHaltStats {
  pausedProjects: number;
  canceledRuns: number;
  drainedJobs: number;
  pausedAgents: number;
  canceledTasks: number;
}

export interface SystemStatus {
  halted: boolean;
  reason: string | null;
  haltedAt: string | null;
  pausedProjects: number;
  canceledRuns: number;
  activeJobs: number;
  lastHalt: SystemHaltStats | null;
}

export async function isSystemHalted(): Promise<boolean> {
  const val = await redis.get(HALT_KEY);
  return val === "1";
}

export async function assertOrchestrationAllowed(): Promise<void> {
  if (await isSystemHalted()) {
    throw new Error("System is halted — resume orchestration before queuing work");
  }
}

async function drainOrchestrationQueue(): Promise<number> {
  const queue = getOrchestrationQueue();
  let removed = 0;

  for (const state of ["waiting", "delayed", "paused"] as const) {
    const jobs = await queue.getJobs([state]);
    for (const job of jobs) {
      try {
        await job.remove();
        removed++;
      } catch {
        // Job may have been picked up concurrently.
      }
    }
  }

  const activeJobs = await queue.getJobs(["active"]);
  for (const job of activeJobs) {
    try {
      await job.moveToFailed(new Error("System halt"), "system-halt", true);
      removed++;
    } catch {
      try {
        await job.remove();
        removed++;
      } catch {
        // Active job may finish concurrently.
      }
    }
  }

  return removed;
}

async function countOrchestrationActiveJobs(): Promise<number> {
  const [wait, active, delayed] = await Promise.all([
    redis.llen("bull:orchestration:wait").catch(() => 0),
    redis.llen("bull:orchestration:active").catch(() => 0),
    redis.zcard("bull:orchestration:delayed").catch(() => 0),
  ]);
  return wait + active + delayed;
}

export async function getSystemStatus(): Promise<SystemStatus> {
  const halted = await isSystemHalted();
  const [reason, haltedAt, statsRaw, activeJobs, pausedProjects, canceledRuns] =
    await Promise.all([
      redis.get(HALT_REASON_KEY),
      redis.get(HALT_AT_KEY),
      redis.get(HALT_STATS_KEY),
      countOrchestrationActiveJobs(),
      prisma.project.count({ where: { status: ProjectStatus.PAUSED } }),
      prisma.agentRun.count({ where: { status: AgentRunStatus.CANCELED } }),
    ]);

  let lastHalt: SystemHaltStats | null = null;
  if (statsRaw) {
    try {
      lastHalt = JSON.parse(statsRaw) as SystemHaltStats;
    } catch {
      lastHalt = null;
    }
  }

  return {
    halted,
    reason,
    haltedAt,
    pausedProjects,
    canceledRuns,
    activeJobs,
    lastHalt,
  };
}

export async function requestSystemHalt(
  reason = "Operator requested system halt",
): Promise<SystemHaltStats & { alreadyHalted: boolean }> {
  if (await isSystemHalted()) {
    const status = await getSystemStatus();
    return {
      alreadyHalted: true,
      ...(status.lastHalt ?? {
        pausedProjects: status.pausedProjects,
        canceledRuns: 0,
        drainedJobs: 0,
        pausedAgents: 0,
        canceledTasks: 0,
      }),
    };
  }

  const correlationId = `halt-${Date.now()}`;

  await emitSystemEvent({
    aggregateType: "System",
    aggregateId: "global",
    eventType: "SystemHaltRequested",
    payload: { reason },
    correlationId,
  });

  const drainedJobs = await drainOrchestrationQueue();

  const activeProjects = await prisma.project.findMany({
    where: { status: ProjectStatus.ACTIVE },
    select: { id: true },
  });

  let pausedProjects = 0;
  for (const project of activeProjects) {
    await prisma.project.update({
      where: { id: project.id },
      data: { status: ProjectStatus.PAUSED },
    });
    pausedProjects++;
    await emitSystemEvent({
      aggregateType: "Project",
      aggregateId: project.id,
      eventType: "ProjectPaused",
      payload: { projectId: project.id, source: "system-halt" },
      correlationId,
    });
  }

  const runsToCancel = await prisma.agentRun.findMany({
    where: { status: { in: [AgentRunStatus.QUEUED, AgentRunStatus.RUNNING] } },
    select: { id: true, agentId: true, taskId: true },
  });

  let canceledRuns = 0;
  for (const run of runsToCancel) {
    await prisma.agentRun.update({
      where: { id: run.id },
      data: { status: AgentRunStatus.CANCELED, endedAt: new Date() },
    });
    canceledRuns++;
    await emitSystemEvent({
      aggregateType: "AgentRun",
      aggregateId: run.id,
      eventType: "AgentRunCanceled",
      payload: {
        runId: run.id,
        agentId: run.agentId,
        taskId: run.taskId,
        reason,
      },
      correlationId,
    });
  }

  const inFlightTasks = await prisma.task.findMany({
    where: { lifecycle: { in: IN_FLIGHT_TASK_LIFECYCLES } },
  });

  let canceledTasks = 0;
  for (const task of inFlightTasks) {
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { lifecycle: TaskLifecycle.CANCELED },
    });
    await syncTaskBoardCard(updated);
    canceledTasks++;
  }

  const pausedAgents = await prisma.agent.updateMany({
    where: { status: { in: ACTIVE_AGENT_STATUSES } },
    data: { status: AgentStatus.PAUSED },
  });

  const stats: SystemHaltStats = {
    pausedProjects,
    canceledRuns,
    drainedJobs,
    pausedAgents: pausedAgents.count,
    canceledTasks,
  };

  await redis.set(HALT_KEY, "1");
  await redis.set(HALT_REASON_KEY, reason);
  await redis.set(HALT_AT_KEY, new Date().toISOString());
  await redis.set(HALT_STATS_KEY, JSON.stringify(stats));

  await emitSystemEvent({
    aggregateType: "System",
    aggregateId: "global",
    eventType: "SystemHalted",
    payload: { reason, ...stats },
    correlationId,
  });

  return { ...stats, alreadyHalted: false };
}

export async function resumeSystem(): Promise<{ resumed: boolean }> {
  const halted = await isSystemHalted();
  if (!halted) {
    return { resumed: false };
  }

  await redis.del(HALT_KEY);
  await redis.del(HALT_REASON_KEY);
  await redis.del(HALT_AT_KEY);

  await emitSystemEvent({
    aggregateType: "System",
    aggregateId: "global",
    eventType: "SystemResumed",
    payload: {},
    correlationId: `resume-${Date.now()}`,
  });

  return { resumed: true };
}
