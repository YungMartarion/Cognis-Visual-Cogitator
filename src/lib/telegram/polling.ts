import { handleTelegramUpdate } from "@/lib/telegram/bot";

let polling = false;

async function prepareTelegramPolling(token: string) {
  const res = await fetch(
    `https://api.telegram.org/bot${token}/deleteWebhook?drop_pending_updates=false`,
  );
  const data = (await res.json()) as { ok?: boolean; description?: string };
  if (!data.ok) {
    console.warn("[telegram] deleteWebhook failed:", data.description ?? res.status);
  }
}

export function startTelegramPolling() {
  if (polling) return;
  if (process.env.TELEGRAM_POLLING !== "true") {
    console.log("[telegram] polling disabled (set TELEGRAM_POLLING=true in .env)");
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("[telegram] TELEGRAM_POLLING=true but TELEGRAM_BOT_TOKEN is missing");
    return;
  }

  polling = true;
  let offset = 0;

  void prepareTelegramPolling(token)
    .then(() => {
      console.log("[telegram] long-polling mode enabled");
    })
    .catch((err) => {
      console.warn("[telegram] startup error:", err);
    });

  const poll = async () => {
    if (!polling) return;

    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/getUpdates?offset=${offset}&timeout=25&allowed_updates=${encodeURIComponent(JSON.stringify(["message"]))}`,
      );
      const data = (await res.json()) as {
        ok: boolean;
        description?: string;
        result?: { update_id: number }[];
      };

      if (!data.ok) {
        console.warn("[telegram] getUpdates failed:", data.description ?? res.status);
      } else if (data.result) {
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
