import { Agent, CursorAgentError, type AgentOptions, type RunResult } from "@cursor/sdk";
import { AgentRole, ArtifactType, MemoryScope } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { CursorConfig } from "./cursor-config";
import type {
  AgentExecutionInput,
  AgentExecutionResult,
  AgentExecutorBackend,
  ProducedArtifact,
  ProducedMemory,
} from "./agent-executor";

function roleArtifactType(role: AgentRole): ArtifactType {
  switch (role) {
    case AgentRole.ARCHITECT:
      return ArtifactType.ADR;
    case AgentRole.REVIEWER:
      return ArtifactType.REVIEW_NOTE;
    case AgentRole.QA:
      return ArtifactType.TEST_REPORT;
    case AgentRole.DOCS:
      return ArtifactType.SPEC;
    default:
      return ArtifactType.SPEC;
  }
}

function roleGuidance(role: AgentRole): string {
  switch (role) {
    case AgentRole.ORCHESTRATOR:
      return "Coordinate scope, break work into waves, and summarize dependencies.";
    case AgentRole.PM:
      return "Clarify requirements, user stories, and acceptance criteria alignment.";
    case AgentRole.ARCHITECT:
      return "Produce architecture decisions, module boundaries, and ADR-style rationale.";
    case AgentRole.TECH_LEAD:
      return "Define implementation approach, conventions, and task sequencing.";
    case AgentRole.BACKEND:
      return "Implement server-side logic, APIs, and data layer changes in the repo.";
    case AgentRole.FRONTEND:
      return "Implement UI components, routes, and client-side behavior in the repo.";
    case AgentRole.FULLSTACK:
      return "Implement end-to-end features across frontend and backend.";
    case AgentRole.QA:
      return "Write or update tests, document coverage gaps, and report test results.";
    case AgentRole.REVIEWER:
      return "Review changes against acceptance criteria; note risks and follow-ups.";
    case AgentRole.RESEARCHER:
      return "Investigate options, cite sources, and recommend an approach.";
    case AgentRole.DEVOPS:
      return "Update CI, deployment, infra scripts, and operational runbooks.";
    case AgentRole.DOCS:
      return "Update documentation, README sections, and inline comments as needed.";
    default:
      return "Complete the assigned task with concrete, reviewable output.";
  }
}

function buildCursorPrompt(input: AgentExecutionInput): string {
  return [
    `You are **${input.agentDisplayName}** (${input.agentRole}) in Cognis Visual Cogitator.`,
    "",
    `Project: ${input.projectName}`,
    `Task: ${input.taskTitle}`,
    "",
    "## Description",
    input.taskDescription || "(none)",
    "",
    "## Acceptance criteria",
    input.acceptanceCriteria || "(none)",
    "",
    "## Role guidance",
    roleGuidance(input.agentRole),
    "",
    "Work in the connected workspace. Make real changes when implementation is expected.",
    "End with a concise summary of what you delivered and any open questions.",
  ].join("\n");
}

async function resolveWorkspaceCwd(projectId: string, fallback: string): Promise<string> {
  const repo = await prisma.repo.findFirst({
    where: { projectId, localPath: { not: null } },
    orderBy: { createdAt: "asc" },
  });
  return repo?.localPath?.trim() || fallback;
}

async function resolveCloudRepos(projectId: string) {
  const repos = await prisma.repo.findMany({
    where: { projectId, url: { not: null } },
    orderBy: { createdAt: "asc" },
  });

  return repos
    .filter((repo) => repo.url?.trim())
    .map((repo) => ({
      url: repo.url!.trim(),
      startingRef: repo.branch || "main",
    }));
}

function buildLogLines(
  input: AgentExecutionInput,
  sdkResult: RunResult,
  meta: { runtime: string; cwd?: string; agentName?: string },
): string {
  const ts = new Date().toISOString();
  const lines = [
    `[${ts}] Cursor SDK run ${sdkResult.id}`,
    `[${ts}] Control-plane run ${input.runId.slice(0, 8)}`,
    `[${ts}] Agent: ${input.agentDisplayName} (${input.agentRole})`,
    `[${ts}] Task: ${input.taskTitle}`,
    `[${ts}] Runtime: ${meta.runtime}`,
  ];

  if (meta.cwd) lines.push(`[${ts}] Workspace: ${meta.cwd}`);
  if (meta.agentName) lines.push(`[${ts}] SDK agent name: ${meta.agentName}`);
  if (sdkResult.durationMs != null) {
    lines.push(`[${ts}] Duration: ${sdkResult.durationMs}ms`);
  }
  if (sdkResult.usage) {
    lines.push(
      `[${ts}] Tokens: ${sdkResult.usage.totalTokens} (in ${sdkResult.usage.inputTokens}, out ${sdkResult.usage.outputTokens})`,
    );
  }

  lines.push(`[${ts}] Status: ${sdkResult.status}`);

  if (sdkResult.git?.branches?.length) {
    for (const branch of sdkResult.git.branches) {
      const pr = branch.prUrl ? ` PR ${branch.prUrl}` : "";
      lines.push(`[${ts}] Git: ${branch.repoUrl}${branch.branch ? `@${branch.branch}` : ""}${pr}`);
    }
  }

  if (sdkResult.result) {
    lines.push("", "--- Assistant output ---", sdkResult.result);
  }

  return lines.join("\n");
}

