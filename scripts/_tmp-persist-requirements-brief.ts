import "dotenv/config";
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "../src/lib/prisma";
import { emitSystemEvent } from "../src/lib/events/emitter";
import { ArtifactType, MemoryScope } from "../src/generated/prisma/client";

const PROJECT_ID = "cmqy0t3fp0001vntkhsmwdwps";
const TASK_ID = "cmqy0t3jo006mvntk398f1wya";
const PM_AGENT_ID = "cmqy0t3ft0005vntk6vpjzq7q";

async function main() {
  const briefPath = join(
    process.cwd(),
    "docs/projects/operator-project-2026-06-28/requirements-brief.md",
  );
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
      title: "Requirements brief v2 — Operator Project 2026-06-28",
      content,
    },
  });

  await prisma.memoryEntry.create({
    data: {
      projectId: PROJECT_ID,
      agentId: PM_AGENT_ID,
      scope: MemoryScope.WORKSPACE,
      key: "requirements:operator-project-2026-06-28",
      content:
        "Requirements brief v2 submitted. Tier A+B ready for G1 approval; Tier C deferred until operator answers brief §8 or states defer Tier C.",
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

  console.log(
    JSON.stringify(
      {
        artifactId: artifact.id,
        title: artifact.title,
        bytes: content.length,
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
