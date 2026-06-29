import "dotenv/config";
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "../src/lib/prisma";
import { emitSystemEvent } from "../src/lib/events/emitter";
import { getProjectDiscoveryStatus } from "../src/lib/projects/discovery";
import { requestReview } from "../src/lib/orchestration/orchestrator";
import { ArtifactType, MemoryScope } from "../src/generated/prisma/client";

const PROJECT_ID = "cmqy5isc000akvn4cav33svck";
const TASK_ID = "cmqy5isug00hdvn4c7y36k5i9";
const ORCHESTRATOR_AGENT_ID = "cmqy5isc800aovn4chfwggiy6";
const PLAN_REL = "docs/projects/smoke-1782673075284/wave-plan.md";

async function main() {
  const planPath = join(process.cwd(), PLAN_REL);
  const content = readFileSync(planPath, "utf-8");

  const run = await prisma.agentRun.findFirst({
    where: { taskId: TASK_ID, agentId: ORCHESTRATOR_AGENT_ID },
    orderBy: { startedAt: "desc" },
  });

  const artifact = await prisma.artifact.create({
    data: {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      agentId: ORCHESTRATOR_AGENT_ID,
      runId: run?.id,
      type: ArtifactType.SPEC,
      title: "Wave plan — Smoke 1782673075284",
      content,
    },
  });

  await prisma.memoryEntry.create({
    data: {
      projectId: PROJECT_ID,
      agentId: ORCHESTRATOR_AGENT_ID,
      scope: MemoryScope.WORKSPACE,
      key: "wave-plan:smoke-1782673075284",
      content:
        "Wave plan submitted. 5 waves (W0 preconditions → W1 smoke E2E → W2 discovery → W3 observability → W4 validation). Role routing aligned with buildDefaultPlan DAG. Awaits Architect package for G2 ready.",
    },
  });

  await emitSystemEvent({
    aggregateType: "Artifact",
    aggregateId: artifact.id,
    eventType: "ArtifactProduced",
    payload: {
      artifactId: artifact.id,
      taskId: TASK_ID,
      agentId: ORCHESTRATOR_AGENT_ID,
      type: "SPEC",
      title: artifact.title,
    },
    correlationId: PROJECT_ID,
  });

  const discovery = await getProjectDiscoveryStatus(PROJECT_ID);

  await requestReview({
    projectId: PROJECT_ID,
    taskId: TASK_ID,
    agentId: ORCHESTRATOR_AGENT_ID,
    correlationId: PROJECT_ID,
  });

  const task = await prisma.task.findUnique({ where: { id: TASK_ID } });

  console.log(
    JSON.stringify(
      {
        artifactId: artifact.id,
        title: artifact.title,
        bytes: content.length,
        discovery: {
          canApproveG1: discovery?.canApproveG1,
          canApproveG2: discovery?.canApproveG2,
          g1State: discovery?.gates.g1.state,
          g2State: discovery?.gates.g2.state,
          g2DocsOnDisk: discovery?.gates.g2.documents.map((d) => ({
            path: d.relativePath,
            exists: d.existsOnDisk,
          })),
        },
        taskLifecycle: task?.lifecycle,
        status: "wave_plan_submitted",
      },
      null,
      2,
    ),
  );
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
