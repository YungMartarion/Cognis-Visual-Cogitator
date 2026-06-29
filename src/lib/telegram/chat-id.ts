import { prisma } from "@/lib/prisma";

let cachedChatId: string | null = null;

export function registerTelegramChatId(chatId: string) {
  cachedChatId = chatId;
}

export async function resolveTelegramChatId(): Promise<string | null> {
  const fromEnv = process.env.TELEGRAM_DEFAULT_CHAT_ID?.trim();
  if (fromEnv) return fromEnv;

  if (cachedChatId) return cachedChatId;

  const last = await prisma.telegramInteraction.findFirst({
    where: { direction: "inbound" },
    orderBy: { createdAt: "desc" },
    select: { chatId: true },
  });

  if (last?.chatId) {
    cachedChatId = last.chatId;
    return last.chatId;
  }

  return null;
}

export async function getTelegramChatIdStatus() {
  const envChatId = process.env.TELEGRAM_DEFAULT_CHAT_ID?.trim() || null;
  const resolved = await resolveTelegramChatId();
  return {
    envChatId,
    resolvedChatId: resolved,
    source: envChatId ? "env" : resolved ? "registered" : "none",
  };
}
