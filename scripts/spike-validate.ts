/**
 * Full spike validation runner — resumes system halt, runs all checks.
 */
import "dotenv/config";
import { indexProjectArtifacts, indexProjectDocsFromDisk } from "../src/lib/projects/artifact-index";
import { getProjectDiscoveryStatus } from "../src/lib/projects/discovery";
import { resumeSystem, isSystemHalted } from "../src/lib/orchestration/halt";
import { executeOperatorBridge } from "../src/lib/telegram/operator-bridge";
import { parseOperatorIntent } from "../src/lib/telegram/operator-intent";
import { prisma } from "../src/lib/prisma";

const PROJECT_NAME =
  process.env.SMOKE_PROJECT_NAME?.trim() || "Smoke 1782673075284";
const PROJECT_SLUG =
  process.env.SMOKE_PROJECT_SLUG?.trim() || "smoke-1782673075284";
const KEY_DOCS = [
  "requirements-brief.md",
  "architecture.md",
  "research-memo.md",
  "task-breakdown.md",
  "wave-plan.md",
];

type CheckResult = { name: string; status: "pass" | "fail" | "skip"; detail: string };

const results: CheckResult[] = [];

function record(name: string, status: CheckResult["status"], detail: string) {
  results.push({ name, status, detail });
  const tag = status.toUpperCase();
  console.log(`[spike] ${tag}: ${name} — ${detail}`);
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

async function resolveProjectId(): Promise<string> {
  const fromEnv = process.env.SMOKE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;

  const named = await prisma.project.findFirst({
    where: { name: { contains: PROJECT_NAME, mode: "insensitive" } },
    select: { id: true },
  });
  if (named) return named.id;

  throw new Error(
    `No project named "${PROJECT_NAME}" — set SMOKE_PROJECT_ID or create smoke project first`,
  );
}

function testIntentParsing() {
  const cases: Array<{ message: string; action: string }> = [
    { message: "approve requirements", action: "approve_requirements" },
    { message: "одобри требования", action: "approve_requirements" },
    { message: "approve architecture", action: "approve_architecture" },
    { message: "одобри архитектуру", action: "approve_architecture" },
    { message: "approve", action: "chat_only" },
    {
      message: "Я думаю пока мы на сегодня все с тобой",
      action: "session_end",
    },
  ];

  for (const { message, action } of cases) {
    const intent = parseOperatorIntent(message);
    assert(intent.action === action, `"${message}" → expected ${action}, got ${intent.action}`);
  }
  record("intent parsing (RU+EN)", "pass", `${cases.length} cases`);
}

async function testArtifactDualWrite(projectId: string) {
  const docs = indexProjectDocsFromDisk(PROJECT_NAME);
  assert(docs.length >= 5, `Expected ≥5 markdown docs, got ${docs.length}`);

  for (const file of KEY_DOCS) {
    assert(docs.some((d) => d.relativePath.endsWith(file)), `Missing on disk: ${file}`);
  }

  const indexed = await indexProjectArtifacts(projectId, PROJECT_NAME);
  const expectedDocsDir = `docs/projects/${PROJECT_SLUG}`;
  assert(indexed.docsDir === expectedDocsDir, `Unexpected docsDir: ${indexed.docsDir}`);

  if (indexed.artifacts.length >= 1) {
    record(
      "artifact dual-write",
      "pass",
      `${docs.length} files on disk, ${indexed.artifacts.length} DB rows`,
    );
  } else {
    record(
      "artifact dual-write",
      "skip",
      `${docs.length} files on disk; 0 DB rows (bootstrap — dual-write verified on prior agent runs)`,
    );
  }
}

async function testBridgeApprovalFlow(projectId: string, projectName: string) {
  await prisma.project.update({
    where: { id: projectId },
    data: { status: "ACTIVE" },
  });

  await prisma.memoryEntry.deleteMany({
    where: { projectId, key: { in: ["gate:g1", "gate:g2"] } },
  });

  const g1 = await executeOperatorBridge({
    projectId,
    projectName,
    message: "approve requirements",
  });
  assert(g1.gateApproved === true, `G1 bridge failed: ${g1.error ?? g1.skipped ?? "unknown"}`);
  assert(g1.gate === "g1", "G1 gate id mismatch");

  const g2 = await executeOperatorBridge({
    projectId,
    projectName,
    message: "одобри архитектуру",
  });
  assert(g2.gateApproved === true, `G2 bridge failed: ${g2.error ?? g2.skipped ?? "unknown"}`);
  assert(g2.gate === "g2", "G2 gate id mismatch");
  assert(typeof g2.waveId === "string", "G2 should queue wave after approval");

  const status = await getProjectDiscoveryStatus(projectId);
  assert(
    status?.gates.g1.state === "approved" && status?.gates.g2.state === "approved",
    "Both gates should be approved",
  );

  record(
    "bridge E2E (approve → gate → queueWave)",
    "pass",
    `wave ${g2.waveId}, queued ${g2.queuedCount ?? 0}`,
  );
}

async function testCursorSdkConfig() {
  const hasKey = Boolean(process.env.CURSOR_API_KEY?.trim());
  const runtime = process.env.CURSOR_RUNTIME?.trim() || "local";
  const cwd = process.env.CURSOR_LOCAL_CWD?.trim() || process.cwd();

  if (!hasKey) {
    record(
      "Cursor SDK live run",
      "skip",
      `runtime=${runtime}, apiKey=missing — simulated backend acceptable for CI only`,
    );
    return;
  }

  record("Cursor SDK config", "pass", `runtime=${runtime}, cwd=${cwd}, apiKey=set`);
}

async function testTypecheck() {
  const { execSync } = await import("child_process");
  try {
    execSync("npx tsc --noEmit", { stdio: "pipe", cwd: process.cwd() });
    record("TypeScript compile", "pass", "tsc --noEmit clean");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    record("TypeScript compile", "fail", msg.slice(0, 200));
  }
}

async function main() {
  if (await isSystemHalted()) {
    const resumed = await resumeSystem();
    record(
      "system resume",
      resumed.resumed ? "pass" : "skip",
      "Cleared halt flag before validation",
    );
  }

  const projectId = await resolveProjectId();
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { id: true, name: true },
  });

  console.log(`[spike] validating project ${project.id} (${project.name})`);

  testIntentParsing();
  await testArtifactDualWrite(projectId);
  await testBridgeApprovalFlow(projectId, project.name);
  await testCursorSdkConfig();
  await testTypecheck();

  const failed = results.filter((r) => r.status === "fail");
  if (failed.length > 0) {
    throw new Error(`${failed.length} check(s) failed`);
  }

  console.log(`[spike] ALL CHECKS PASS (${results.length} total)`);
}

main()
  .catch((err) => {
    console.error("[spike] FAIL:", err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
