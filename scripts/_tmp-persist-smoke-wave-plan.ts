import "dotenv/config";
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "../src/lib/prisma";
import { emitSystemEvent } from "../src/lib/events/emitter";
import { getProjectDiscoveryStatus } from "../src/lib/projects/discovery";
import { ArtifactType, MemoryScope } from "../src/generated/prisma/client";

const PROJECT_ID = "cmqy50uxd0003vn4csgmr1rpn";
const TASK_ID = "cmqy50vot006wvn4cozmprfn8";
const ORCHESTRATOR_AGENT_ID = "cmqy50uxn0007vn4catv9mp4k";
const PLAN_REL = "docs/projects/smoke-1782672238921/wave-plan.md";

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
      title: "Wave plan — Smoke 1782672238921",
      content,
    },
  });

  await prisma.memoryEntry.create({
    data: {
      projectId: PROJECT_ID,
      agentId: ORCHESTRATOR_AGENT_ID,
      scope: MemoryScope.WORKSPACE,
      key: "wave-plan:smoke-1782672238921",
      content:
        "Wave plan submitted. 4 waves (Tier A bootstrap → discovery → implementation → quality). Role routing aligned with buildDefaultPlan DAG. Awaits Architect package for G2 ready.",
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
