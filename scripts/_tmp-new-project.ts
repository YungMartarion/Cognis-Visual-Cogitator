import "dotenv/config";
import { sendOperatorMessage } from "../src/lib/agents/chat-service";
import {
  bootstrapOperatorProject,
  formatProjectBootstrapSummary,
} from "../src/lib/projects/service";
import { setTelegramActiveProject } from "../src/lib/telegram/operator-session";
import {
  chunkTelegramText,
  sendTelegramPlainMessage,
  withTelegramTyping,
} from "../src/lib/telegram/send-message";

const chatId = process.env.TELEGRAM_DEFAULT_CHAT_ID?.trim() ?? "383002472";
const operatorMessage = "Давай начнем делать с тобой новый проект";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

async function main() {
  await sendTelegramPlainMessage(chatId, "Принял. Создаю проект…");

  const boot = await bootstrapOperatorProject({
    name: `Operator Project ${new Date().toISOString().slice(0, 10)}`,
    description: operatorMessage,
  });

  await setTelegramActiveProject(chatId, boot.project.id);

  const bootstrapSummary = formatProjectBootstrapSummary(boot);

  const result = await withTelegramTyping(chatId, () =>
    sendOperatorMessage(boot.orchestrator.id, operatorMessage, {
      channel: "telegram",
      orchestrationContext: bootstrapSummary,
    }),
  );

  const link = `${APP_URL}/agents/${boot.orchestrator.id}`;
  const footer = `\n\n— ${boot.orchestrator.displayName} · ${link}`;
  const body = `${bootstrapSummary}\n\n${result.agentMessage.content}${footer}`;

  for (const chunk of chunkTelegramText(body)) {
    await sendTelegramPlainMessage(chatId, chunk);
  }

  console.log(
    JSON.stringify(
      {
        projectId: boot.project.id,
        projectName: boot.project.name,
        status: boot.project.status,
        orchestratorId: boot.orchestrator.id,
        plan: boot.plan,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
