import "dotenv/config";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { prisma } from "../src/lib/prisma";
import { emitSystemEvent } from "../src/lib/events/emitter";
import { getProjectDiscoveryStatus } from "../src/lib/projects/discovery";
import { requestReview } from "../src/lib/orchestration/orchestrator";
import { ArtifactType, MemoryScope } from "../src/generated/prisma/client";

const PROJECT_ID = "cmqy5isc000akvn4cav33svck";
const TASK_ID = "cmqy5it3w00hjvn4cfau5p6de";
const ARCHITECT_AGENT_ID = "cmqy5isc900asvn4cma4m6v3z";
const DOCS_ROOT = "docs/projects/smoke-1782673075284";

async function main() {
  const archPath = join(process.cwd(), DOCS_ROOT, "architecture.md");
  const tbPath = join(process.cwd(), DOCS_ROOT, "task-breakdown.md");
  const archContent = readFileSync(archPath, "utf-8");
  const tbContent = readFileSync(tbPath, "utf-8");

  const adrDir = join(process.cwd(), DOCS_ROOT, "adrs");
  const adrFiles = readdirSync(adrDir).filter((f) => f.endsWith(".md"));

  const run = await prisma.agentRun.findFirst({
    where: { taskId: TASK_ID, agentId: ARCHITECT_AGENT_ID },
    orderBy: { startedAt: "desc" },
  });

  const archArtifact = await prisma.artifact.create({
    data: {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      agentId: ARCHITECT_AGENT_ID,
      runId: run?.id,
      type: ArtifactType.SPEC,
      title: "Architecture — Smoke 1782673075284",
      content: archContent,
    },
  });

  const tbArtifact = await prisma.artifact.create({
    data: {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      agentId: ARCHITECT_AGENT_ID,
      runId: run?.id,
      type: ArtifactType.SPEC,
      title: "Task breakdown — Smoke 1782673075284",
      content: tbContent,
    },
  });

  for (const fileName of adrFiles) {
    const content = readFileSync(join(adrDir, fileName), "utf-8");
    await prisma.artifact.create({
      data: {
        projectId: PROJECT_ID,
        taskId: TASK_ID,
        agentId: ARCHITECT_AGENT_ID,
        runId: run?.id,
        type: ArtifactType.ADR,
        title: fileName.replace(/\.md$/i, ""),
        content,
      },
    });
  }

  await prisma.memoryEntry.create({
    data: {
      projectId: PROJECT_ID,
      agentId: ARCHITECT_AGENT_ID,
      scope: MemoryScope.WORKSPACE,
      key: "architecture:smoke-1782673075284",
      content:
        "G2 package submitted: architecture.md, task-breakdown.md, 3 ADRs. Tier A+B scope; disk-first gates per ADR-003. Awaits operator G1 then G2 approval.",
    },
  });

  await emitSystemEvent({
    aggregateType: "Artifact",
    aggregateId: archArtifact.id,
    eventType: "ArtifactProduced",
    payload: {
      artifactId: archArtifact.id,
      taskId: TASK_ID,
      agentId: ARCHITECT_AGENT_ID,
      type: "SPEC",
      title: archArtifact.title,
    },
    correlationId: PROJECT_ID,
  });

  const discovery = await getProjectDiscoveryStatus(PROJECT_ID);

  await requestReview({
    projectId: PROJECT_ID,
    taskId: TASK_ID,
    agentId: ARCHITECT_AGENT_ID,
    correlationId: PROJECT_ID,
  });

  const task = await prisma.task.findUnique({ where: { id: TASK_ID } });

  console.log(
    JSON.stringify(
      {
        artifacts: {
          architecture: archArtifact.id,
          taskBreakdown: tbArtifact.id,
          adrCount: adrFiles.length,
        },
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
        status: "g2_package_submitted",
      },
      null,
      2,
    ),
  );
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
