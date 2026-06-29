import { AgentRole } from "@/generated/prisma/client";
import { handleOrchestratorChat } from "@/lib/orchestration/orchestrator-chat";
import { prisma } from "@/lib/prisma";
import {
  formatProjectCreationHint,
  parseOperatorIntent,
} from "@/lib/telegram/operator-intent";
import {
  resolveTelegramActiveProject,
} from "@/lib/telegram/operator-session";
import {
  chunkTelegramText,
  sendTelegramPlainMessage,
  withTelegramTyping,
} from "@/lib/telegram/send-message";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

async function resolveTelegramOrchestratorAgent(chatId: string) {
  const agentId = process.env.TELEGRAM_ORCHESTRATOR_AGENT_ID?.trim();
  if (agentId) {
    const agent = await prisma.agent.findUnique({
      where: { id: agentId },
      include: { project: { select: { id: true, name: true } } },
    });
    if (agent) return agent;
  }

  const sessionProjectId = await resolveTelegramActiveProject(chatId);
  if (sessionProjectId) {
    const agent = await prisma.agent.findFirst({
      where: { projectId: sessionProjectId, role: AgentRole.ORCHESTRATOR },
      include: { project: { select: { id: true, name: true } } },
    });
    if (agent) return agent;
  }

  const projectId = process.env.TELEGRAM_PROJECT_ID?.trim();
  if (projectId) {
    const agent = await prisma.agent.findFirst({
      where: { projectId, role: AgentRole.ORCHESTRATOR },
      include: { project: { select: { id: true, name: true } } },
    });
    if (agent) return agent;
  }

  return null;
}

async function sendTelegramOrchestratorReply(input: {
  chatId: string;
  orchestrator: {
    id: string;
    displayName: string;
    project: { id: string; name: string };
  };
  message: string;
  orchestrationBlock: string;
  agentReply: string;
}) {
  const link = `${APP_URL}/projects/${input.orchestrator.project.id}/chat`;
  const footer = `\n\n— ${input.orchestrator.displayName} · ${link}`;
  const body = `${input.orchestrationBlock}${input.agentReply}${footer}`;

  for (const chunk of chunkTelegramText(body)) {
    await sendTelegramPlainMessage(input.chatId, chunk);
  }
}

export async function handleTelegramOrchestratorChat(chatId: string, message: string) {
  const trimmed = message.trim();
  if (!trimmed) {
    await sendTelegramPlainMessage(
      chatId,
      `Напишите задачу текстом — Root Orchestrator выполнит в контексте активного проекта.\nСначала создайте проект в UI (${APP_URL}/projects), затем /project <id>.\nБыстрые команды: /status /project /agents /run …`,
    );
    return;
  }

  const intent = parseOperatorIntent(trimmed);

  if (intent.action === "project_creation_hint") {
    await sendTelegramPlainMessage(chatId, formatProjectCreationHint(APP_URL));
    return;
  }

  const orchestrator = await resolveTelegramOrchestratorAgent(chatId);
  if (!orchestrator) {
    await sendTelegramPlainMessage(
      chatId,
      [
        "Orchestrator не подключён к проекту.",
        "",
        formatProjectCreationHint(APP_URL),
      ].join("\n"),
    );
    return;
  }

  try {
    const isNonWork =
      intent.action === "chat_only" ||
      intent.action === "session_end";

    if (!isNonWork) {
      await sendTelegramPlainMessage(chatId, "Принял. Работаю…");
    }

    const result = await withTelegramTyping(chatId, () =>
      handleOrchestratorChat({
        projectId: orchestrator.project.id,
        projectName: orchestrator.project.name,
        orchestratorAgentId: orchestrator.id,
        message: trimmed,
        channel: "telegram",
      }),
    );

    await sendTelegramOrchestratorReply({
      chatId,
      orchestrator,
      message: trimmed,
      orchestrationBlock: result.orchestrationBlock,
      agentReply: result.chat.agentMessage.content,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "unknown error";
    await sendTelegramPlainMessage(chatId, `Orchestrator chat failed: ${detail}`);
  }
}
