import { Queue, Worker, type Job } from "bullmq";
import { getRedisConnection } from "@/lib/redis";

export const QUEUE_NAMES = {
  ORCHESTRATION: "orchestration",
  PROJECTIONS: "projections",
} as const;

export type OrchestrationJobName =
  | "plan-project"
  | "queue-wave"
  | "assign-agent"
  | "run-agent"
  | "request-review";

export type ProjectionJobName =
  | "project-metrics"
  | "agent-metrics"
  | "board-sync";

export interface OrchestrationJobData {
  projectId: string;
  taskId?: string;
  agentId?: string;
  waveId?: string;
  correlationId?: string;
  spawnSubagent?: boolean;
}

export interface ProjectionJobData {
  eventId: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
}

let orchestrationQueue: Queue<OrchestrationJobData> | null = null;
let projectionQueue: Queue<ProjectionJobData> | null = null;

export function getOrchestrationQueue() {
  if (!orchestrationQueue) {
    orchestrationQueue = new Queue<OrchestrationJobData>(
      QUEUE_NAMES.ORCHESTRATION,
      { connection: getRedisConnection() },
    );
  }
  return orchestrationQueue;
}

export function getProjectionQueue() {
  if (!projectionQueue) {
    projectionQueue = new Queue<ProjectionJobData>(QUEUE_NAMES.PROJECTIONS, {
      connection: getRedisConnection(),
    });
  }
  return projectionQueue;
}

export async function enqueueProjection(job: ProjectionJobData) {
  await getProjectionQueue().add("project-event", job, {
    removeOnComplete: 100,
    removeOnFail: 200,
  });
}

export async function enqueueOrchestration(
  name: OrchestrationJobName,
  data: OrchestrationJobData,
) {
  const { assertOrchestrationAllowed } = await import("@/lib/orchestration/halt");
  await assertOrchestrationAllowed();

  await getOrchestrationQueue().add(name, data, {
    removeOnComplete: 100,
    removeOnFail: 200,
  });
}

export function createProjectionWorker(
  handler: (job: Job<ProjectionJobData>) => Promise<void>,
) {
  return new Worker<ProjectionJobData>(
    QUEUE_NAMES.PROJECTIONS,
    handler,
    { connection: getRedisConnection() },
  );
}

export function createOrchestrationWorker(
  handler: (job: Job<OrchestrationJobData>) => Promise<void>,
) {
  const concurrency = Number(process.env.ORCHESTRATION_CONCURRENCY ?? 4);
  return new Worker<OrchestrationJobData>(
    QUEUE_NAMES.ORCHESTRATION,
    handler,
    { connection: getRedisConnection(), concurrency },
  );
}
