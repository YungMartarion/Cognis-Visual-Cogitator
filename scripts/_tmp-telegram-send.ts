import "dotenv/config";
import { chunkTelegramText, sendTelegramPlainMessage } from "../src/lib/telegram/send-message";

const chatId = "383002472";
const text = `Принял — ответы теперь идут в Telegram.

Что сделано:
• Зеркалирование: каждый ответ из Control Plane дублируется сюда, если chat_id зарегистрирован
• Ваш chat_id (383002472) записан в TELEGRAM_DEFAULT_CHAT_ID — уведомления не потеряются после рестарта worker

Как пользоваться:
• Пишите здесь или в @cornus_coginator_bot — одна история, ответ приходит в оба канала
• Из Telegram текст = команда к делу (правки, волны, разблокировка)
• Из Control Plane — диалог и план; репо/волна после явного approve

Перезапустите worker (npm run dev:all), чтобы подхватить зеркалирование.

Напишите сюда или в бота — проверим цепочку.`;

for (const chunk of chunkTelegramText(text)) {
  const result = await sendTelegramPlainMessage(chatId, chunk);
  console.log(JSON.stringify(result, null, 2));
}
