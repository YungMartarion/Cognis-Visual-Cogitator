import { emitSystemEvent } from "@/lib/events/emitter";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { enqueueOrchestration } from "@/lib/orchestration/queue";
import { prisma } from "@/lib/prisma";
import {
  ExecutionMode,
  ProjectStatus,
  TaskLifecycle,
} from "@/generated/prisma/client";

export async function queueWave(
  projectId: string,
  options: {
    executionMode?: ExecutionMode;
    correlationId?: string;
    causationId?: string;
    source?: string;
  } = {},
) {
  const { assertOrchestrationAllowed } = await import("@/lib/orchestration/halt");
  await assertOrchestrationAllowed();

  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
  });

  if (project.status !== ProjectStatus.ACTIVE) {
    throw new Error("Project must be ACTIVE to queue a wave");
  }

  const executionMode = options.executionMode ?? ExecutionMode.DAG;
  const waveId = `wave-${Date.now()}`;

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: projectId,
    eventType: "WaveQueued",
    payload: {
      projectId,
      waveId,
      executionMode,
      ...(options.source ? { source: options.source } : {}),
    },
    correlationId: options.correlationId ?? projectId,
    causationId: options.causationId,
  });

  const runnable = await getRunnableTasks(projectId, executionMode);

  for (const task of runnable) {
    const updated = await prisma.task.update({
      where: { id: task.id },
      data: { lifecycle: TaskLifecycle.QUEUED },
    });
    await syncTaskBoardCard(updated);

    await enqueueOrchestration("assign-agent", {
      projectId,
      taskId: task.id,
      agentId: task.ownerAgentId ?? undefined,
      waveId,
      correlationId: options.correlationId ?? projectId,
    });
  }

  return { waveId, queuedCount: runnable.length, executionMode };
}

async function getRunnableTasks(
  projectId: string,
  mode: ExecutionMode,
) {
  const tasks = await prisma.task.findMany({
    where: {
      projectId,
      lifecycle: { in: [TaskLifecycle.APPROVED, TaskLifecycle.QUEUED] },
    },
    include: {
      dependencies: { include: { blockingTask: true } },
    },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
  });

  const doneIds = new Set(
    (
      await prisma.task.findMany({
        where: { projectId, lifecycle: TaskLifecycle.DONE },
        select: { id: true },
      })
    ).map((t) => t.id),
  );

  const runnable = tasks.filter((task) => {
    return task.dependencies.every(
      (dep) =>
        dep.blockingTask.lifecycle === TaskLifecycle.DONE ||
        doneIds.has(dep.blockingTaskId),
    );
  });

  if (mode === ExecutionMode.SEQUENTIAL) {
    return runnable.slice(0, 1);
  }

  if (mode === ExecutionMode.PARALLEL) {
    return runnable;
  }

  // DAG and MIXED: queue all tasks with satisfied dependencies
  if (mode === ExecutionMode.MIXED) {
    const parallel = runnable.filter((t) => t.dependencies.length === 0);
    return parallel.length > 0 ? parallel : runnable.slice(0, 1);
  }

  return runnable;
}
