import { prisma } from "@/lib/prisma";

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

export function chunkTelegramText(text: string, maxLen = 4000): string[] {
  if (text.length <= maxLen) return [text];

  const chunks: string[] = [];
  let rest = text;
  while (rest.length > maxLen) {
    let splitAt = rest.lastIndexOf("\n", maxLen);
    if (splitAt < maxLen * 0.5) splitAt = maxLen;
    chunks.push(rest.slice(0, splitAt));
    rest = rest.slice(splitAt).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

export async function sendTelegramTyping(chatId: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;

  await fetch(`https://api.telegram.org/bot${token}/sendChatAction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action: "typing" }),
  }).catch(() => {});
}

/** Keep Telegram "typing…" alive while a long async handler runs. */
export async function withTelegramTyping<T>(
  chatId: string,
  fn: () => Promise<T>,
  intervalMs = 4000,
): Promise<T> {
  await sendTelegramTyping(chatId);
  const interval = setInterval(() => {
    void sendTelegramTyping(chatId);
  }, intervalMs);

  try {
    return await fn();
  } finally {
    clearInterval(interval);
  }
}

export async function sendTelegramHtmlMessage(
  chatId: string,
  text: string,
  link?: string,
) {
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

  const data = (await res.json()) as { ok?: boolean; description?: string };

  await logInteraction({
    direction: "outbound",
    chatId,
    payload: { text: body.slice(0, 500), ok: data.ok ?? false, error: data.description },
    deepLink: link,
  });

  if (!data.ok) {
    console.warn("[telegram] send failed:", data.description ?? res.status);
  }

  return data;
}

export async function sendTelegramPlainMessage(chatId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  const data = (await res.json()) as { ok?: boolean; description?: string };

  await logInteraction({
    direction: "outbound",
    chatId,
    payload: { text: text.slice(0, 500), ok: data.ok ?? false, error: data.description },
  });

  if (!data.ok) {
    console.warn("[telegram] send failed:", data.description ?? res.status);
  }

  return data;
}
