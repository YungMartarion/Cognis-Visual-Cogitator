import "dotenv/config";
import { initAgentExecutor } from "@/lib/orchestration/init-executor";
import { startOrchestrationWorker } from "./orchestration";
import { startProjectionWorker } from "./projections";
import { startSocketServer } from "@/lib/realtime/socket";
import { startTelegramPolling } from "@/lib/telegram/polling";

console.log("[worker] Cognis Visual Cogitator workers booting...");
initAgentExecutor();

const projectionWorker = startProjectionWorker();
const orchestrationWorker = startOrchestrationWorker();
startSocketServer();
startTelegramPolling();

async function shutdown() {
  console.log("[worker] shutting down...");
  await Promise.all([projectionWorker.close(), orchestrationWorker.close()]);
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
