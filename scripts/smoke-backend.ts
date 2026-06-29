/**
 * Backend HTTP endpoint smoke tests (no worker wait).
 *
 * Usage:
 *   npm run smoke:backend
 *   SMOKE_PROJECT_NAME="Smoke 1782673075284" npm run smoke:backend
 *
 * Requires: app on :3000, Postgres + Redis up.
 */
import "dotenv/config";
import type {
  DiscoveryListResponse,
  DiscoveryResponse,
  OfficeCommsResponse,
  ProjectBoardResponse,
  ProjectDetailResponse,
} from "../src/lib/api/types";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const SMOKE_PROJECT_NAME =
  process.env.SMOKE_PROJECT_NAME?.trim() || "Smoke 1782673075284";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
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

async function testHealth() {
  const health = await api("/api/health");
  assert(health.status === "ok", "health.status must be ok");
  assert(health.checks?.database === true, "database check must pass");
  assert(health.checks?.redis === true, "redis check must pass");
  console.log("[smoke:backend] GET /api/health OK");
}

async function testSystemStatus() {
  const status = await api("/api/system/status");
  assert(typeof status.halted === "boolean", "system.status.halted missing");
  console.log(`[smoke:backend] GET /api/system/status OK (halted=${status.halted})`);
}

async function testMissionControl() {
  const stats = await api("/api/mission-control/stats");
  assert(stats.queue != null, "mission-control stats.queue missing");
  assert(typeof stats.pendingApprovals === "number", "pendingApprovals missing");

  const discovery = await api("/api/mission-control/discovery");
  assert(Array.isArray(discovery.projects), "mission-control discovery.projects must be array");
  console.log("[smoke:backend] mission-control endpoints OK");
}

async function testProjectLifecycle(): Promise<string> {
  const { projects } = await api("/api/projects");
  assert(Array.isArray(projects), "GET /api/projects must return array");

  const { project } = await api("/api/projects", {
    method: "POST",
    body: JSON.stringify({
      name: `Backend smoke ${Date.now()}`,
      description: "Disposable backend endpoint smoke project",
      repoUrl: "https://github.com/example/cvw-backend-smoke",
    }),
  });
  assert(typeof project.id === "string", "POST /api/projects must return project.id");
  const projectId = project.id as string;

  const plan = await api(`/api/projects/${projectId}/plan`, { method: "POST" });
  assert((plan.taskCount ?? 0) > 0, "POST /api/projects/:id/plan must create tasks");

  const detail = await api(`/api/projects/${projectId}`);
  assert(detail.project?.id === projectId, "GET /api/projects/:id project mismatch");
  assert(detail.taskGraph?.lifecycleCounts != null, "taskGraph.lifecycleCounts missing");

  const board = await api(`/api/projects/${projectId}/board`) as ProjectBoardResponse;
  assert(Array.isArray(board.columns), "GET /api/projects/:id/board columns missing");
  assert(board.taskCount > 0, "board must include planned tasks");

  const approvalReq = await api(`/api/projects/${projectId}/request-approval`, {
    method: "POST",
  });
  assert(approvalReq.approval?.id, "request-approval must return approval");

  const { approvals } = await api("/api/approvals?status=PENDING");
  assert(
    approvals.some((a: { id: string }) => a.id === approvalReq.approval.id),
    "pending approval must appear in list",
  );

  console.log(`[smoke:backend] project lifecycle OK (${projectId}, ${plan.taskCount} tasks)`);
  return projectId;
}

async function testDiscoveryApi(projectId: string) {
  const { discovery } = await api(`/api/projects/${projectId}/discovery`) as DiscoveryResponse;
  assert(discovery.projectId === projectId, "discovery.projectId mismatch");
  assert(discovery.gates?.g1 != null && discovery.gates?.g2 != null, "discovery gates missing");
  assert(discovery.docsRoot?.startsWith("docs/projects/"), "docsRoot invalid");
  console.log("[smoke:backend] GET /api/projects/:id/discovery OK");
}

