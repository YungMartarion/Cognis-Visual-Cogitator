import "dotenv/config";
import { chunkTelegramText, sendTelegramPlainMessage } from "../src/lib/telegram/send-message";

const chatId = process.env.TELEGRAM_DEFAULT_CHAT_ID ?? "383002472";
const text = `Wave 2 запущена — Telegram → Orchestration bridge готов.

Что теперь работает:
• Текст в Telegram = рабочий приказ
• Intent → задача (APPROVED) → queueWave
• События в Floor Comms: OperatorCommandReceived, TaskCreated, WaveQueued
• Ответ Orchestrator + статус оркестрации в этом чате

Примеры:
• «Добавь webhook для Telegram» — создаст задачу и поставит в волну
• «Запусти волну» — queueWave без новой задачи
• «Статус» — ответ без новой задачи

Перезапустите worker (npm run dev:all), чтобы подхватить bridge.

Напишите первую задачу — проверим цепочку.`;

async function main() {
  for (const chunk of chunkTelegramText(text)) {
    const result = await sendTelegramPlainMessage(chatId, chunk);
    console.log(JSON.stringify(result, null, 2));
  }
}

main().catch(console.error);
