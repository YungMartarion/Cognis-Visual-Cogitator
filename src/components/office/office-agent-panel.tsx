"use client";

import Link from "next/link";
import { AGENT_ROLE_LABELS } from "@/lib/agent-labels";
import type { AgentRole, AgentStatus } from "@/generated/prisma/client";
import { OfficeAvatar } from "@/components/office/office-avatar";
import { AgentChatPanel } from "@/components/agents/agent-chat-panel";
import { OfficeAchievementsStrip } from "@/components/agents/office-achievements-strip";
import { KanbanBoard } from "@/components/boards/kanban-board";

interface BoardColumn {
  key: string;
  label: string;
  tasks: {
    id: string;
    title: string;
    lifecycle?: string;
  }[];
}

interface OfficeAgentPanelProps {
  agent: {
    id: string;
    role: AgentRole;
    displayName: string;
    status: AgentStatus;
    project: { id: string; name: string };
    _count: { ownedTasks: number; runs: number };
  };
  currentTask: { id: string; title: string; lifecycle: string } | null;
  boardColumns?: BoardColumn[] | null;
  onClose: () => void;
}

const STATUS_TONE: Record<
  AgentStatus,
  { label: string; className: string }
> = {
  IDLE: { label: "Idle", className: "office-status-idle" },
  ASSIGNED: { label: "Assigned", className: "office-status-live" },
  RUNNING: { label: "Running", className: "office-status-running" },
  BLOCKED: { label: "Blocked", className: "office-status-blocked" },
  REVIEWING: { label: "Reviewing", className: "office-status-live" },
  DONE: { label: "Done", className: "office-status-idle" },
  FAILED: { label: "Failed", className: "office-status-failed" },
  PAUSED: { label: "Paused", className: "office-status-idle" },
};

export function OfficeAgentPanel({
  agent,
  currentTask,
  boardColumns,
  onClose,
}: OfficeAgentPanelProps) {
  const tone = STATUS_TONE[agent.status];

  return (
    <>
      <button
        type="button"
        className="office-panel-backdrop"
        aria-label="Close agent panel"
        onClick={onClose}
      />
      <aside className="office-panel pixel-border">
        <header className="office-panel-header">
          <button
            type="button"
            onClick={onClose}
            className="office-panel-close font-mono text-xs text-muted hover:text-matrix"
          >
            ✕ ESC
          </button>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
            Agent telemetry
          </p>
        </header>

        <div className="office-panel-body">
          <div className="flex items-start gap-3">
            <OfficeAvatar role={agent.role} status={agent.status} />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-lg font-semibold text-matrix">
                {agent.displayName}
              </h3>
              <p className="font-mono text-[10px] uppercase text-muted">
                {AGENT_ROLE_LABELS[agent.role]}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <span className={`office-status-dot ${tone.className}`} />
            <span className={`font-mono text-xs uppercase ${tone.className}`}>
              {tone.label}
            </span>
          </div>

          <p className="mt-2 font-mono text-[10px] text-muted">
            {agent.project.name}
          </p>

          <div className="office-panel-divider" />

          {currentTask ? (
            <div className="office-panel-task">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Current task
              </p>
              <p className="mt-1 text-sm text-foreground">{currentTask.title}</p>
              <p className="mt-1 font-mono text-[10px] uppercase text-matrix-dim">
                {currentTask.lifecycle}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted">No active task.</p>
          )}

          <dl className="mt-4 grid grid-cols-2 gap-2 font-mono text-[10px]">
            <div className="office-panel-stat">
              <dt className="text-muted">Tasks</dt>
              <dd className="text-matrix">{agent._count.ownedTasks}</dd>
            </div>
            <div className="office-panel-stat">
              <dt className="text-muted">Runs</dt>
              <dd className="text-matrix">{agent._count.runs}</dd>
            </div>
          </dl>

          <OfficeAchievementsStrip agentId={agent.id} />

          {boardColumns && boardColumns.some((c) => c.tasks.length > 0) ? (
            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  Agent board
                </p>
                <Link
                  href={`/projects/${agent.project.id}#board`}
                  className="font-mono text-[9px] uppercase text-matrix-dim hover:text-matrix"
                >
                  Project board →
                </Link>
              </div>
              <div className="mt-2">
                <KanbanBoard columns={boardColumns} compact />
              </div>
            </div>
          ) : null}

          <Link
            href={`/agents/${agent.id}`}
            className="office-panel-cta mt-5 inline-flex w-full items-center justify-center border border-matrix/40 px-3 py-2 font-mono text-xs text-matrix transition hover:border-matrix hover:bg-surface"
          >
            Open agent detail →
          </Link>

          <div className="office-panel-divider mt-5" />

          <AgentChatPanel
            agentId={agent.id}
            agentName={agent.displayName}
            agentRole={agent.role}
            projectId={agent.project.id}
            compact
          />
        </div>
      </aside>
    </>
  );
}
