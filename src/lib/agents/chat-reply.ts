import { Agent, CursorAgentError, type AgentOptions } from "@cursor/sdk";
import { AgentRole, ArtifactType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCursorConfig } from "@/lib/orchestration/cursor-config";
import { roleGuidance } from "@/lib/agents/role-guidance";

export type ChatChannel = "app" | "telegram";

export interface ChatContext {
  agentId: string;
  agentRole: AgentRole;
  agentDisplayName: string;
  projectId: string;
  projectName: string;
  operatorMessage: string;
  channel: ChatChannel;
  orchestrationContext?: string;
  recentMessages: { direction: string; content: string }[];
  currentTask: { title: string; lifecycle: string } | null;
  memories: { key: string; content: string }[];
}

function buildSimulatedReply(ctx: ChatContext): string {
  const taskLine = ctx.currentTask
    ? `Сейчас в работе «${ctx.currentTask.title}» (${ctx.currentTask.lifecycle}). `
    : "Активной задачи нет — могу обсудить план и следующие шаги. ";

  const memoryHint =
    ctx.memories.length > 0
      ? `\n\nКонтекст: ${ctx.memories[0].content.slice(0, 160)}…`
      : "";

  const guidance = roleGuidance(ctx.agentRole);
  const channelNote =
    ctx.channel === "telegram"
      ? "Telegram-сообщение = команда к делу. Выполняю и отчитываюсь; история в Control Plane."
      : "Продолжайте диалог здесь — я помню предыдущие сообщения в этой ветке.";

  return [
    `${ctx.agentDisplayName} · ${ctx.agentRole}`,
    "",
    `${taskLine}${channelNote}`,
    "",
    `По вашему сообщению: ${ctx.operatorMessage.slice(0, 400)}${ctx.operatorMessage.length > 400 ? "…" : ""}`,
    "",
    `Как ${ctx.agentRole}: ${guidance}`,
    memoryHint,
    "",
    ctx.channel === "telegram"
      ? "Telegram = прямой приказ: делаю в репозитории, координирую волну, разблокирую задачи."
      : "Чтобы запустить реальную работу в репозитории — нужен Plan → Approve → Wave. В чате могу координировать, уточнять и предлагать шаги.",
    "",
    "[simulated · без CURSOR_API_KEY]",
  ].join("\n");
}

function buildChatPrompt(ctx: ChatContext): string {
  const history = ctx.recentMessages
    .slice(-16)
    .map((m) =>
      m.direction === "OPERATOR_TO_AGENT"
        ? `Operator: ${m.content}`
        : `Agent: ${m.content}`,
    )
    .join("\n");

  const memoryBlock =
    ctx.memories.length > 0
      ? ctx.memories.map((m) => `- ${m.key}: ${m.content.slice(0, 200)}`).join("\n")
      : "(none)";

  const channelLabel =
    ctx.channel === "telegram"
      ? "Telegram (mobile operator chat — same thread as Control Plane)"
      : "Control Plane in-app chat";

  return [
    `You are **${ctx.agentDisplayName}** (${ctx.agentRole}) in Cognis Visual Cogitator.`,
    "",
    `Project: ${ctx.projectName}`,
    ctx.currentTask
      ? `Current task: ${ctx.currentTask.title} (${ctx.currentTask.lifecycle})`
      : "Current task: none",
    `Channel: ${channelLabel}`,
    "",
    "## Role guidance",
    roleGuidance(ctx.agentRole),
    "",
    "## Recent memory",
    memoryBlock,
    "",
    "## Recent chat",
    history || "(empty)",
    "",
    "## Operator message",
    ctx.operatorMessage,
    "",
    ...(ctx.orchestrationContext
      ? ["## Orchestration (already executed)", ctx.orchestrationContext, ""]
      : []),
    ...(ctx.channel === "telegram"
      ? [
          "The operator writes from Telegram.",
          "Work orders use explicit verbs (сделай, fix, queue wave, approve, …) or slash commands.",
          "Session wrap-up, thanks, and short acks are NOT work orders — acknowledge and pause, do not queue tasks.",
          "When orchestration context is present, align your reply with what actually happened (no extra promises).",
          "The orchestration block is shown separately to the operator — do not repeat those facts; add interpretation and next steps only.",
          "Execute real work orders: edit the repo, investigate blockers, plan waves, assign follow-ups.",
          "Do not reply with plans-only or ask for approval unless the request is genuinely ambiguous or destructive.",
          "After acting, summarize what you did, what changed, and what is next.",
          "Use the recent chat for continuity; answer follow-ups in context.",
          "Respond in the same language the operator used when possible.",
          "Format for Telegram: plain text, short paragraphs, no markdown tables.",
        ]
      : [
          "Have a full, natural conversation with the operator — like a senior engineering partner, not a status bot.",
          "Use the recent chat for continuity; answer follow-ups in context.",
          "You may discuss scope, plans, dependencies, blockers, and next steps. You cannot modify the repo or start orchestrated runs without explicit approval — mention that briefly only when relevant.",
          "Respond in the same language the operator used when possible.",
          "Format for in-app chat: clear markdown is fine.",
        ]),
  ].join("\n");
}

