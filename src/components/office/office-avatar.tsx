import type { AgentRole, AgentStatus } from "@/generated/prisma/client";
import { ServoSkull } from "@/components/layout/servo-skull";

const STATUS_CLASS: Record<AgentStatus, string> = {
  IDLE: "office-avatar-idle",
  ASSIGNED: "office-avatar-live",
  RUNNING: "office-avatar-running",
  BLOCKED: "office-avatar-blocked",
  REVIEWING: "office-avatar-live",
  DONE: "office-avatar-idle",
  FAILED: "office-avatar-failed",
  PAUSED: "office-avatar-idle",
};

interface OfficeAvatarProps {
  role: AgentRole;
  status: AgentStatus;
}

export function OfficeAvatar({ status }: OfficeAvatarProps) {
  return (
    <ServoSkull
      size="sm"
      className={`office-agent-skull ${STATUS_CLASS[status]}`}
    />
  );
}
