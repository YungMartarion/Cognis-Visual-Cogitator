import { existsSync } from "fs";
import { rm } from "fs/promises";
import {
  AgentRunStatus,
  AgentStatus,
  ProjectStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";
import { emitSystemEvent } from "@/lib/events/emitter";
import {
  seedGlobalBoard,
  seedProjectAgentBoards,
  seedProjectAgents,
} from "@/lib/constants";
import {
  approveRequest,
  createApprovalRequest,
} from "@/lib/approvals/service";
import { getAgentByRole } from "@/lib/orchestration/agents";
import { planProject } from "@/lib/orchestration/orchestrator";
import { prisma } from "@/lib/prisma";
import { AgentRole } from "@/generated/prisma/client";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { getOrchestrationQueue } from "@/lib/orchestration/queue";
import {
  localPathRepoName,
  validateLocalPath,
  LocalPathError,
} from "@/lib/projects/local-path";
import { projectDocsAbsoluteDir } from "@/lib/projects/slug";
import { clearTelegramSessionsForProject } from "@/lib/telegram/operator-session";

export { LocalPathError };

export type CreateProjectInput = {
  name: string;
  description?: string;
  repoUrl?: string;
  localPath?: string;
};

export async function createProject(input: CreateProjectInput) {
  const project = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: {
        name: input.name,
        description: input.description,
        status: ProjectStatus.DRAFT,
      },
    });

    if (input.localPath) {
      const normalized = validateLocalPath(input.localPath);
      await tx.repo.create({
        data: {
          projectId: created.id,
          name: localPathRepoName(normalized),
          localPath: normalized,
        },
      });
    } else if (input.repoUrl) {
      await tx.repo.create({
        data: {
          projectId: created.id,
          name: new URL(input.repoUrl).pathname.split("/").pop() ?? "repo",
          url: input.repoUrl,
        },
      });
    }

    await seedProjectAgents(tx, created.id);
    await seedGlobalBoard(tx, created.id);
    await seedProjectAgentBoards(tx, created.id);

    return created;
  });

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: project.id,
    eventType: "ProjectCreated",
    payload: {
      name: project.name,
      description: project.description,
      source: "operator",
    },
    correlationId: project.id,
  });

  return project;
}

export async function bootstrapOperatorProject(input: CreateProjectInput) {
  const project = await createProject(input);
  const plan = await planProject(project.id);
  const approval = await createApprovalRequest({ projectId: project.id });
  await approveRequest(approval.id);

  const orchestrator = await getAgentByRole(project.id, AgentRole.ORCHESTRATOR);
  if (!orchestrator) {
    throw new Error("Orchestrator agent missing after project bootstrap");
  }

  const refreshed = await prisma.project.findUniqueOrThrow({
    where: { id: project.id },
  });

  return {
    project: refreshed,
    orchestrator,
    plan,
    approvalId: approval.id,
  };
}

const IN_FLIGHT_TASK_LIFECYCLES: TaskLifecycle[] = [
  TaskLifecycle.QUEUED,
  TaskLifecycle.ASSIGNED,
  TaskLifecycle.IN_PROGRESS,
  TaskLifecycle.IN_REVIEW,
];

const ACTIVE_AGENT_STATUSES: AgentStatus[] = [
  AgentStatus.RUNNING,
  AgentStatus.ASSIGNED,
  AgentStatus.REVIEWING,
];

export type DeleteProjectOptions = {
  removeDocs?: boolean;
};

export type DeleteProjectResult = {
  projectId: string;
  projectName: string;
  removedDocs: boolean;
  clearedTelegramSessions: number;
  canceledTasks: number;
  canceledRuns: number;
  drainedJobs: number;
};

async function drainProjectOrchestrationJobs(projectId: string): Promise<number> {
  const queue = getOrchestrationQueue();
  let removed = 0;

  for (const state of ["waiting", "delayed", "paused", "active"] as const) {
    const jobs = await queue.getJobs([state]);
    for (const job of jobs) {
      if (job.data.projectId !== projectId) continue;

      try {
        if (state === "active") {
          await job.moveToFailed(new Error("Project deleted"), "project-deleted", true);
        } else {
          await job.remove();
        }
        removed++;
      } catch {
        try {
          await job.remove();
          removed++;
        } catch {
          // Job may finish concurrently.
        }
      }
    }
  }

  return removed;
}

