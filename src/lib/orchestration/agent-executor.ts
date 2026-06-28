import { prisma } from "@/lib/prisma";
import {
  AgentRole,
  ArtifactType,
  MemoryScope,
} from "@/generated/prisma/client";

export interface AgentExecutionInput {
  projectId: string;
  taskId: string;
  agentId: string;
  runId: string;
  agentRole: AgentRole;
  agentDisplayName: string;
  taskTitle: string;
  taskDescription: string;
  acceptanceCriteria: string;
  projectName: string;
}

export interface ProducedArtifact {
  type: ArtifactType;
  title: string;
  content: string;
}

export interface ProducedMemory {
  scope: MemoryScope;
  key: string;
  content: string;
}

export interface AgentExecutionResult {
  log: string;
  artifacts: ProducedArtifact[];
  memories: ProducedMemory[];
  tokenCost: number;
}

/** Pluggable backend — swap for @cursor/sdk when credentials are available. */
export interface AgentExecutorBackend {
  execute(input: AgentExecutionInput): Promise<AgentExecutionResult>;
}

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

function buildSpecContent(input: AgentExecutionInput): string {
  return `# ${input.taskTitle}

## Context
Project: **${input.projectName}**
Agent: ${input.agentDisplayName} (${input.agentRole})

## Description
${input.taskDescription}

## Acceptance Criteria
${input.acceptanceCriteria}

## Deliverable Summary
Structured output for "${input.taskTitle}" produced by the control-plane executor.
Role-specific work simulated for MVP — replace \`defaultExecutorBackend\` with Cursor SDK for live runs.
`;
}

function buildLogContent(input: AgentExecutionInput): string {
  const ts = new Date().toISOString();
  return [
    `[${ts}] Run ${input.runId.slice(0, 8)} started`,
    `[${ts}] Agent: ${input.agentDisplayName} (${input.agentRole})`,
    `[${ts}] Task: ${input.taskTitle}`,
    `[${ts}] Analyzing acceptance criteria…`,
    `[${ts}] Producing spec and role artifacts`,
    `[${ts}] Run completed successfully`,
  ].join("\n");
}

function buildReviewNote(input: AgentExecutionInput): string {
  return `Self-check for "${input.taskTitle}": acceptance criteria addressed. Ready for reviewer gate.`;
}

export const defaultExecutorBackend: AgentExecutorBackend = {
  async execute(input: AgentExecutionInput): Promise<AgentExecutionResult> {
    const specContent = buildSpecContent(input);
    const logContent = buildLogContent(input);
    const primaryType = roleArtifactType(input.agentRole);

    const artifacts: ProducedArtifact[] = [
      {
        type: primaryType,
        title: `${input.taskTitle} — ${input.agentRole} output`,
        content: specContent,
      },
      {
        type: ArtifactType.LOG,
        title: `Execution log: ${input.taskTitle}`,
        content: logContent,
      },
    ];

    if (input.agentRole !== AgentRole.REVIEWER) {
      artifacts.push({
        type: ArtifactType.REVIEW_NOTE,
        title: `Review prep: ${input.taskTitle}`,
        content: buildReviewNote(input),
      });
    }

    const memories: ProducedMemory[] = [
      {
        scope: MemoryScope.RUN,
        key: `run:${input.runId}:summary`,
        content: `Completed "${input.taskTitle}" — ${input.acceptanceCriteria.slice(0, 120)}`,
      },
      {
        scope: MemoryScope.AGENT,
        key: `task:${input.taskId}:learnings`,
        content: `${input.agentRole} execution on ${input.taskTitle}: spec and log artifacts stored.`,
      },
    ];

    const tokenCost = Math.round(
      (input.taskDescription.length + input.acceptanceCriteria.length) * 0.5 + 120,
    );

    return {
      log: logContent,
      artifacts,
      memories,
      tokenCost,
    };
  },
};

let activeBackend: AgentExecutorBackend = defaultExecutorBackend;

export function setAgentExecutorBackend(backend: AgentExecutorBackend) {
  activeBackend = backend;
}

export async function executeAgentTask(
  input: AgentExecutionInput,
): Promise<AgentExecutionResult> {
  return activeBackend.execute(input);
}

export type ExecutorSource = "cursor-sdk" | "simulated";

export async function persistExecutionResult(
  input: AgentExecutionInput,
  result: AgentExecutionResult,
  executorSource?: ExecutorSource,
) {
  const artifactIds: string[] = [];

  for (const art of result.artifacts) {
    const created = await prisma.artifact.create({
      data: {
        projectId: input.projectId,
        taskId: input.taskId,
        agentId: input.agentId,
        runId: input.runId,
        type: art.type,
        title: art.title,
        content: art.content,
      },
    });
    artifactIds.push(created.id);
  }

  for (const mem of result.memories) {
    await prisma.memoryEntry.create({
      data: {
        projectId: input.projectId,
        agentId: mem.scope === MemoryScope.AGENT ? input.agentId : undefined,
        runId: mem.scope === MemoryScope.RUN ? input.runId : undefined,
        scope: mem.scope,
        key: mem.key,
        content: mem.content,
      },
    });
  }

  await prisma.agentRun.update({
    where: { id: input.runId },
    data: {
      log: result.log,
      tokenCost: result.tokenCost,
      ...(executorSource ? { executorSource } : {}),
    },
  });

  return { artifactIds };
}
