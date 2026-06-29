import {
  createOrchestrationWorker,
  type OrchestrationJobData,
  type OrchestrationJobName,
} from "@/lib/orchestration/queue";
import { isSystemHalted } from "@/lib/orchestration/halt";
import {
  assignAgent,
  planProject,
  requestReview,
  runAgent,
} from "@/lib/orchestration/orchestrator";
import { queueWave } from "@/lib/orchestration/wave";
import type { Job } from "bullmq";

async function handleOrchestrationJob(job: Job<OrchestrationJobData>) {
  if (await isSystemHalted()) {
    console.log(`[orchestration] skipped job ${job.name}/${job.id} — system halted`);
    return;
  }

  const name = job.name as OrchestrationJobName;
  const { projectId, taskId, agentId, waveId, correlationId } = job.data;

  switch (name) {
    case "plan-project":
      await planProject(projectId);
      break;
    case "queue-wave":
      await queueWave(projectId, { correlationId });
      break;
    case "assign-agent":
      if (!taskId) throw new Error("assign-agent requires taskId");
      await assignAgent({ projectId, taskId, agentId, waveId, correlationId });
      break;
    case "run-agent":
      if (!taskId || !agentId) throw new Error("run-agent requires taskId and agentId");
      await runAgent({
        projectId,
        taskId,
        agentId,
        waveId,
        correlationId,
        spawnSubagent: job.data.spawnSubagent,
      });
      break;
    case "request-review":
      if (!taskId || !agentId) {
        throw new Error("request-review requires taskId and agentId");
      }
      await requestReview({ projectId, taskId, agentId, waveId, correlationId });
      break;
    default:
      throw new Error(`Unknown orchestration job: ${name}`);
  }
}

export function startOrchestrationWorker() {
  const worker = createOrchestrationWorker(handleOrchestrationJob);

  worker.on("failed", (job, err) => {
    console.error(`[orchestration] job ${job?.name}/${job?.id} failed:`, err);
  });

  console.log("[worker] orchestration worker started");
  return worker;
}
