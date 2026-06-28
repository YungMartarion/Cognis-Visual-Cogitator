import { defaultExecutorBackend, setAgentExecutorBackend } from "./agent-executor";
import { getCursorConfig } from "./cursor-config";
import { createCursorSdkBackend } from "./cursor-sdk-backend";

let initialized = false;

/** Wire agent executor backend once per worker process. */
export function initAgentExecutor(): void {
  if (initialized) return;
  initialized = true;

  const config = getCursorConfig();
  if (!config.configured) {
    setAgentExecutorBackend(defaultExecutorBackend);
    console.log(
      "[executor] Simulated backend active — set CURSOR_API_KEY to dispatch tasks to Cursor IDE",
    );
    return;
  }

  setAgentExecutorBackend(createCursorSdkBackend(config));
  console.log(
    `[executor] Cursor SDK backend active (runtime=${config.runtime}, model=${config.model})`,
  );
}

export { getActiveExecutorMode } from "./cursor-config";
