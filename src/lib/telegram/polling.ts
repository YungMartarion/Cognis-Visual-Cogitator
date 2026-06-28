import { handleTelegramUpdate } from "@/lib/telegram/bot";

let polling = false;

export function startTelegramPolling() {
  if (polling) return;
  if (process.env.TELEGRAM_POLLING !== "true") return;

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("[telegram] TELEGRAM_POLLING=true but TELEGRAM_BOT_TOKEN is missing");
    return;
  }

  polling = true;
  let offset = 0;

  console.log("[telegram] long-polling mode enabled");

  const poll = async () => {
    if (!polling) return;

    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/getUpdates?offset=${offset}&timeout=25`,
      );
      const data = (await res.json()) as {
        ok: boolean;
        result?: { update_id: number }[];
      };

      if (data.ok && data.result) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          await handleTelegramUpdate(
            update as Parameters<typeof handleTelegramUpdate>[0],
          );
        }
      }
    } catch (err) {
      console.warn("[telegram] poll error:", err);
    }

    setTimeout(() => void poll(), 500);
  };

  void poll();
}

export function stopTelegramPolling() {
  polling = false;
}
