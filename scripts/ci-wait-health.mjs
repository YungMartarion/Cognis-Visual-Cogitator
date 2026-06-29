/**
 * Poll GET /api/health until status=ok or timeout.
 * Used by GitHub Actions and local CI verification.
 */
import "dotenv/config";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const POLL_MS = Number(process.env.CI_HEALTH_POLL_MS ?? 2000);
const TIMEOUT_MS = Number(process.env.CI_HEALTH_TIMEOUT_MS ?? 120_000);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const start = Date.now();

  while (Date.now() - start < TIMEOUT_MS) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      const body = await res.json();
      if (res.ok && body.status === "ok") {
        console.log("[ci-wait-health] app is healthy");
        return;
      }
      console.log(
        `[ci-wait-health] waiting… status=${body.status ?? res.status} checks=${JSON.stringify(body.checks ?? {})}`,
      );
    } catch (err) {
      console.log(`[ci-wait-health] waiting… ${err instanceof Error ? err.message : err}`);
    }

    await sleep(POLL_MS);
  }

  throw new Error(`Health check did not pass within ${TIMEOUT_MS}ms (${BASE}/api/health)`);
}

main().catch((err) => {
  console.error("[ci-wait-health] FAIL:", err.message ?? err);
  process.exit(1);
});
