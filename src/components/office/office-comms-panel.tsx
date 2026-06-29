"use client";

import { useEffect, useRef } from "react";
import type { AgentRole } from "@/generated/prisma/client";
import { roleShort, type SimCommsMessage } from "@/lib/office/simulation";

const KIND_LABEL: Record<SimCommsMessage["kind"], string> = {
  sync: "SYNC",
  handoff: "HANDOFF",
  blocked: "BLOCKED",
  status: "STATUS",
  patrol: "PATROL",
};

interface OfficeCommsPanelProps {
  messages: SimCommsMessage[];
  paused: boolean;
  loading?: boolean;
  maxMessages?: number;
  onTogglePause: () => void;
  onClear: () => void;
}

function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function OfficeCommsPanel({
  messages,
  paused,
  loading = false,
  maxMessages = 100,
  onTogglePause,
  onClear,
}: OfficeCommsPanelProps) {
  const feedRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const prevLenRef = useRef(messages.length);

  const visible = messages.slice(-maxMessages);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;

    const onScroll = () => {
      const gap = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
      stickRef.current = gap < 48;
    };

    feed.addEventListener("scroll", onScroll, { passive: true });
    return () => feed.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || messages.length <= prevLenRef.current) {
      prevLenRef.current = messages.length;
      return;
    }

    prevLenRef.current = messages.length;

    if (!stickRef.current) return;

    feed.scrollTop = feed.scrollHeight;
  }, [messages.length]);

  return (
    <aside className="office-comms pixel-border">
      <header className="office-comms-header">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted">
            Inter-agent · Межагентный
          </p>
          <h3 className="text-sm font-semibold text-matrix">Floor Comms</h3>
        </div>
        <div className="office-comms-actions">
          <button
            type="button"
            className="office-comms-btn"
            onClick={onTogglePause}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="office-comms-btn" onClick={onClear}>
            Clear
          </button>
        </div>
      </header>

      <div className="office-comms-status font-mono text-[9px] uppercase">
        <span
          className={`office-status-dot ${paused ? "office-status-idle" : "office-status-running"}`}
        />
        {paused
          ? "Feed paused"
          : loading
            ? "Loading flow…"
            : "Live · orchestration flow"}
        <span className="text-muted">
          {" "}
          · {visible.length}/{maxMessages}
        </span>
      </div>

      <div ref={feedRef} className="office-comms-feed">
        {visible.length === 0 ? (
          <p className="office-comms-empty font-mono text-[10px] text-muted">
            {loading
              ? "Loading orchestration events…"
              : "Events appear when agents are assigned, started, or complete tasks."}
          </p>
        ) : (
          visible.map((msg) => (
            <article key={msg.id} className={`office-comms-line office-comms-${msg.kind}`}>
              <div className="office-comms-line-meta font-mono text-[9px] uppercase">
                <span className="office-comms-kind">{KIND_LABEL[msg.kind]}</span>
                <span className="text-muted">{formatTime(msg.at)}</span>
              </div>
              <p className="office-comms-route font-mono text-[10px]">
                <RoleTag role={msg.fromRole} name={msg.fromName} />
                <span className="office-comms-arrow">→</span>
                <RoleTag role={msg.toRole} name={msg.toName} />
              </p>
              <p className="office-comms-body text-xs text-matrix-dim">{msg.body}</p>
            </article>
          ))
        )}
      </div>
    </aside>
  );
}

function RoleTag({ role, name }: { role: AgentRole; name: string }) {
  return (
    <span className="office-comms-role" title={name}>
      {roleShort(role)}
    </span>
  );
}
