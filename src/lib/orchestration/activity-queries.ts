import {
  AgentRunStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

const IN_FLIGHT_TASK_LIFECYCLES: TaskLifecycle[] = [
  TaskLifecycle.QUEUED,
  TaskLifecycle.ASSIGNED,
  TaskLifecycle.IN_PROGRESS,
  TaskLifecycle.IN_REVIEW,
];

const ACTIVE_RUN_STATUSES: AgentRunStatus[] = [
  AgentRunStatus.QUEUED,
  AgentRunStatus.RUNNING,
];

export type ProjectActivityTask = {
  id: string;
  title: string;
  lifecycle: TaskLifecycle;
  updatedAt: string;
  owner: {
    id: string;
    displayName: string;
    role: string;
    status: string;
  } | null;
};

export type ProjectActivityRun = {
  id: string;
  status: AgentRunStatus;
  startedAt: string | null;
  agent: {
    id: string;
    displayName: string;
    role: string;
  };
  task: {
    id: string;
    title: string;
  } | null;
};

export async function getProjectOrchestratorActivity(projectId: string) {
  const [tasks, runs] = await Promise.all([
    prisma.task.findMany({
      where: {
        projectId,
        lifecycle: { in: IN_FLIGHT_TASK_LIFECYCLES },
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 24,
      select: {
        id: true,
        title: true,
        lifecycle: true,
        updatedAt: true,
        ownerAgent: {
          select: {
            id: true,
            displayName: true,
            role: true,
            status: true,
          },
        },
      },
    }),
    prisma.agentRun.findMany({
      where: {
        agent: { projectId },
        status: { in: ACTIVE_RUN_STATUSES },
      },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: {
        id: true,
        status: true,
        startedAt: true,
        agent: {
          select: {
            id: true,
            displayName: true,
            role: true,
          },
        },
        task: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    }),
  ]);

  return {
    tasks: tasks.map(
      (t): ProjectActivityTask => ({
        id: t.id,
        title: t.title,
        lifecycle: t.lifecycle,
        updatedAt: t.updatedAt.toISOString(),
        owner: t.ownerAgent,
      }),
    ),
    runs: runs.map(
      (r): ProjectActivityRun => ({
        id: r.id,
        status: r.status,
        startedAt: r.startedAt?.toISOString() ?? null,
        agent: r.agent,
        task: r.task,
      }),
    ),
  };
}