function buildArtifacts(
  input: AgentExecutionInput,
  sdkResult: RunResult,
  logContent: string,
): ProducedArtifact[] {
  const primaryType = roleArtifactType(input.agentRole);
  const output =
    sdkResult.result?.trim() ||
    `Cursor run ${sdkResult.id} finished with status ${sdkResult.status}. See execution log for details.`;

  const artifacts: ProducedArtifact[] = [
    {
      type: primaryType,
      title: `${input.taskTitle} — ${input.agentRole} output`,
      content: output,
    },
    {
      type: ArtifactType.LOG,
      title: `Execution log: ${input.taskTitle}`,
      content: logContent,
    },
  ];

  for (const branch of sdkResult.git?.branches ?? []) {
    if (branch.prUrl) {
      artifacts.push({
        type: ArtifactType.PR_REF,
        title: `PR: ${input.taskTitle}`,
        content: branch.prUrl,
      });
    }
  }

  if (input.agentRole !== AgentRole.REVIEWER && sdkResult.status === "finished") {
    artifacts.push({
      type: ArtifactType.REVIEW_NOTE,
      title: `Review prep: ${input.taskTitle}`,
      content: `Cursor SDK completed "${input.taskTitle}". Review assistant output and git changes.`,
    });
  }

  return artifacts;
}

function buildMemories(
  input: AgentExecutionInput,
  sdkResult: RunResult,
): ProducedMemory[] {
  const summary =
    sdkResult.result?.slice(0, 200) ||
    `Cursor run ${sdkResult.id} — ${sdkResult.status}`;

  return [
    {
      scope: MemoryScope.RUN,
      key: `run:${input.runId}:summary`,
      content: summary,
    },
    {
      scope: MemoryScope.AGENT,
      key: `task:${input.taskId}:cursor-run`,
      content: `${input.agentRole} via Cursor SDK (${sdkResult.id}): ${summary}`,
    },
    {
      scope: MemoryScope.RUN,
      key: `run:${input.runId}:cursor-run-id`,
      content: sdkResult.id,
    },
  ];
}

function estimateTokenCost(input: AgentExecutionInput, sdkResult: RunResult): number {
  if (sdkResult.usage?.totalTokens) return sdkResult.usage.totalTokens;
  const textLen = (sdkResult.result?.length ?? 0) + input.taskDescription.length;
  return Math.round(textLen * 0.5 + 120);
}

async function buildAgentOptions(
  config: CursorConfig,
  input: AgentExecutionInput,
): Promise<AgentOptions> {
  const base: AgentOptions = {
    apiKey: config.apiKey!,
    model: { id: config.model },
    name: `${input.agentDisplayName} · ${input.taskTitle}`.slice(0, 120),
    local: { settingSources: [] },
  };

  if (config.runtime === "cloud") {
    const repos = await resolveCloudRepos(input.projectId);
    if (repos.length === 0) {
      throw new Error(
        "CURSOR_RUNTIME=cloud requires at least one project repo with a URL. Add a repo URL or switch to local runtime.",
      );
    }
    return {
      ...base,
      local: undefined,
      cloud: {
        repos,
        skipReviewerRequest: true,
      },
    };
  }

  const cwd = await resolveWorkspaceCwd(input.projectId, config.localCwd);
  return {
    ...base,
    local: { cwd, settingSources: [] },
  };
}

export function createCursorSdkBackend(config: CursorConfig): AgentExecutorBackend {
  return {
    async execute(input: AgentExecutionInput): Promise<AgentExecutionResult> {
      const prompt = buildCursorPrompt(input);
      let options: AgentOptions;
      let cwd: string | undefined;

      try {
        options = await buildAgentOptions(config, input);
        if (config.runtime === "local") {
          const localCwd = options.local?.cwd;
          cwd = Array.isArray(localCwd) ? localCwd[0] : localCwd;
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const log = `[${new Date().toISOString()}] Cursor SDK config error: ${message}`;
        return {
          log,
          artifacts: [
            {
              type: ArtifactType.LOG,
              title: `Cursor SDK error: ${input.taskTitle}`,
              content: log,
            },
          ],
          memories: [],
          tokenCost: 0,
        };
      }

      try {
        const sdkResult = await Agent.prompt(prompt, options);
        const log = buildLogLines(input, sdkResult, {
          runtime: config.runtime,
          cwd,
          agentName: options.name,
        });

        return {
          log,
          artifacts: buildArtifacts(input, sdkResult, log),
          memories: buildMemories(input, sdkResult),
          tokenCost: estimateTokenCost(input, sdkResult),
        };
      } catch (err) {
        const startupMessage =
          err instanceof CursorAgentError
            ? `${err.message} (retryable=${err.isRetryable})`
            : err instanceof Error
              ? err.message
              : String(err);

        const log = [
          `[${new Date().toISOString()}] Cursor SDK startup failed`,
          `[${new Date().toISOString()}] Agent: ${input.agentDisplayName} (${input.agentRole})`,
          `[${new Date().toISOString()}] Task: ${input.taskTitle}`,
          `[${new Date().toISOString()}] Error: ${startupMessage}`,
          "",
          "Verify CURSOR_API_KEY, workspace path (CURSOR_LOCAL_CWD or repo localPath), and that Cursor CLI is available for local runs.",
        ].join("\n");

        return {
          log,
          artifacts: [
            {
              type: ArtifactType.LOG,
              title: `Cursor SDK startup error: ${input.taskTitle}`,
              content: log,
            },
          ],
          memories: [
            {
              scope: MemoryScope.RUN,
              key: `run:${input.runId}:cursor-error`,
              content: startupMessage,
            },
          ],
          tokenCost: 0,
        };
      }
    },
  };
}
