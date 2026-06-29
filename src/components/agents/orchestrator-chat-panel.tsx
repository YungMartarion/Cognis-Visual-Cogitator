"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { MessageDirection } from "@/generated/prisma/client";
import type {
  ProjectActivityRun,
  ProjectActivityTask,
} from "@/lib/orchestration/activity-queries";

interface ChatMessage {
  id: string;
  direction: MessageDirection;
  content: string;
  createdAt: string;
}

interface OrchestrationBlock {
  id: string;
  summary: string;
  createdAt: string;
}

interface OrchestratorChatPanelProps {
  projectId: string;
  projectName: string;
  orchestratorId: string;
  orchestratorName: string;
  initialMessages?: ChatMessage[];
  initialActivity?: {
    tasks: ProjectActivityTask[];
    runs: ProjectActivityRun[];
  };
}

function formatTimestamp(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function lifecycleIcon(lifecycle: string) {
  switch (lifecycle) {
    case "IN_PROGRESS":
    case "RUNNING":
      return "●";
    case "QUEUED":
    case "ASSIGNED":
      return "○";
    case "IN_REVIEW":
      return "◐";
    case "DONE":
    case "COMPLETED":
      return "✓";
    case "FAILED":
      return "✗";
    default:
      return "·";
  }
}

function ActivityCard({
  tasks,
  runs,
}: {
  tasks: ProjectActivityTask[];
  runs: ProjectActivityRun[];
}) {
  if (tasks.length === 0 && runs.length === 0) return null;

  return (
    <div className="orchestrator-activity-card" role="status" aria-live="polite">
      <div className="orchestrator-activity-header">
        <span className="font-mono text-[9px] uppercase tracking-wider text-matrix">
          Activity · Активность
        </span>
      </div>
      <ul className="orchestrator-activity-list">
        {runs.map((run) => (
          <li key={`run-${run.id}`} className="orchestrator-activity-row">
            <span
              className={`orchestrator-activity-icon ${run.status === "RUNNING" ? "status-pulse" : ""}`}
              aria-hidden
            >
              {lifecycleIcon(run.status)}
            </span>
            <span className="orchestrator-activity-label">
              <span className="text-matrix">{run.agent.role}</span>
              {run.task ? (
                <>
                  {" · "}
                  <span>{run.task.title}</span>
                </>
              ) : null}
            </span>
            <span className="font-mono text-[9px] uppercase text-muted">
              {run.status}
            </span>
          </li>
        ))}
        {tasks
          .filter((t) => !runs.some((r) => r.task?.id === t.id))
          .map((task) => (
            <li key={`task-${task.id}`} className="orchestrator-activity-row">
              <span
                className={`orchestrator-activity-icon ${task.lifecycle === "IN_PROGRESS" ? "status-pulse" : ""}`}
                aria-hidden
              >
                {lifecycleIcon(task.lifecycle)}
              </span>
              <span className="orchestrator-activity-label">
                <span className="text-matrix">
                  {task.owner?.role ?? "TASK"}
                </span>
                {" · "}
                <span>{task.title}</span>
              </span>
              <span className="font-mono text-[9px] uppercase text-muted">
                {task.lifecycle}
              </span>
            </li>
          ))}
      </ul>
    </div>
  );
}

type TimelineItem =
  | { kind: "message"; data: ChatMessage }
  | { kind: "orchestration"; data: OrchestrationBlock };

export function OrchestratorChatPanel({
  projectId,
  projectName,
  orchestratorId,
  orchestratorName,
  initialMessages = [],
  initialActivity = { tasks: [], runs: [] },
}: OrchestratorChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [orchestrationBlocks, setOrchestrationBlocks] = useState<OrchestrationBlock[]>([]);
  const [activity, setActivity] = useState(initialActivity);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(initialMessages.length === 0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSource, setLastSource] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const apiBase = `/api/projects/${projectId}/orchestrator/messages`;

  const loadThread = useCallback(async () => {
    try {
      const data = await fetchJson<{
        messages: ChatMessage[];
        activity: { tasks: ProjectActivityTask[]; runs: ProjectActivityRun[] };
      }>(apiBase);
      setMessages(data.messages);
      setActivity(data.activity);
      setError(null);
    } catch {
      setError("Не удалось загрузить чат / failed to load chat");
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useRealtimeRefresh(() => {
    void loadThread();
  }, `aggregate:${orchestratorId}`);

  useRealtimeRefresh(() => {
    void loadThread();
  }, `project:${projectId}`);

  useEffect(() => {
    if (initialMessages.length > 0) return;
    void loadThread();
  }, [initialMessages.length, loadThread]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, orchestrationBlocks, activity]);

  const timeline: TimelineItem[] = [
    ...messages.map((m): TimelineItem => ({ kind: "message", data: m })),
    ...orchestrationBlocks.map((b): TimelineItem => ({ kind: "orchestration", data: b })),
  ].sort(
    (a, b) =>
      new Date(a.data.createdAt).getTime() - new Date(b.data.createdAt).getTime(),
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setError(null);

    const optimistic: ChatMessage = {
      id: `opt-${Date.now()}`,
      direction: "OPERATOR_TO_AGENT",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft("");

    try {
      const data = await fetchJson<{
        operatorMessage: ChatMessage;
        agentMessage: ChatMessage;
        source: string;
        bridgeSummary?: string;
        orchestrationBlock?: string;
        activity: { tasks: ProjectActivityTask[]; runs: ProjectActivityRun[] };
      }>(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });

      setLastSource(data.source);
      setActivity(data.activity);

      if (data.bridgeSummary?.trim()) {
        setOrchestrationBlocks((prev) => [
          ...prev,
          {
            id: `orch-${Date.now()}`,
            summary: data.bridgeSummary!.trim(),
            createdAt: new Date().toISOString(),
          },
        ]);
      }

      setMessages((prev) => {
        const withoutOpt = prev.filter((m) => m.id !== optimistic.id);
        const hasOp = withoutOpt.some((m) => m.id === data.operatorMessage.id);
        const next = hasOp ? withoutOpt : [...withoutOpt, data.operatorMessage];
        return [...next, data.agentMessage];
      });
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setDraft(text);
      setError(err instanceof Error ? err.message : "Ошибка отправки / send failed");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="orchestrator-chat">
      <div className="orchestrator-chat-header">
        <div>
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Root Orchestrator · {projectName}
          </h3>
          <p className="mt-0.5 font-mono text-[10px] text-muted">
            Agent workflow · bridge-first · {orchestratorName}
          </p>
        </div>
        {lastSource ? (
          <span className="font-mono text-[9px] uppercase text-muted">
            {lastSource === "cursor-sdk" ? "Cursor SDK" : "simulated"}
          </span>
        ) : null}
      </div>

      <div
        ref={listRef}
        className="orchestrator-chat-messages"
        aria-live="polite"
        aria-label={`Orchestrator chat for ${projectName}`}
      >
        {loading ? (
          <p className="font-mono text-xs text-muted">Загрузка… / Loading…</p>
        ) : timeline.length === 0 && activity.tasks.length === 0 && activity.runs.length === 0 ? (
          <p className="font-mono text-xs text-muted">
            Опишите задачу — orchestrator создаст work order, поставит в волну и покажет активность агентов.
            <br />
            Describe work — orchestrator will bridge tasks, queue waves, and show live agent activity.
          </p>
        ) : (
          <>
            {timeline.map((item) => {
              if (item.kind === "orchestration") {
                return (
                  <div
                    key={item.data.id}
                    className="orchestrator-orchestration-block"
                  >
                    <div className="orchestrator-orchestration-meta">
                      <span className="font-mono text-[9px] uppercase">
                        Orchestration · Оркестрация
                      </span>
                      <time
                        className="font-mono text-[9px] text-muted"
                        dateTime={item.data.createdAt}
                      >
                        {formatTimestamp(item.data.createdAt)}
                      </time>
                    </div>
                    <pre className="orchestrator-orchestration-body">
                      {item.data.summary}
                    </pre>
                  </div>
                );
              }

              const msg = item.data;
              const isOperator = msg.direction === "OPERATOR_TO_AGENT";
              return (
                <div
                  key={msg.id}
                  className={`agent-chat-bubble ${isOperator ? "agent-chat-bubble-operator" : "agent-chat-bubble-agent"}`}
                >
                  <div className="agent-chat-bubble-meta">
                    <span className="font-mono text-[9px] uppercase">
                      {isOperator ? "Оператор / Operator" : orchestratorName}
                    </span>
                    <time
                      className="font-mono text-[9px] text-muted"
                      dateTime={msg.createdAt}
                    >
                      {formatTimestamp(msg.createdAt)}
                    </time>
                  </div>
                  <p className="agent-chat-bubble-body whitespace-pre-wrap">{msg.content}</p>
                </div>
              );
            })}
            <ActivityCard tasks={activity.tasks} runs={activity.runs} />
          </>
        )}
        {sending ? (
          <p className="font-mono text-[10px] text-matrix-dim status-pulse">
            Orchestrator работает… / Working…
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="agent-chat-error font-mono text-[10px] text-danger">{error}</p>
      ) : null}

      <form onSubmit={handleSend} className="agent-chat-form">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Задача для orchestrator… / Work order for orchestrator…"
          rows={3}
          disabled={sending}
          className="agent-chat-input"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend(e);
            }
          }}
        />
        <div className="orchestrator-chat-footer">
          <span className="font-mono text-[9px] text-muted">
            Shift+Enter — новая строка · Work orders require explicit approval for gates
          </span>
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="agent-chat-send"
          >
            {sending ? "…" : "Отправить / Send"}
          </button>
        </div>
      </form>
    </div>
  );
}
