export type CursorRuntime = "local" | "cloud";

export interface CursorConfig {
  configured: boolean;
  apiKey?: string;
  model: string;
  runtime: CursorRuntime;
  /** Fallback workspace when project repo has no localPath */
  localCwd: string;
}

export interface CursorIntegrationStatus {
  configured: boolean;
  mode: "cursor-sdk" | "simulated";
  runtime: CursorRuntime;
  model: string;
  localCwd: string;
  apiKeyHint: string;
}

function trimKey(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

export function getCursorConfig(): CursorConfig {
  const apiKey = trimKey(process.env.CURSOR_API_KEY);
  const runtimeRaw = (process.env.CURSOR_RUNTIME ?? "local").toLowerCase();

  return {
    configured: Boolean(apiKey),
    apiKey,
    model: process.env.CURSOR_MODEL?.trim() || "composer-2.5",
    runtime: runtimeRaw === "cloud" ? "cloud" : "local",
    localCwd: process.env.CURSOR_LOCAL_CWD?.trim() || process.cwd(),
  };
}

export function getCursorIntegrationStatus(): CursorIntegrationStatus {
  const config = getCursorConfig();
  const key = config.apiKey;

  return {
    configured: config.configured,
    mode: config.configured ? "cursor-sdk" : "simulated",
    runtime: config.runtime,
    model: config.model,
    localCwd: config.localCwd,
    apiKeyHint: key
      ? `${key.slice(0, 8)}…${key.slice(-4)}`
      : "Not configured",
  };
}

export function getActiveExecutorMode(): "cursor-sdk" | "simulated" {
  return getCursorConfig().configured ? "cursor-sdk" : "simulated";
}