async function resolveWorkspaceCwd(projectId: string, fallback: string): Promise<string> {
  const repo = await prisma.repo.findFirst({
    where: { projectId, localPath: { not: null } },
    orderBy: { createdAt: "asc" },
  });
  return repo?.localPath?.trim() || fallback;
}

async function buildChatAgentOptions(
  projectId: string,
  displayName: string,
): Promise<AgentOptions> {
  const config = getCursorConfig();
  const base: AgentOptions = {
    apiKey: config.apiKey!,
    model: { id: config.model },
    name: `${displayName} · chat`.slice(0, 120),
    local: { settingSources: [] },
  };

  if (config.runtime === "cloud") {
    const repos = await prisma.repo.findMany({
      where: { projectId, url: { not: null } },
      orderBy: { createdAt: "asc" },
    });
    const cloudRepos = repos
      .filter((r) => r.url?.trim())
      .map((r) => ({ url: r.url!.trim(), startingRef: r.branch || "main" }));

    if (cloudRepos.length === 0) {
      throw new Error("Cloud runtime requires a project repo URL.");
    }

    return { ...base, local: undefined, cloud: { repos: cloudRepos, skipReviewerRequest: true } };
  }

  const cwd = await resolveWorkspaceCwd(projectId, config.localCwd);
  return { ...base, local: { cwd, settingSources: [] } };
}

export async function generateAgentChatReply(ctx: ChatContext): Promise<{
  content: string;
  source: "cursor-sdk" | "simulated";
  artifactTitle?: string;
}> {
  const config = getCursorConfig();

  if (!config.configured) {
    return {
      content: buildSimulatedReply(ctx),
      source: "simulated",
      artifactTitle: `Chat reply: ${ctx.operatorMessage.slice(0, 60)}`,
    };
  }

  try {
    const prompt = buildChatPrompt(ctx);
    const options = await buildChatAgentOptions(ctx.projectId, ctx.agentDisplayName);
    const result = await Agent.prompt(prompt, options);
    const content =
      result.result?.trim() ||
      `Cursor run ${result.id} finished (${result.status}). No text output.`;

    return {
      content,
      source: "cursor-sdk",
      artifactTitle: `Chat reply (SDK): ${ctx.operatorMessage.slice(0, 60)}`,
    };
  } catch (err) {
    const message =
      err instanceof CursorAgentError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err);

    return {
      content: [
        `[Cursor SDK error] ${message}`,
        "",
        buildSimulatedReply(ctx),
      ].join("\n"),
      source: "simulated",
      artifactTitle: `Chat reply (fallback): ${ctx.operatorMessage.slice(0, 60)}`,
    };
  }
}

export function chatArtifactType(): ArtifactType {
  return ArtifactType.LOG;
}
