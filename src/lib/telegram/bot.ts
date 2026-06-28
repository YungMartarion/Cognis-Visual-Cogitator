import { prisma } from "@/lib/prisma";
import { approveRequest, rejectRequest } from "@/lib/approvals/service";
import { listAgents } from "@/lib/agents/queries";
import { queueWave } from "@/lib/orchestration/wave";
import { ProjectStatus } from "@/generated/prisma/client";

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
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;

  const body = link
    ? `${text}\n\n<a href="${link}">Open in Control Plane →</a>`
    : text;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: body,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });

  await logInteraction({
    direction: "outbound",
    chatId,
    payload: { text: body.slice(0, 500) },
    deepLink: link,
  });

  return res.json();
}

export async function notifyTelegram(input: {
  chatId?: string;
  message: string;
  link?: string;
}) {
  const chatId = input.chatId ?? process.env.TELEGRAM_DEFAULT_CHAT_ID;
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return;
  await sendTelegramMessage(chatId, input.message, input.link);
}

export async function handleTelegramUpdate(update: {
  message?: {
    chat: { id: number };
    text?: string;
  };
}) {
  const msg = update.message;
  if (!msg?.text) return { ok: true };

  const chatId = String(msg.chat.id);
  const text = msg.text.trim();
  const [command, ...args] = text.split(/\s+/);

  await logInteraction({
    direction: "inbound",
    chatId,
    command: command.toLowerCase(),
    payload: { text, args },
  });

  if (!command.startsWith("/")) {
    await sendTelegramMessage(chatId, "Send /status for help.");
    return { ok: true };
  }

  const cmd = command.toLowerCase();

  switch (cmd) {
    case "/start":
    case "/help":
    case "/status": {
      const [projects, agents, pending, blocked] = await Promise.all([
        prisma.project.count(),
        prisma.agent.count(),
        prisma.approvalRequest.count({ where: { status: "PENDING" } }),
        prisma.task.count({ where: { lifecycle: "BLOCKED" } }),
      ]);
      await sendTelegramMessage(
        chatId,
        `<b>Mission Control</b>\nProjects: ${projects}\nAgents: ${agents}\nPending approvals: ${pending}\nBlocked tasks: ${blocked}`,
        deepLink("/"),
      );
      break;
    }

    case "/project": {
      const id = args[0];
      if (!id) {
        await sendTelegramMessage(chatId, "Usage: /project <id>");
        break;
      }
      const project = await prisma.project.findUnique({
        where: { id },
        include: { _count: { select: { tasks: true, agents: true } } },
      });
      if (!project) {
        await sendTelegramMessage(chatId, "Project not found.");
        break;
      }
      await sendTelegramMessage(
        chatId,
        `<b>${project.name}</b>\nStatus: ${project.status}\nTasks: ${project._count.tasks}\nAgents: ${project._count.agents}`,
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
        "Commands: /status /project /agents /approve /reject /run /pause /resume /blocked",
      );
  }

  return { ok: true };
}

export async function notifyFromEvent(eventType: string, payload: Record<string, unknown>) {
  const chatId = process.env.TELEGRAM_DEFAULT_CHAT_ID;
  if (!chatId || !process.env.TELEGRAM_BOT_TOKEN) return;

  switch (eventType) {
    case "ApprovalRequested": {
      await notifyTelegram({
        chatId,
        message: `<b>Approval requested</b>\n${payload.title ?? "Plan ready for review"}`,
        link: deepLink("/approvals"),
      });
      break;
    }
    case "TaskCompleted": {
      await notifyTelegram({
        chatId,
        message: `<b>Task completed</b>\nTask ${(payload.taskId as string)?.slice(0, 8)}…`,
        link: deepLink(`/projects/${payload.projectId ?? ""}`),
      });
      break;
    }
    case "TaskFailed": {
      await notifyTelegram({
        chatId,
        message: `<b>Task failed</b>\nTask ${(payload.taskId as string)?.slice(0, 8)}…`,
        link: deepLink("/events"),
      });
      break;
    }
  }
}
