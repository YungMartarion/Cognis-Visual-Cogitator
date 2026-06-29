import { prisma } from "@/lib/prisma";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { createProjectionWorker } from "@/lib/orchestration/queue";
import { persistMetricSnapshot } from "@/lib/metrics/compute";
import { publishRealtime } from "@/lib/realtime/socket";
import { notifyFromEvent } from "@/lib/telegram/bot";
import { TELEGRAM_NOTIFY_EVENT_TYPES } from "@/lib/telegram/notify-events";
import {
  evaluateAndUnlockAchievements,
  resolveAgentIdFromEvent,
} from "@/lib/achievements/service";

const BOARD_SYNC_EVENTS = new Set([
  "ProjectPlanned",
  "AgentAssigned",
  "AgentStarted",
  "TaskCompleted",
  "TaskFailed",
  "ReviewPassed",
  "ReviewRejected",
]);

const METRICS_EVENTS = new Set([
  "AgentStarted",
  "AgentAssigned",
  "TaskCompleted",
  "TaskFailed",
  "ReviewPassed",
  "ReviewRejected",
  "ProjectCompleted",
  "ApprovalGranted",
]);

const ACHIEVEMENT_EVENTS = new Set([
  "TaskCompleted",
  "TaskFailed",
  "ReviewPassed",
  "ReviewRejected",
  "AgentStarted",
]);

const NOTIFY_EVENTS = TELEGRAM_NOTIFY_EVENT_TYPES;

async function handleProjection(
  eventType: string,
  aggregateType: string,
  aggregateId: string,
  payload: Record<string, unknown> = {},
  eventId?: string,
) {
  console.log(
    `[projection] ${eventType} on ${aggregateType}:${aggregateId}`,
  );

  await publishRealtime({
    type: "event",
    payload: { eventType, aggregateType, aggregateId },
  });

  if (BOARD_SYNC_EVENTS.has(eventType)) {
    if (aggregateType === "Task") {
      const task = await prisma.task.findUnique({ where: { id: aggregateId } });
      if (task) {
        await syncTaskBoardCard(task);
        await publishRealtime({
          type: "board",
          payload: { projectId: task.projectId, taskId: task.id },
        });
      }
    }

    if (eventType === "ProjectPlanned" && aggregateType === "Project") {
      const tasks = await prisma.task.findMany({
        where: { projectId: aggregateId },
      });
      for (const task of tasks) {
        await syncTaskBoardCard(task);
      }
      await publishRealtime({
        type: "board",
        payload: { projectId: aggregateId },
      });
    }
  }

  if (METRICS_EVENTS.has(eventType)) {
    if (aggregateType === "Task" || eventType.startsWith("Task")) {
      const task = await prisma.task.findUnique({
        where: { id: aggregateId },
        select: { projectId: true, ownerAgentId: true },
      });
      if (task) {
        await persistMetricSnapshot({ scope: "project", projectId: task.projectId });
        if (task.ownerAgentId) {
          await persistMetricSnapshot({
            scope: "agent",
            agentId: task.ownerAgentId,
            projectId: task.projectId,
          });
          await publishRealtime({
            type: "metrics",
            payload: { scope: "agent", id: task.ownerAgentId },
          });
        }
      }
    }

    if (aggregateType === "Project") {
      await persistMetricSnapshot({ scope: "project", projectId: aggregateId });
      await publishRealtime({
        type: "metrics",
        payload: { scope: "project", id: aggregateId },
      });
    }

    if (aggregateType === "AgentRun") {
      const run = await prisma.agentRun.findUnique({
        where: { id: aggregateId },
        select: { agentId: true, task: { select: { projectId: true } } },
      });
      if (run?.agentId) {
        await persistMetricSnapshot({
          scope: "agent",
          agentId: run.agentId,
          projectId: run.task?.projectId,
        });
      }
    }
  }

  if (NOTIFY_EVENTS.has(eventType)) {
    await notifyFromEvent(eventType, payload).catch((err) => {
      console.warn("[projection] telegram notify failed:", err);
    });
  }

  if (ACHIEVEMENT_EVENTS.has(eventType)) {
    const agentId = await resolveAgentIdFromEvent(
      aggregateType,
      aggregateId,
      payload,
    );
    if (agentId) {
      await evaluateAndUnlockAchievements(agentId, eventId).catch((err) => {
        console.warn("[projection] achievement evaluation failed:", err);
      });
    }
  }
}

export function startProjectionWorker() {
  const worker = createProjectionWorker(async (job) => {
    const { eventType, aggregateType, aggregateId } = job.data;
    const event = await prisma.event.findUnique({
      where: { id: job.data.eventId },
      select: { payload: true },
    });
    const payload = (event?.payload ?? {}) as Record<string, unknown>;
    await handleProjection(eventType, aggregateType, aggregateId, payload, job.data.eventId);
  });

  worker.on("failed", (job, err) => {
    console.error(`[projection] job ${job?.id} failed:`, err);
  });

  console.log("[worker] projection worker started");
  return worker;
}
