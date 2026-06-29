import "dotenv/config";

const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_DEFAULT_CHAT_ID ?? "383002472";

const text = `Root Orchestrator на связи. Готов.

Telegram = команда к делу. Пишите задачу обычным текстом — делаю в репо и отвечаю сюда.

Проверено:
• бот @cornus_coginator_bot активен
• worker с polling запущен
• chat_id привязан
• ответы идут в этот чат

Дайте первую задачу.`;

async function main() {
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN missing");

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