async function cancelProjectOrchestration(projectId: string): Promise<{
  canceledTasks: number;
  canceledRuns: number;
  drainedJobs: number;
}> {
  const drainedJobs = await drainProjectOrchestrationJobs(projectId);

  const runsToCancel = await prisma.agentRun.findMany({
    where: {
      status: { in: [AgentRunStatus.QUEUED, AgentRunStatus.RUNNING] },
      agent: { projectId },
    },
    select: { id: true, agentId: true, taskId: true },
  });

  let canceledRuns = 0;
  for (const run of runsToCancel) {
    await prisma.agentRun.update({
      where: { id: run.id },
      data: { status: AgentRunStatus.CANCELED, endedAt: new Date() },
    });
    canceledRuns++;
  }

  const inFlightTasks = await prisma.task.findMany({
    where: {
      projectId,
      lifecycle: { in: IN_FLIGHT_TASK_LIFECYCLES },
    },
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

  await prisma.agent.updateMany({
    where: {
      projectId,
      status: { in: ACTIVE_AGENT_STATUSES },
    },
    data: { status: AgentStatus.PAUSED },
  });

  return { canceledTasks, canceledRuns, drainedJobs };
}

export async function deleteProject(
  projectId: string,
  options: DeleteProjectOptions = {},
): Promise<DeleteProjectResult> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    throw new Error("Project not found");
  }

  const orchestration = await cancelProjectOrchestration(projectId);
  const clearedTelegramSessions =
    await clearTelegramSessionsForProject(projectId);

  let removedDocs = false;
  if (options.removeDocs) {
    const docsDir = projectDocsAbsoluteDir(project.name);
    if (existsSync(docsDir)) {
      await rm(docsDir, { recursive: true, force: true });
      removedDocs = true;
    }
  }

  await prisma.project.delete({ where: { id: projectId } });

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: projectId,
    eventType: "ProjectDeleted",
    payload: {
      projectId,
      name: project.name,
      removeDocs: options.removeDocs ?? false,
      removedDocs,
      ...orchestration,
      clearedTelegramSessions,
    },
    correlationId: projectId,
  });

  return {
    projectId,
    projectName: project.name,
    removedDocs,
    clearedTelegramSessions,
    ...orchestration,
  };
}

export async function upsertProjectLocalPath(
  projectId: string,
  rawLocalPath: string,
): Promise<{ localPath: string; repoId: string }> {
  const normalized = validateLocalPath(rawLocalPath);

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { repos: { take: 1, orderBy: { createdAt: "asc" } } },
  });
  if (!project) {
    throw new Error("Project not found");
  }

  const existing = project.repos[0];
  const repo = existing
    ? await prisma.repo.update({
        where: { id: existing.id },
        data: {
          localPath: normalized,
          name: localPathRepoName(normalized),
        },
      })
    : await prisma.repo.create({
        data: {
          projectId,
          name: localPathRepoName(normalized),
          localPath: normalized,
        },
      });

  return { localPath: normalized, repoId: repo.id };
}

export function formatProjectBootstrapSummary(result: {
  project: { id: string; name: string; status: ProjectStatus };
  plan: { epicCount: number; taskCount: number; dependencyCount: number };
  localPath?: string;
}): string {
  const lines = [
    "Новый проект:",
    `«${result.project.name}» — ${result.project.status}`,
    `План: ${result.plan.epicCount} epics, ${result.plan.taskCount} задач, ${result.plan.dependencyCount} зависимостей`,
    `ID: ${result.project.id.slice(0, 8)}…`,
  ];
  if (result.localPath) {
    lines.splice(2, 0, `Workspace: ${result.localPath}`);
  }
  return lines.join("\n");
}
