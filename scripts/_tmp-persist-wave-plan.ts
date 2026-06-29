import "dotenv/config";
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "../src/lib/prisma";
import { emitSystemEvent } from "../src/lib/events/emitter";
import { ArtifactType, MemoryScope } from "../src/generated/prisma/client";

const PROJECT_ID = "cmqy0t3fp0001vntkhsmwdwps";
const TASK_ID = "cmqy0t3kn006svntk4wvldji4";
const ORCHESTRATOR_AGENT_ID = "cmqy0t3ft0003vntk3feix788";

async function main() {
  const planPath = join(
    process.cwd(),
    "docs/projects/operator-project-2026-06-28/wave-plan.md",
  );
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
      title: "Wave plan — Operator Project 2026-06-28",
      content,
    },
  });

  await prisma.memoryEntry.create({
    data: {
      projectId: PROJECT_ID,
      agentId: ORCHESTRATOR_AGENT_ID,
      scope: MemoryScope.WORKSPACE,
      key: "wave-plan:operator-project-2026-06-28",
      content:
        "Wave plan v3 submitted. 5 waves, 12 tasks, DAG mode. Tier A+B through Wave 3; ADR-006 partial Wave 2 landing noted. Awaits G1/G2.",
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

  console.log(
    JSON.stringify(
      {
        artifactId: artifact.id,
        title: artifact.title,
        bytes: content.length,
        status: "submitted_v3_awaits_g1_g2",
      },
      null,
      2,
    ),
  );
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
