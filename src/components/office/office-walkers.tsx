"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentRole, AgentStatus } from "@/generated/prisma/client";
import { ServoSkull } from "@/components/layout/servo-skull";
import {
  ARRIVE_THRESHOLD,
  MOVE_SPEED,
  initSimAgent,
  resolveTarget,
  type SimAgentState,
} from "@/lib/office/simulation";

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

interface WalkerAgent {
  role: AgentRole;
  displayName: string;
  status: AgentStatus;
}

interface OfficeWalkersProps {
  agents: WalkerAgent[];
  onSelect?: (role: AgentRole) => void;
  paused?: boolean;
}

export function OfficeWalkers({
  agents,
  onSelect,
  paused = false,
}: OfficeWalkersProps) {
  const simRef = useRef<SimAgentState[]>([]);
  const [, tick] = useState(0);

  useEffect(() => {
    const prev = simRef.current;

    simRef.current = agents.map((a) => {
      const existing = prev.find((p) => p.role === a.role);
      if (existing) {
        return { ...existing, displayName: a.displayName, status: a.status };
      }
      return initSimAgent(a.role, a.displayName, a.status);
    });

    tick((n) => n + 1);
  }, [agents]);

  const step = useCallback(() => {
    if (paused) return;

    const sims = simRef.current;

    for (const agent of sims) {
      const dx = agent.targetX - agent.x;
      const dy = agent.targetY - agent.y;
      const d = Math.hypot(dx, dy);

      if (d < ARRIVE_THRESHOLD) {
        const next = resolveTarget(agent, sims);
        agent.targetX = next.x;
        agent.targetY = next.y;
      } else {
        const stepLen = Math.min(MOVE_SPEED, d);
        agent.x += (dx / d) * stepLen;
        agent.y += (dy / d) * stepLen;
      }
    }

    tick((n) => n + 1);
  }, [paused]);

  useEffect(() => {
    const id = window.setInterval(step, 50);
    return () => window.clearInterval(id);
  }, [step]);

  return (
    <div className="office-walkers" aria-hidden={false}>
      {simRef.current.map((agent) => (
        <button
          key={agent.role}
          type="button"
          className="office-walker"
          style={{
            left: `${agent.x}%`,
            top: `${agent.y}%`,
          }}
          onClick={() => onSelect?.(agent.role)}
          title={`${agent.displayName} · ${agent.status}`}
        >
          <ServoSkull
            size="sm"
            className={`office-agent-skull office-walker-skull ${STATUS_CLASS[agent.status]}`}
          />
          <span className="office-walker-label">{agent.displayName}</span>
        </button>
      ))}
    </div>
  );
}
