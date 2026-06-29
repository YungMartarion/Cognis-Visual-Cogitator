import "dotenv/config";
import { readFileSync } from "fs";
import { join } from "path";
import { prisma } from "../src/lib/prisma";
import { emitSystemEvent } from "../src/lib/events/emitter";
import { getProjectDiscoveryStatus } from "../src/lib/projects/discovery";
import { requestReview } from "../src/lib/orchestration/orchestrator";
import { ArtifactType, MemoryScope } from "../src/generated/prisma/client";

const PROJECT_ID = "cmqy5isc000akvn4cav33svck";
const TASK_ID = "cmqy5ismx00h7vn4chneeh2yg";
const PM_AGENT_ID = "cmqy5isc800aqvn4cpusb6oso";
const BRIEF_REL = "docs/projects/smoke-1782673075284/requirements-brief.md";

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
      title: "Requirements brief — Smoke 1782673075284",
      content,
    },
  });

  await prisma.memoryEntry.create({
    data: {
      projectId: PROJECT_ID,
      agentId: PM_AGENT_ID,
      scope: MemoryScope.WORKSPACE,
      key: "requirements:smoke-1782673075284",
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

  await requestReview({
    projectId: PROJECT_ID,
    taskId: TASK_ID,
    agentId: PM_AGENT_ID,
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
          g1State: discovery?.gates.g1.state,
          docsRoot: discovery?.docsRoot,
        },
        taskLifecycle: task?.lifecycle,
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
