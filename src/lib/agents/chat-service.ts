import { MessageDirection } from "@/generated/prisma/client";
import { emitSystemEvent } from "@/lib/events/emitter";
import { prisma } from "@/lib/prisma";
import { publishRealtime } from "@/lib/realtime/socket";
import { getAgentCurrentTask } from "@/lib/agents/queries";
import {
  chatArtifactType,
  generateAgentChatReply,
  type ChatChannel,
  type ChatContext,
} from "@/lib/agents/chat-reply";
import { toAgentMessageDto } from "@/lib/agents/chat-queries";
import { resolveTelegramChatId } from "@/lib/telegram/chat-id";
import {
  chunkTelegramText,
  sendTelegramPlainMessage,
} from "@/lib/telegram/send-message";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

async function mirrorReplyToTelegram(ctx: ChatContext, replyContent: string) {
  const chatId = await resolveTelegramChatId();
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return;

  const footer = `\n\n— ${ctx.agentDisplayName} · ${APP_URL}/agents/${ctx.agentId}`;
  const body = `${replyContent}${footer}`;

  for (const chunk of chunkTelegramText(body)) {
    await sendTelegramPlainMessage(chatId, chunk);
  }
}

async function notifyChatUpdate(agentId: string, projectId: string, eventType: string) {
  await publishRealtime({
    type: "event",
    payload: {
      eventType,
      aggregateType: "Agent",
      aggregateId: agentId,
      projectId,
    },
  });
}

async function buildChatContext(
  agentId: string,
  operatorMessage: string,
  channel: ChatChannel = "app",
  orchestrationContext?: string,
): Promise<ChatContext | null> {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: {
      project: { select: { id: true, name: true } },
      memories: {
        where: { scope: "AGENT" },
        orderBy: { updatedAt: "desc" },
        take: 5,
        select: { key: true, content: true },
      },
    },
  });

  if (!agent) return null;

  const [recentMessages, currentTask] = await Promise.all([
    prisma.agentMessage.findMany({
      where: { agentId },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: { direction: true, content: true },
    }),
    getAgentCurrentTask(agentId),
  ]);

  return {
    agentId: agent.id,
    agentRole: agent.role,
    agentDisplayName: agent.displayName,
    projectId: agent.projectId,
    projectName: agent.project.name,
    operatorMessage,
    channel,
    orchestrationContext,
    recentMessages: recentMessages.reverse(),
    currentTask,
    memories: agent.memories,
  };
}

export async function sendOperatorMessage(
  agentId: string,
  content: string,
  options?: { channel?: ChatChannel; orchestrationContext?: string },
) {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error("Message content is required");
  }

  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    select: { id: true, projectId: true },
  });

  if (!agent) {
    throw new Error("Agent not found");
  }

  const operatorMsg = await prisma.agentMessage.create({
    data: {
      agentId,
      projectId: agent.projectId,
      direction: MessageDirection.OPERATOR_TO_AGENT,
      content: trimmed,
    },
  });

  await emitSystemEvent({
    aggregateType: "Agent",
    aggregateId: agentId,
    eventType: "AgentMessageSent",
    payload: {
      agentId,
      projectId: agent.projectId,
      messageId: operatorMsg.id,
      preview: trimmed.slice(0, 200),
      ...(options?.channel === "telegram" ? { source: "telegram" } : {}),
    },
  });

  await notifyChatUpdate(agentId, agent.projectId, "AgentMessageSent");

  const ctx = await buildChatContext(
    agentId,
    trimmed,
    options?.channel ?? "app",
    options?.orchestrationContext,
  );
  if (!ctx) {
    throw new Error("Agent not found");
  }

  const reply = await generateAgentChatReply(ctx);

  const agentMsg = await prisma.agentMessage.create({
    data: {
      agentId,
      projectId: agent.projectId,
      direction: MessageDirection.AGENT_TO_OPERATOR,
      content: reply.content,
    },
  });

  await prisma.artifact.create({
    data: {
      projectId: agent.projectId,
      agentId,
      type: chatArtifactType(),
      title: reply.artifactTitle ?? `Chat: ${trimmed.slice(0, 60)}`,
      content: reply.content,
      metadata: { source: reply.source, chatMessageId: agentMsg.id },
    },
  });

  await emitSystemEvent({
    aggregateType: "Agent",
    aggregateId: agentId,
    eventType: "AgentMessageReceived",
    payload: {
      agentId,
      projectId: agent.projectId,
      messageId: agentMsg.id,
      operatorMessageId: operatorMsg.id,
      source: reply.source,
      preview: reply.content.slice(0, 200),
    },
  });

  await notifyChatUpdate(agentId, agent.projectId, "AgentMessageReceived");

  const channel = options?.channel ?? "app";
  if (channel === "app") {
    try {
      await mirrorReplyToTelegram(ctx, reply.content);
    } catch (err) {
      console.warn("[chat] telegram mirror failed:", err);
    }
  }

  return {
    operatorMessage: toAgentMessageDto(operatorMsg),
    agentMessage: toAgentMessageDto(agentMsg),
    source: reply.source,
  };
}