async function testMissionControlDiscovery() {
  const { projects } = await api("/api/mission-control/discovery") as DiscoveryListResponse;
  assert(Array.isArray(projects), "mission-control discovery.projects must be array");
  for (const row of projects) {
    assert(typeof row.projectId === "string", "discovery row missing projectId");
    assert(row.gates?.g1 != null && row.gates?.g2 != null, "discovery row gates missing");
  }
  console.log(`[smoke:backend] GET /api/mission-control/discovery OK (${projects.length} projects)`);
}

async function testOfficeComms(projectId: string) {
  const { messages } = await api(
    `/api/office/comms?projectId=${projectId}&limit=20`,
  ) as OfficeCommsResponse;
  assert(Array.isArray(messages), "office comms messages must be array");
  for (const msg of messages.slice(0, 3)) {
    assert(typeof msg.id === "string", "comms message id missing");
    assert(typeof msg.body === "string", "comms message body missing");
    assert(typeof msg.at === "number", "comms message at missing");
  }
  console.log(`[smoke:backend] GET /api/office/comms OK (${messages.length} messages)`);
}

async function testProjectDetail(projectId: string) {
  const detail = await api(`/api/projects/${projectId}`) as ProjectDetailResponse;
  assert(typeof detail.project?.status === "string", "project status missing");
  assert(detail.taskGraph?.lifecycleCounts != null, "taskGraph.lifecycleCounts missing");
  assert(Array.isArray(detail.taskGraph.nodes), "taskGraph.nodes must be array");
  console.log("[smoke:backend] GET /api/projects/:id task graph OK");
}

async function testDocsIndex(projectId: string, projectName: string) {
  const { docs, docCount, docsDir } = await api(`/api/projects/${projectId}/docs`);
  assert(Array.isArray(docs), "docs must be an array");
  assert(typeof docCount === "number", "docCount missing");
  assert(docsDir?.startsWith("docs/projects/"), "docsDir invalid");

  if (projectName.toLowerCase().includes(SMOKE_PROJECT_NAME.toLowerCase())) {
    assert(docCount >= 4, `smoke project expects ≥4 docs on disk, got ${docCount}`);
  }

  console.log(`[smoke:backend] GET /api/projects/:id/docs OK (${docCount} docs)`);
}

async function resolveNamedProjectId(): Promise<{ id: string; name: string } | null> {
  const { projects } = await api("/api/projects");
  const match = projects.find((p: { name: string }) =>
    p.name.toLowerCase().includes(SMOKE_PROJECT_NAME.toLowerCase()),
  );
  return match ? { id: match.id, name: match.name } : null;
}

async function cleanupProject(projectId: string) {
  await api(`/api/projects/${projectId}`, { method: "DELETE" }).catch(() => undefined);
}

async function main() {
  console.log(`[smoke:backend] base=${BASE}`);

  await testHealth();
  await testSystemStatus();
  await testMissionControl();
  await testMissionControlDiscovery();

  const disposableId = await testProjectLifecycle();
  try {
    await testProjectDetail(disposableId);
    await testDiscoveryApi(disposableId);
    await testDocsIndex(disposableId, `Backend smoke ${disposableId}`);
    await testOfficeComms(disposableId);
  } finally {
    await cleanupProject(disposableId);
  }

  const named = await resolveNamedProjectId();
  if (named) {
    console.log(`[smoke:backend] named project ${named.id} (${named.name})`);
    await testProjectDetail(named.id);
    await testDiscoveryApi(named.id);
    await testDocsIndex(named.id, named.name);
    await testOfficeComms(named.id);
  } else {
    console.log(`[smoke:backend] skip named docs index — no project matching "${SMOKE_PROJECT_NAME}"`);
  }

  console.log("[smoke:backend] PASS");
}

main().catch((err) => {
  console.error("[smoke:backend] FAIL:", err.message ?? err);
  process.exit(1);
});
