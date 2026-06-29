import "dotenv/config";
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "../src/lib/prisma";
import { emitSystemEvent } from "../src/lib/events/emitter";
import { getProjectDiscoveryStatus } from "../src/lib/projects/discovery";
import { ArtifactType, MemoryScope } from "../src/generated/prisma/client";

const PROJECT_ID = "cmqy50uxd0003vn4csgmr1rpn";
const TASK_ID = "cmqy50vo1006qvn4ctcedzt0m";
const PM_AGENT_ID = "cmqy50uxn0009vn4c6g5bfjcm";
const BRIEF_REL = "docs/projects/smoke-1782672238921/requirements-brief.md";

async function main() {
  const briefPath = join(process.cwd(), BRIEF_REL);
  const content = readFileSync(briefPath, "utf-8");

  const run = await prisma.agentRun.findFirst({
    where: { taskId: TASK_ID, agentId: PM_AGENT_ID },
    orderBy: { startedAt: "desc" },
  });

  const artifact = await prisma.artifact.create({
    data: {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      agentId: PM_AGENT_ID,
      runId: run?.id,
      type: ArtifactType.SPEC,
      title: "Requirements brief — Smoke 1782672238921",
      content,
    },
  });

  await prisma.memoryEntry.create({
    data: {
      projectId: PROJECT_ID,
      agentId: PM_AGENT_ID,
      scope: MemoryScope.WORKSPACE,
      key: "requirements:smoke-1782672238921",
      content:
        "Requirements brief submitted. Tier A+B scope for MVP smoke validation; G1 ready for operator approval.",
    },
  });

  await emitSystemEvent({
    aggregateType: "Artifact",
    aggregateId: artifact.id,
    eventType: "ArtifactProduced",
    payload: {
      artifactId: artifact.id,
      taskId: TASK_ID,
      agentId: PM_AGENT_ID,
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
          g1State: discovery?.gates.g1.state,
          docsRoot: discovery?.docsRoot,
        },
        status: "awaiting_operator_approval",
      },
      null,
      2,
    ),
  );
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
