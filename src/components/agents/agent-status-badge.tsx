import type { AgentStatus } from "@/generated/prisma/client";

const STATUS_STYLES: Record<AgentStatus, string> = {
  IDLE: "text-muted border-border",
  ASSIGNED: "text-matrix-dim border-matrix-dim/40",
  RUNNING: "text-matrix border-matrix status-pulse",
  BLOCKED: "text-amber border-amber/50",
  REVIEWING: "text-matrix-dim border-matrix-dim/40",
  DONE: "text-matrix border-matrix/30",
  FAILED: "text-danger border-danger/50",
  PAUSED: "text-muted border-border",
};

interface AgentStatusBadgeProps {
  status: AgentStatus;
}

export function AgentStatusBadge({ status }: AgentStatusBadgeProps) {
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}
