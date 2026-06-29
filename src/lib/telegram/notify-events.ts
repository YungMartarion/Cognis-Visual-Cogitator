const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

function deepLink(path: string) {
  return `${APP_URL}${path}`;
}

function shortId(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  return value.length > 8 ? `${value.slice(0, 8)}…` : value;
}

export function formatEventNotification(
  eventType: string,
  payload: Record<string, unknown>,
): { text: string; link?: string } | null {
  const projectId =
    typeof payload.projectId === "string" ? payload.projectId : undefined;
  const taskHint = shortId(payload.taskId);
  const projectLink = projectId ? deepLink(`/projects/${projectId}`) : deepLink("/");

  switch (eventType) {
    case "ApprovalRequested":
      return {
        text: `<b>Approval requested</b>\n${payload.title ?? "Plan ready for review"}`,
        link: deepLink("/approvals"),
      };
    case "ApprovalGranted":
      return {
        text: "<b>Approval granted</b>\nWave unlocked",
        link: projectLink,
      };
    case "WaveQueued":
      return {
        text: `<b>Wave queued</b>${taskHint ? `\nTask ${taskHint}` : ""}`,
        link: projectLink,
      };
    case "AgentAssigned":
      return {
        text: `<b>Task assigned</b>${taskHint ? `\nTask ${taskHint}` : ""}`,
        link: projectLink,
      };
    case "AgentStarted":
      return {
        text: `<b>Agent started</b>${taskHint ? `\nTask ${taskHint}` : ""}`,
        link: projectLink,
      };
    case "ReviewRequested":
      return {
        text: `<b>Review requested</b>${taskHint ? `\nTask ${taskHint}` : ""}`,
        link: projectLink,
      };
    case "ReviewRejected":
      return {
        text: `<b>Review rejected</b> — needs rework${taskHint ? `\nTask ${taskHint}` : ""}`,
        link: deepLink("/events"),
      };
    case "TaskCompleted":
      return {
        text: `<b>Task completed</b>${taskHint ? `\nTask ${taskHint}` : ""}`,
        link: projectLink,
      };
    case "TaskFailed":
      return {
        text: `<b>Task failed</b>${taskHint ? `\nTask ${taskHint}` : ""}`,
        link: deepLink("/events"),
      };
    case "TaskCreated": {
      const title = typeof payload.title === "string" ? payload.title : "New task";
      return {
        text: `<b>Task created</b>\n${title}`,
        link: projectLink,
      };
    }
    case "OperatorCommandReceived": {
      const preview =
        typeof payload.preview === "string" ? payload.preview.slice(0, 120) : "Command";
      return {
        text: `<b>Operator command</b>\n${preview}`,
        link: projectLink,
      };
    }
    default:
      return null;
  }
}

export const TELEGRAM_NOTIFY_EVENT_TYPES = new Set([
  "ApprovalRequested",
  "ApprovalGranted",
  "WaveQueued",
  "AgentAssigned",
  "AgentStarted",
  "ReviewRequested",
  "ReviewRejected",
  "TaskCompleted",
  "TaskFailed",
  "TaskCreated",
  "OperatorCommandReceived",
]);

/** Events already folded into the inline Telegram orchestrator reply — skip duplicate push. */
const TELEGRAM_INLINE_REPLY_SOURCES = new Set(["telegram", "telegram-session-end"]);

export function shouldSkipTelegramNotify(
  eventType: string,
  payload: Record<string, unknown>,
): boolean {
  const source = typeof payload.source === "string" ? payload.source : undefined;
  if (!source || !TELEGRAM_INLINE_REPLY_SOURCES.has(source)) return false;

  switch (eventType) {
    case "OperatorCommandReceived":
    case "TaskCreated":
    case "WaveQueued":
    case "ApprovalGranted":
      return true;
    default:
      return false;
  }
}
