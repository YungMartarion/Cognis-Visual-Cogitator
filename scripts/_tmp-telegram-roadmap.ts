import "dotenv/config";
import { chunkTelegramText, sendTelegramPlainMessage } from "../src/lib/telegram/send-message";

const chatId = process.env.TELEGRAM_DEFAULT_CHAT_ID ?? "383002472";

const text = `Root Orchestrator — что делать дальше

Проверил БД и репо. Картина такая:

Сделано (Wave 1 · Operator UX):
• Floor Comms — реальные события оркестрации, лимит 100
• Telegram-чат = команда к делу + история в Control Plane
• In-app chat, achievements (20), office strip
• Проект «Cognis Visual Cogitator» — COMPLETED (8/8 задач)

Главный gap:
Telegram сейчас идёт через chat SDK (Agent.prompt), но не создаёт задачи и не запускает wave. Приказ «почини X» меняет репо только если SDK реально правит код — без связи с kanban, Floor Comms wave-событиями и метриками.

Следующий flow — Wave 2: Operator Command Loop

1) Telegram → Orchestration bridge (приоритет №1)
Текст из Telegram → разбор intent → task/epic в проекте → assign + queueWave (или spawn subagent). Ответ в TG + событие в Floor Comms.

2) Дополнить ленту и notify
AgentMessageSent/Received и AchievementUnlocked в Floor Comms + Telegram notify. Сейчас лента только wave/run/review.

3) Стабилизация
Один worker (dev:all). Закоммитить operator-layer diff. Demo Project застрял: AWAITING_APPROVAL без ApprovalRequest — починить или удалить.

4) Wave 3 · Post-MVP
Новый epic на Cognis (multi-workspace, webhook вместо polling, RBAC) — после замыкания п.1–2.

Рекомендую начать с п.1 — это то, что вы просили: «пишу в Telegram = дело делается в волне».

Напишите «делай bridge» — начну Wave 2.`;

async function main() {
  for (const chunk of chunkTelegramText(text)) {
    const result = await sendTelegramPlainMessage(chatId, chunk);
    console.log(JSON.stringify(result, null, 2));
  }
}

main().catch(console.error);
