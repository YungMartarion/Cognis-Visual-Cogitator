/**
 * Discovery gate + operator-intent smoke tests.
 *
 * Usage:
 *   npm run smoke:discovery              # intent parsing only
 *   npm run smoke:discovery -- --api     # + HTTP endpoints (app on :3000)
 *   npm run smoke:discovery -- --db      # + Prisma gate round-trip
 */
import "dotenv/config";
import { parseOperatorIntent } from "../src/lib/telegram/operator-intent";
import { prisma } from "../src/lib/prisma";
import {
  approveDiscoveryGate,
  getProjectDiscoveryStatus,
} from "../src/lib/projects/discovery";
import { indexProjectDocsFromDisk } from "../src/lib/projects/artifact-index";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function testIntentParsing() {
  const cases: Array<{ message: string; action: string }> = [
    { message: "approve requirements", action: "approve_requirements" },
    { message: "approve the requirements brief", action: "approve_requirements" },
    { message: "approve g1", action: "approve_requirements" },
    { message: "одобри требования", action: "approve_requirements" },
    { message: "утвердить бриф", action: "approve_requirements" },
    { message: "approve architecture", action: "approve_architecture" },
    { message: "approve the architecture package", action: "approve_architecture" },
    { message: "approve g2", action: "approve_architecture" },
    { message: "одобри архитектуру", action: "approve_architecture" },
    { message: "утвердить architecture", action: "approve_architecture" },
    { message: "queue wave", action: "queue_wave" },
    { message: "status", action: "chat_only" },
    {
      message: "Я думаю пока мы на сегодня все с тобой",
      action: "session_end",
    },
    { message: "that's all for today", action: "session_end" },
  ];

  for (const { message, action } of cases) {
    const intent = parseOperatorIntent(message);
    assert(
      intent.action === action,
      `Expected "${message}" → ${action}, got ${intent.action}`,
    );
  }

  console.log(`[smoke:discovery] intent parsing: ${cases.length} cases OK`);
}

function testArtifactIndex() {
  const projectName =
    process.env.SMOKE_PROJECT_NAME?.trim() || "Smoke 1782673075284";
  const docs = indexProjectDocsFromDisk(projectName);
  assert(docs.length >= 5, "Expected project docs folder to contain markdown files");
  assert(
    docs.some((d) => d.relativePath.includes("requirements-brief")),
    "requirements-brief.md missing from index",
  );
  assert(
    docs.some((d) => d.relativePath.includes("architecture")),
    "architecture.md missing from index",
  );
  console.log(`[smoke:discovery] artifact index: ${docs.length} docs OK (${projectName})`);
}

async function testGateRoundTrip(projectId: string) {
  await prisma.memoryEntry.deleteMany({
    where: {
      projectId,
      key: { in: ["gate:g1", "gate:g2"] },
    },
  });

  const before = await getProjectDiscoveryStatus(projectId);
  assert(before !== null, "getProjectDiscoveryStatus returned null");

  const g1 = await approveDiscoveryGate(projectId, "g1", {
    source: "smoke-test",
    skipReadinessCheck: true,
    queueWaveAfter: false,
  });
  if (!g1.ok) throw new Error(g1.error);
  assert(g1.status.gates.g1.state === "approved", "G1 state should be approved");

  const g2 = await approveDiscoveryGate(projectId, "g2", {
    source: "smoke-test",
    skipReadinessCheck: true,
    queueWaveAfter: false,
  });
  if (!g2.ok) throw new Error(g2.error);
  assert(g2.status.gates.g2.state === "approved", "G2 state should be approved");
  assert(g2.status.phase === "implementation", "phase should be implementation");

  console.log("[smoke:discovery] gate round-trip OK");
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${init?.method ?? "GET"} ${path} → ${res.status}: ${JSON.stringify(body)}`);
  }
  return body;
}

async function testDiscoveryApi(projectId: string) {
  await prisma.memoryEntry.deleteMany({
    where: {
      projectId,
      key: { in: ["gate:g1", "gate:g2"] },
    },
  });

  const { discovery } = await api(`/api/projects/${projectId}/discovery`);
  assert(discovery.projectId === projectId, "discovery.projectId mismatch");
  assert(discovery.gates?.g1, "discovery.gates.g1 missing");
  assert(discovery.docsRoot?.startsWith("docs/projects/"), "docsRoot invalid");

  const approveG1 = await api(`/api/projects/${projectId}/discovery`, {
    method: "POST",
    body: JSON.stringify({ gate: "g1", queueWave: false }),
  });
  assert(approveG1.discovery?.gates?.g1?.state === "approved", "G1 approve response invalid");

  const afterG1 = await api(`/api/projects/${projectId}/discovery`);
  assert(afterG1.discovery.gates.g1.state === "approved", "G1 not persisted");

  console.log("[smoke:discovery] discovery API OK");
}

async function resolveSmokeProjectId(): Promise<string | null> {
  const fromEnv = process.env.SMOKE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;

  const smokeName =
    process.env.SMOKE_PROJECT_NAME?.trim() || "Smoke 1782673075284";
  const named = await prisma.project.findFirst({
    where: { name: { contains: smokeName, mode: "insensitive" } },
    select: { id: true },
  });
  if (named) return named.id;

  const latest = await prisma.project.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });
  return latest?.id ?? null;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  testIntentParsing();
  testArtifactIndex();

  if (args.has("--db") || args.has("--api")) {
    const projectId = await resolveSmokeProjectId();
    if (!projectId) {
      throw new Error("No project found for gate/API smoke tests");
    }
    console.log(`[smoke:discovery] using project ${projectId}`);

    if (args.has("--db")) {
      await testGateRoundTrip(projectId);
    }

    if (args.has("--api")) {
      await testDiscoveryApi(projectId);
    }
  }

  console.log("[smoke:discovery] PASS");
}

main()
  .catch((err) => {
    console.error("[smoke:discovery] FAIL:", err.message ?? err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
