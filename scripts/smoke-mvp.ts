/**
 * MVP end-to-end smoke test.
 * Requires: app on :3000, worker running, Postgres + Redis up.
 *
 * Usage: npm run smoke
 */
import "dotenv/config";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const POLL_MS = 2000;
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 120_000);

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

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForDone(projectId: string) {
  const start = Date.now();
  while (Date.now() - start < TIMEOUT_MS) {
    const data = await api(`/api/projects/${projectId}`).catch(() => null);
    const tasks: { lifecycle: string }[] = data?.project?.tasks ?? [];
    const counts = data?.taskGraph?.lifecycleCounts as Record<string, number> | undefined;

    const done = counts?.DONE ?? tasks.filter((t) => t.lifecycle === "DONE").length;
    const total = data?.project?._count?.tasks ?? tasks.length;

    console.log(`[smoke] tasks done: ${done}/${total}`);

    if (done > 0) return { done, total };

    await sleep(POLL_MS);
  }
  throw new Error(`Timeout after ${TIMEOUT_MS}ms — no tasks reached DONE`);
}

async function main() {
  console.log("[smoke] health check…");
  const health = await api("/api/health");
  if (health.status !== "ok") throw new Error("Health check failed");

  console.log("[smoke] creating project…");
  const { project } = await api("/api/projects", {
    method: "POST",
    body: JSON.stringify({
      name: `Smoke ${Date.now()}`,
      description: "MVP smoke test project",
      repoUrl: "https://github.com/example/cvw-smoke",
    }),
  });

  const projectId = project.id as string;
  console.log(`[smoke] project ${projectId}`);

  console.log("[smoke] planning…");
  await api(`/api/projects/${projectId}/plan`, { method: "POST" });

  console.log("[smoke] requesting approval…");
  await api(`/api/projects/${projectId}/request-approval`, { method: "POST" });

  const { approvals } = await api("/api/approvals?status=PENDING");
  const approval = approvals?.[0];
  if (!approval?.id) throw new Error("No pending approval found");

  console.log(`[smoke] approving ${approval.id}…`);
  await api(`/api/approvals/${approval.id}/approve`, {
    method: "POST",
    body: JSON.stringify({ executionMode: "DAG" }),
  });

  console.log("[smoke] waiting for orchestration (worker must be running)…");
  const result = await waitForDone(projectId);

  console.log(`[smoke] PASS — ${result.done}/${result.total} tasks done`);
}

main().catch((err) => {
  console.error("[smoke] FAIL:", err.message ?? err);
  process.exit(1);
});
