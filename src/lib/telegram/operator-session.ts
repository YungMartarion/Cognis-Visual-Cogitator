import { prisma } from "@/lib/prisma";

const activeProjectByChat = new Map<string, string>();

export async function setTelegramActiveProject(
  chatId: string,
  projectId: string,
): Promise<void> {
  activeProjectByChat.set(chatId, projectId);

  await prisma.telegramInteraction.create({
    data: {
      direction: "internal",
      chatId,
      command: "active_project",
      payload: { projectId },
    },
  });
}

export async function clearTelegramActiveProject(chatId: string): Promise<void> {
  activeProjectByChat.delete(chatId);

  await prisma.telegramInteraction.create({
    data: {
      direction: "internal",
      chatId,
      command: "active_project_cleared",
      payload: {},
    },
  });
}

export async function clearTelegramSessionsForProject(
  projectId: string,
): Promise<number> {
  let cleared = 0;

  for (const [chatId, activeId] of activeProjectByChat.entries()) {
    if (activeId === projectId) {
      await clearTelegramActiveProject(chatId);
      cleared++;
    }
  }

  const interactions = await prisma.telegramInteraction.findMany({
    where: { command: "active_project" },
    orderBy: { createdAt: "desc" },
    select: { chatId: true, payload: true },
  });

  const seenChats = new Set<string>();
  for (const row of interactions) {
    if (seenChats.has(row.chatId)) continue;
    seenChats.add(row.chatId);

    const activeId = (row.payload as { projectId?: string } | null)?.projectId;
    if (activeId !== projectId) continue;
    if (activeProjectByChat.has(row.chatId)) continue;

    await clearTelegramActiveProject(row.chatId);
    cleared++;
  }

  return cleared;
}

export async function resolveTelegramActiveProject(
  chatId: string,
): Promise<string | null> {
  const cached = activeProjectByChat.get(chatId);
  if (cached) return cached;

  const last = await prisma.telegramInteraction.findFirst({
    where: { chatId, command: "active_project" },
    orderBy: { createdAt: "desc" },
    select: { payload: true },
  });

  const projectId = (last?.payload as { projectId?: string } | null)?.projectId;
  if (projectId) {
    activeProjectByChat.set(chatId, projectId);
    return projectId;
  }

  return null;
}
