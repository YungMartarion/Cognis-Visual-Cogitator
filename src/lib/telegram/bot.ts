import { prisma } from "@/lib/prisma";
import { approveRequest, rejectRequest } from "@/lib/approvals/service";
import { listAgents } from "@/lib/agents/queries";
import { queueWave } from "@/lib/orchestration/wave";
import { requestSystemHalt, resumeSystem, getSystemStatus } from "@/lib/orchestration/halt";
import { AgentRole, ProjectStatus } from "@/generated/prisma/client";
import { registerTelegramChatId, resolveTelegramChatId } from "@/lib/telegram/chat-id";
import { handleTelegramOrchestratorChat } from "@/lib/telegram/orchestrator-chat";
import { setTelegramActiveProject } from "@/lib/telegram/operator-session";
import {
  formatEventNotification,
  shouldSkipTelegramNotify,
} from "@/lib/telegram/notify-events";
import { sendTelegramHtmlMessage } from "@/lib/telegram/send-message";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

function deepLink(path: string) {
  return `${APP_URL}${path}`;
}

async function logInteraction(input: {
  direction: "inbound" | "outbound";
  chatId: string;
  command?: string;
  payload?: Record<string, unknown>;
  deepLink?: string;
}) {
  return prisma.telegramInteraction.create({
    data: {
      direction: input.direction,
      chatId: input.chatId,
      command: input.command,
      payload: (input.payload ?? {}) as object,
      deepLink: input.deepLink,
    },
  });
}

async function sendTelegramMessage(chatId: string, text: string, link?: string) {
  return sendTelegramHtmlMessage(chatId, text, link);
}

export async function notifyTelegram(input: {
  chatId?: string;
  message: string;
  link?: string;
}) {
  const chatId = input.chatId ?? (await resolveTelegramChatId());
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return;
  await sendTelegramMessage(chatId, input.message, input.link);
}

const processedUpdateIds = new Set<number>();
const MAX_PROCESSED_UPDATES = 500;

function markUpdateProcessed(updateId: number | undefined): boolean {
  if (updateId === undefined) return true;
  if (processedUpdateIds.has(updateId)) return false;
  processedUpdateIds.add(updateId);
  if (processedUpdateIds.size > MAX_PROCESSED_UPDATES) {
    const oldest = processedUpdateIds.values().next().value;
    if (oldest !== undefined) processedUpdateIds.delete(oldest);
  }
  return true;
}

