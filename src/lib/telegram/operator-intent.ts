import { AgentRole } from "@/generated/prisma/client";

export type OperatorIntent =
  | { action: "queue_wave" }
  | { action: "approve_requirements" }
  | { action: "approve_architecture" }
  | { action: "project_creation_hint" }
  | {
      action: "create_task";
      title: string;
      description: string;
      ownerRole: AgentRole;
      acceptanceCriteria?: string;
    }
  | { action: "session_end" }
  | { action: "chat_only"; reason: string };

const NEW_PROJECT_PATTERNS =
  /(?:новый\s+проект|new\s+project|создай\s+проект|create\s+project|начн(?:ем|ём|и)?\s+(?:делать\s+)?(?:с\s+тобой\s+)?(?:новый\s+)?проект|давай\s+(?:начн(?:ем|ём|и)?|делать)\s+(?:с\s+тобой\s+)?(?:новый\s+)?проект|start\s+(?:a\s+)?new\s+project)/i;

export function formatProjectCreationHint(appUrl: string): string {
  return [
    "Проекты создаются только вручную в UI — оркестратор из чата их не заводит.",
    "",
    `1. ${appUrl}/projects → Create Project`,
    "2. Имя, путь к репо, описание",
    "3. Подключите чат: /project <id>",
    "",
    "Дальше: Plan → G1 approve → G2 approve → /run или рабочая команда.",
  ].join("\n");
}

const WAVE_PATTERNS =
  /^(?:запусти\s+волн|run\s+wave|queue\s+wave|\/run\b|волну\s+в\s+очеред|launch\s+wave)/i;

const APPROVE_REQUIREMENTS_PATTERNS =
  /^(?:approve(?:\s+(?:the\s+)?(?:requirements(?:\s+brief)?|brief|g1))|(?:одобр(?:и|ить|ю)|утверд(?:и|ить|ю))(?:\s+(?:требования|бриф|requirements(?:\s+brief)?|g1)))/i;

const APPROVE_ARCHITECTURE_PATTERNS =
  /^(?:approve(?:\s+(?:the\s+)?(?:architecture|arch(?:itecture)?(?:\s+package)?|task(?:\s+breakdown)?|g2))|(?:одобр(?:и|ить|ю)|утверд(?:и|ить|ю))(?:\s+(?:архитектур(?:у|а)|architecture|g2)))/i;

const CHAT_ONLY_PATTERNS =
  /^(?:статус|status|help|помощь|\?|что\s+блокирует|what\s+blocks|какой\s+прогресс|what(?:'s|\s+is)\s+the\s+status)/i;

/** Operator closing the session — not a work order. */
const SESSION_WRAP_PATTERNS =
  /(?:думаю\s+пока|на\s+сегодня\s+(?:вс[её]|all|хватит|законч)|done\s+for\s+(?:today|now)|that(?:'s|\s+is)\s+all\s+(?:for\s+)?(?:today|now)|signing?\s+off|до\s+завтра|спасибо[\s,]+(?:на\s+сегодня|за\s+(?:сегодня|работу))|thanks?\s+(?:for\s+today|(?:and\s+)?good\s*night))/i;

const CONVERSATIONAL_PATTERNS =
  /^(?:ок(?:ей)?|ok(?:ay)?|да|yes|нет|no|спасибо|thanks|thank\s+you|благодар|понятно|ясно|хорошо|ладно|согласен|согласна|принято|fine|cool|👍|🙂|😊|🤝|отлично|great|nice|ага|угу)(?:[.!?…\s]|$)/i;

const WORK_ORDER_PATTERNS =
  /(?:почини|fix|сделай|implement|добавь|add|создай|create|делай|bridge|начн|start|сделать|нужно|надо|собери|build|refactor|обнови|update|убери|remove|исправь|устрани)/i;

export function inferOwnerRole(message: string): AgentRole {
  const lower = message.toLowerCase();
  if (/frontend|ui|react|css|страниц|компонент|office|floor\s*comms/i.test(lower)) {
    return AgentRole.FRONTEND;
  }
  if (/backend|api|баз|database|endpoint|worker|orchestr/i.test(lower)) {
    return AgentRole.BACKEND;
  }
  if (/test|qa|тест/i.test(lower)) {
    return AgentRole.QA;
  }
  if (/deploy|devops|docker|ci\b|infra/i.test(lower)) {
    return AgentRole.DEVOPS;
  }
  if (/doc|readme|документ/i.test(lower)) {
    return AgentRole.DOCS;
  }
  if (/architect|архитект/i.test(lower)) {
    return AgentRole.ARCHITECT;
  }
  if (/telegram|бот|bot|notify/i.test(lower)) {
    return AgentRole.BACKEND;
  }
  return AgentRole.TECH_LEAD;
}

function extractTitle(message: string): string {
  const firstLine = message.split(/\n/)[0]?.trim() ?? message;
  const sentence = firstLine.split(/[.!?]/)[0]?.trim() ?? firstLine;
  const cleaned = sentence.replace(/^(?:пожалуйста|please|надо|нужно)\s+/i, "").trim();
  const title = cleaned.length > 0 ? cleaned : message.trim();
  return title.length > 120 ? `${title.slice(0, 117)}…` : title;
}

export function parseOperatorIntent(message: string): OperatorIntent {
  const trimmed = message.trim();
  if (!trimmed) {
    return { action: "chat_only", reason: "empty" };
  }

  if (WAVE_PATTERNS.test(trimmed)) {
    return { action: "queue_wave" };
  }

  if (APPROVE_REQUIREMENTS_PATTERNS.test(trimmed)) {
    return { action: "approve_requirements" };
  }

  if (APPROVE_ARCHITECTURE_PATTERNS.test(trimmed)) {
    return { action: "approve_architecture" };
  }

  if (NEW_PROJECT_PATTERNS.test(trimmed)) {
    return { action: "project_creation_hint" };
  }

  if (CHAT_ONLY_PATTERNS.test(trimmed)) {
    return { action: "chat_only", reason: "status_or_help" };
  }

  if (SESSION_WRAP_PATTERNS.test(trimmed)) {
    return { action: "session_end" };
  }

  if (CONVERSATIONAL_PATTERNS.test(trimmed)) {
    return { action: "chat_only", reason: "conversational" };
  }

  if (WORK_ORDER_PATTERNS.test(trimmed)) {
    return {
      action: "create_task",
      title: extractTitle(trimmed),
      description: trimmed,
      ownerRole: inferOwnerRole(trimmed),
      acceptanceCriteria: `Operator command via Telegram:\n${trimmed}`,
    };
  }

  return { action: "chat_only", reason: "no_work_order" };
}
