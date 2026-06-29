import { AgentRole } from "@/generated/prisma/client";
import { sendOperatorMessage } from "@/lib/agents/chat-service";
import { getAgentByRole } from "@/lib/orchestration/agents";
import { prisma } from "@/lib/prisma";
import {
  executeOperatorBridge,
  formatBridgeSummary,
  type BridgeResult,
} from "@/lib/telegram/operator-bridge";
import {
  formatProjectCreationHint,
  parseOperatorIntent,
} from "@/lib/telegram/operator-intent";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export type OrchestratorChatChannel = "app" | "telegram";

export type OrchestratorChatResult = {
  bridge: BridgeResult;
  chat: Awaited<ReturnType<typeof sendOperatorMessage>>;
  bridgeSummary: string;
  orchestrationBlock: string;
};

export async function getProjectOrchestrator(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true, status: true },
  });
  if (!project) return null;

  const orchestrator = await getAgentByRole(projectId, AgentRole.ORCHESTRATOR);
  if (!orchestrator) return null;

  return { project, orchestrator };
}

export async function handleOrchestratorChat(input: {
  projectId: string;
  projectName: string;
  orchestratorAgentId: string;
  message: string;
  channel: OrchestratorChatChannel;
}): Promise<OrchestratorChatResult> {
  const trimmed = input.message.trim();
  if (!trimmed) {
    throw new Error("Message content is required");
  }

  const intent = parseOperatorIntent(trimmed);

  if (intent.action === "project_creation_hint") {
    throw new Error(formatProjectCreationHint(APP_URL));
  }

  const bridge = await executeOperatorBridge({
    projectId: input.projectId,
    projectName: input.projectName,
    message: trimmed,
    source: input.channel,
  });

  const bridgeSummary = formatBridgeSummary(bridge);
  const showOrchestration =
    bridge.intent.action !== "chat_only" || Boolean(bridge.error);
  const orchestrationBlock = showOrchestration ? `${bridgeSummary}\n\n` : "";

  const chat = await sendOperatorMessage(input.orchestratorAgentId, trimmed, {
    channel: input.channel,
    orchestrationContext: orchestrationBlock || undefined,
  });

  return {
    bridge,
    chat,
    bridgeSummary,
    orchestrationBlock,
  };
}