export async function handleTelegramUpdate(update: {
  update_id?: number;
  message?: {
    chat: { id: number };
    text?: string;
  };
}) {
  if (!markUpdateProcessed(update.update_id)) {
    return { ok: true, duplicate: true };
  }

  const msg = update.message;
  if (!msg?.text) return { ok: true };

  const chatId = String(msg.chat.id);
  const text = msg.text.trim();
  const [command, ...args] = text.split(/\s+/);

  registerTelegramChatId(chatId);

  await logInteraction({
    direction: "inbound",
    chatId,
    command: command.toLowerCase(),
    payload: { text, args },
  });

  if (!command.startsWith("/")) {
    await handleTelegramOrchestratorChat(chatId, text);
    return { ok: true };
  }

  const cmd = command.toLowerCase();

  switch (cmd) {
    case "/start": {
      await sendTelegramMessage(
        chatId,
        `<b>Corvus · Cognis Visual Cogitator</b>\n\nЧат: <code>${chatId}</code>\n\n<b>1.</b> Создайте проект в UI: ${deepLink("/projects")}\n<b>2.</b> Привяжите чат: <code>/project &lt;id&gt;</code>\n<b>3.</b> Команды текстом — Root Orchestrator в контексте проекта (Plan → Approve → Wave).\n\nКоманды: /status /project /agents /approve /reject /run /pause /resume /halt /resume-all /blocked\nЯвный приказ: /chat &lt;текст&gt;`,
        deepLink("/projects"),
      );
      break;
    }

    case "/chat": {
      const chatMessage = args.join(" ").trim();
      if (!chatMessage) {
        await sendTelegramMessage(
          chatId,
          "Usage: /chat &lt;сообщение&gt; или просто текст без команды.",
        );
        break;
      }
      await handleTelegramOrchestratorChat(chatId, chatMessage);
      break;
    }

    case "/help":
    case "/status": {
      const [projects, agents, pending, blocked, systemStatus] = await Promise.all([
        prisma.project.count(),
        prisma.agent.count(),
        prisma.approvalRequest.count({ where: { status: "PENDING" } }),
        prisma.task.count({ where: { lifecycle: "BLOCKED" } }),
        getSystemStatus(),
      ]);
      const haltLine = systemStatus.halted
        ? `\n<b>⚠ System HALTED</b>${systemStatus.reason ? `\n${systemStatus.reason}` : ""}`
        : "";
      await sendTelegramMessage(
        chatId,
        `<b>Mission Control</b>\nProjects: ${projects}\nAgents: ${agents}\nPending approvals: ${pending}\nBlocked tasks: ${blocked}${haltLine}\n\nChat: <code>${chatId}</code>`,
        deepLink("/"),
      );
      break;
    }

    case "/project": {
      const id = args[0];
      if (!id) {
        await sendTelegramMessage(
          chatId,
          `Usage: /project <id>\n\nСначала создайте проект в UI, затем скопируйте id со страницы проекта.`,
          deepLink("/projects"),
        );
        break;
      }
      const project = await prisma.project.findUnique({
        where: { id },
        include: {
          _count: { select: { tasks: true, agents: true } },
          agents: {
            where: { role: AgentRole.ORCHESTRATOR },
            select: { displayName: true },
            take: 1,
          },
        },
      });
      if (!project) {
        await sendTelegramMessage(chatId, "Project not found.", deepLink("/projects"));
        break;
      }
      await setTelegramActiveProject(chatId, project.id);
      const orchestratorName = project.agents[0]?.displayName ?? "Orchestrator";
      await sendTelegramMessage(
        chatId,
        `<b>${project.name}</b> — активный проект для этого чата.\nStatus: ${project.status}\nTasks: ${project._count.tasks}\nAgents: ${project._count.agents}\nOrchestrator: ${orchestratorName}\n\nДальше: Plan в UI → approve G1/G2 → /run или рабочая команда.`,
        deepLink(`/projects/${project.id}`),
      );
      break;
    }

    case "/agents": {
      const roster = await listAgents();
      const lines = roster.slice(0, 15).map(
        (a) => `${a.displayName} · ${a.status} · ${a.project.name}`,
      );
      await sendTelegramMessage(
        chatId,
        `<b>Agents</b> (${roster.length})\n${lines.join("\n") || "No agents"}`,
        deepLink("/agents"),
      );
      break;
    }

    case "/approve": {
      const id = args[0];
      if (!id) {
        await sendTelegramMessage(chatId, "Usage: /approve <request-id>");
        break;
      }
      try {
        await approveRequest(id);
        await sendTelegramMessage(
          chatId,
          `Approval granted for ${id.slice(0, 8)}…`,
          deepLink("/approvals"),
        );
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Approve failed: ${err instanceof Error ? err.message : "error"}`,
        );
      }
      break;
    }

    case "/reject": {
      const id = args[0];
      if (!id) {
        await sendTelegramMessage(chatId, "Usage: /reject <request-id>");
        break;
      }
      try {
        await rejectRequest(id, "Rejected via Telegram");
        await sendTelegramMessage(chatId, `Approval rejected.`, deepLink("/approvals"));
      } catch (err) {
        await sendTelegramMessage(
          chatId,
          `Reject failed: ${err instanceof Error ? err.message : "error"}`,
        );
      }
      break;
    }

    case "/run": {
      const projectId = args[0];
      if (!projectId) {
        await sendTelegramMessage(chatId, "Usage: /run <project-id>");
        break;
      }
      const project = await prisma.project.findUnique({ where: { id: projectId } });
      if (!project || project.status !== ProjectStatus.ACTIVE) {
        await sendTelegramMessage(
          chatId,
          "Project must be ACTIVE. Approve plan first.",
          deepLink(`/projects/${projectId}`),
        );
        break;
      }
      await queueWave(projectId, { correlationId: projectId });
      await sendTelegramMessage(
        chatId,
        `Wave queued for ${project.name}`,
        deepLink(`/projects/${projectId}`),
      );
      break;
    }

    case "/pause": {
      const projectId = args[0];
      if (!projectId) {
        await sendTelegramMessage(chatId, "Usage: /pause <project-id>");
        break;
      }
      await prisma.project.update({
        where: { id: projectId },
        data: { status: ProjectStatus.PAUSED },
      });
      await sendTelegramMessage(
        chatId,
        "Project paused.",
        deepLink(`/projects/${projectId}`),
      );
      break;
    }

    case "/resume": {
      const projectId = args[0];
      if (!projectId) {
        await sendTelegramMessage(chatId, "Usage: /resume <project-id>");
        break;
      }
      await prisma.project.update({
        where: { id: projectId },
        data: { status: ProjectStatus.ACTIVE },
      });
      await queueWave(projectId, { correlationId: projectId });
      await sendTelegramMessage(
        chatId,
        "Project resumed — wave queued.",
        deepLink(`/projects/${projectId}`),
      );
      break;
    }

    case "/halt": {
      const reason = args.join(" ").trim() || "Halt via Telegram";
      const result = await requestSystemHalt(reason);
      await sendTelegramMessage(
        chatId,
        result.alreadyHalted
          ? "System already halted."
          : `<b>System halted</b>\nProjects paused: ${result.pausedProjects}\nRuns canceled: ${result.canceledRuns}\nQueue drained: ${result.drainedJobs}`,
        deepLink("/"),
      );
      break;
    }

    case "/resume-all": {
      const result = await resumeSystem();
      await sendTelegramMessage(
        chatId,
        result.resumed
          ? "System halt cleared — orchestration allowed. Resume individual projects with /resume <id>."
          : "System was not halted.",
        deepLink("/"),
      );
      break;
    }

    case "/blocked": {
      const blocked = await prisma.task.findMany({
        where: { lifecycle: "BLOCKED" },
        take: 10,
        include: {
          project: { select: { name: true } },
          ownerAgent: { select: { displayName: true } },
        },
      });
      const lines = blocked.map(
        (t) =>
          `${t.title} · ${t.project.name}${t.ownerAgent ? ` · ${t.ownerAgent.displayName}` : ""}`,
      );
      await sendTelegramMessage(
        chatId,
        `<b>Blocked</b> (${blocked.length})\n${lines.join("\n") || "None"}`,
        deepLink("/events?eventType=TaskFailed"),
      );
      break;
    }

    default:
      await sendTelegramMessage(
        chatId,
        "Неизвестная команда.\n\nУправление: /status /project /agents /approve /reject /run /pause /resume /halt /resume-all /blocked\n\nИли просто текст — команда Root Orchestrator к делу (история сохраняется).",
      );
  }

  return { ok: true };
}

export async function notifyFromEvent(eventType: string, payload: Record<string, unknown>) {
  const chatId = await resolveTelegramChatId();
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return;

  if (shouldSkipTelegramNotify(eventType, payload)) return;

  const formatted = formatEventNotification(eventType, payload);
  if (!formatted) return;

  await notifyTelegram({
    chatId,
    message: formatted.text,
    link: formatted.link,
  });
}
