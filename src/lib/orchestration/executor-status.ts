import { prisma } from "@/lib/prisma";
import { getCursorIntegrationStatus } from "./cursor-config";
import type { ExecutorSource } from "./agent-executor";

export interface ExecutorStatusSummary {
  configured: boolean;
  mode: "cursor-sdk" | "simulated";
  runtime: string;
  model: string;
  lastRun: {
    source: ExecutorSource;
    agentName: string;
    taskTitle: string | null;
    endedAt: string;
  } | null;
}

function inferSourceFromLog(log: string | null | undefined): ExecutorSource {
  if (log?.includes("Cursor SDK")) return "cursor-sdk";
  return "simulated";
}

export async function getExecutorStatusSummary(): Promise<ExecutorStatusSummary> {
  const cursor = getCursorIntegrationStatus();

  const lastRun = await prisma.agentRun.findFirst({
    where: { endedAt: { not: null } },
    orderBy: { endedAt: "desc" },
    select: {
      executorSource: true,
      log: true,
      endedAt: true,
      agent: { select: { displayName: true } },
      task: { select: { title: true } },
    },
  });

  return {
    configured: cursor.configured,
    mode: cursor.mode,
    runtime: cursor.runtime,
    model: cursor.model,
    lastRun: lastRun?.endedAt
      ? {
          source:
            (lastRun.executorSource as ExecutorSource | null) ??
            inferSourceFromLog(lastRun.log),
          agentName: lastRun.agent.displayName,
          taskTitle: lastRun.task?.title ?? null,
          endedAt: lastRun.endedAt.toISOString(),
        }
      : null,
  };
}
