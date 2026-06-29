"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { AgentRole, MessageDirection } from "@/generated/prisma/client";
import { DiscoveryGateChecklist } from "@/components/discovery/discovery-gate-checklist";

interface ChatMessage {
  id: string;
  direction: MessageDirection;
  content: string;
  createdAt: string;
}

interface AgentChatPanelProps {
  agentId: string;
  agentName: string;
  agentRole?: AgentRole;
  projectId?: string;
  compact?: boolean;
  initialMessages?: ChatMessage[];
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

export function AgentChatPanel({
  agentId,
  agentName,
  agentRole,
  projectId,
  compact = false,
  initialMessages = [],
}: AgentChatPanelProps) {
  const showGateChecklist =
    projectId && (agentRole === "PM" || agentRole === "ARCHITECT");
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(initialMessages.length === 0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSource, setLastSource] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const loadMessages = useCallback(async () => {
    try {
      const data = await fetchJson<{ messages: ChatMessage[] }>(
        `/api/agents/${agentId}/messages`,
      );
      setMessages(data.messages);
      setError(null);
    } catch {
      setError("Не удалось загрузить чат / failed to load chat");
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useRealtimeRefresh(() => {
    void loadMessages();
  }, `aggregate:${agentId}`);

  useEffect(() => {
    if (initialMessages.length > 0) return;
    let active = true;
    void (async () => {
      try {
        const data = await fetchJson<{ messages: ChatMessage[] }>(
          `/api/agents/${agentId}/messages`,
        );
        if (!active) return;
        setMessages(data.messages);
        setError(null);
      } catch {
        if (active) setError("Не удалось загрузить чат / failed to load chat");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [agentId, initialMessages.length]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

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
      }>(`/api/agents/${agentId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });

      setLastSource(data.source);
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
    <div className={`agent-chat ${compact ? "agent-chat-compact" : ""}`}>
      <div className="agent-chat-header">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          {compact ? "Чат / Chat" : "Operator Chat · Чат с агентом"}
        </h3>
        {lastSource ? (
          <span className="font-mono text-[9px] uppercase text-muted">
            {lastSource === "cursor-sdk" ? "Cursor SDK" : "simulated"}
          </span>
        ) : null}
      </div>

      <div
        ref={listRef}
        className="agent-chat-messages"
        aria-live="polite"
        aria-label={`Chat with ${agentName}`}
      >
        {loading ? (
          <p className="font-mono text-xs text-muted">Загрузка… / Loading…</p>
        ) : messages.length === 0 ? (
          <p className="font-mono text-xs text-muted">
            Напишите агенту — ответ появится в потоке.
            <br />
            Send a message to start the conversation.
          </p>
        ) : (
          messages.map((msg) => {
            const isOperator = msg.direction === "OPERATOR_TO_AGENT";
            return (
              <div
                key={msg.id}
                className={`agent-chat-bubble ${isOperator ? "agent-chat-bubble-operator" : "agent-chat-bubble-agent"}`}
              >
                <div className="agent-chat-bubble-meta">
                  <span className="font-mono text-[9px] uppercase">
                    {isOperator ? "Оператор / Operator" : agentName}
                  </span>
                  <time className="font-mono text-[9px] text-muted" dateTime={msg.createdAt}>
                    {formatTimestamp(msg.createdAt)}
                  </time>
                </div>
                <p className="agent-chat-bubble-body whitespace-pre-wrap">{msg.content}</p>
              </div>
            );
          })
        )}
        {sending ? (
          <p className="font-mono text-[10px] text-matrix-dim status-pulse">
            Агент печатает… / Agent replying…
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="agent-chat-error font-mono text-[10px] text-danger">{error}</p>
      ) : null}

      {showGateChecklist ? (
        <DiscoveryGateChecklist
          projectId={projectId}
          agentRole={agentRole}
          compact={compact}
        />
      ) : null}

      <form onSubmit={handleSend} className="agent-chat-form">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Сообщение агенту… / Message agent…"
          rows={compact ? 2 : 3}
          disabled={sending}
          className="agent-chat-input"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleSend(e);
            }
          }}
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="agent-chat-send"
        >
          {sending ? "…" : "Отправить / Send"}
        </button>
      </form>
    </div>
  );
}
