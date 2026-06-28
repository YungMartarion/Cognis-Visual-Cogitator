"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import { OfficeAvatar } from "@/components/office/office-avatar";
import { OfficeAgentPanel } from "@/components/office/office-agent-panel";
import type { AgentRole, AgentStatus } from "@/generated/prisma/client";

interface OfficeAgent {
  id: string;
  role: AgentRole;
  displayName: string;
  status: AgentStatus;
  project: { id: string; name: string };
  _count: { ownedTasks: number; runs: number };
}

interface OfficeProject {
  id: string;
  name: string;
  status: string;
}

type OfficeZone = "command" | "planning" | "dev" | "qa" | "ops";

const OFFICE_LAYOUT: {
  role: AgentRole;
  gridArea: string;
  label: string;
  zone: OfficeZone;
}[] = [
  { role: "ORCHESTRATOR", gridArea: "orch", label: "Command", zone: "command" },
  { role: "PM", gridArea: "pm", label: "PM Desk", zone: "planning" },
  { role: "ARCHITECT", gridArea: "arch", label: "Architecture", zone: "planning" },
  { role: "TECH_LEAD", gridArea: "tl", label: "Tech Lead", zone: "dev" },
  { role: "BACKEND", gridArea: "be", label: "Backend", zone: "dev" },
  { role: "FRONTEND", gridArea: "fe", label: "Frontend", zone: "dev" },
  { role: "FULLSTACK", gridArea: "fs", label: "Fullstack", zone: "dev" },
  { role: "QA", gridArea: "qa", label: "QA Lab", zone: "qa" },
  { role: "REVIEWER", gridArea: "rev", label: "Review", zone: "qa" },
  { role: "RESEARCHER", gridArea: "res", label: "Research", zone: "qa" },
  { role: "DEVOPS", gridArea: "ops", label: "DevOps", zone: "ops" },
  { role: "DOCS", gridArea: "doc", label: "Docs", zone: "ops" },
];

const STATUS_DESK: Record<AgentStatus, string> = {
  IDLE: "office-desk-idle",
  ASSIGNED: "office-desk-active",
  RUNNING: "office-desk-running",
  BLOCKED: "office-desk-blocked",
  REVIEWING: "office-desk-active",
  DONE: "office-desk-idle",
  FAILED: "office-desk-failed",
  PAUSED: "office-desk-idle",
};

const ZONE_LABELS: Record<OfficeZone, string> = {
  command: "Command Center",
  planning: "Planning",
  dev: "Engineering",
  qa: "QA & Review",
  ops: "Operations",
};

interface OfficeViewProps {
  agents: OfficeAgent[];
  projects: OfficeProject[];
  selectedProjectId?: string;
}

export function OfficeView({ agents, projects, selectedProjectId }: OfficeViewProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<OfficeAgent | null>(null);
  const [currentTask, setCurrentTask] = useState<{
    id: string;
    title: string;
    lifecycle: string;
  } | null>(null);

  const agentsByRole = Object.fromEntries(agents.map((a) => [a.role, a]));

  const liveCount = agents.filter((a) =>
    ["RUNNING", "ASSIGNED", "REVIEWING"].includes(a.status),
  ).length;
  const blockedCount = agents.filter((a) => a.status === "BLOCKED").length;
  const failedCount = agents.filter((a) => a.status === "FAILED").length;

  const selectAgent = async (agent: OfficeAgent) => {
    setSelected(agent);
    const res = await fetch(`/api/agents/${agent.id}`);
    const data = await res.json();
    const runs = data.agent?.runs ?? [];
    const active = runs.find(
      (run: { task: { lifecycle: string; id: string; title: string } | null }) =>
        run.task &&
        ["IN_PROGRESS", "ASSIGNED", "IN_REVIEW"].includes(run.task.lifecycle),
    );
    setCurrentTask(active?.task ?? null);
  };

  const closePanel = () => {
    setSelected(null);
    setCurrentTask(null);
  };

  return (
    <div className="office-view space-y-5">
      <RealtimeRefresh />

      <header className="office-header">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted">
            Visual Layer · Phase 4
          </p>
          <h2 className="text-2xl font-semibold text-matrix">Office Mode</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Pixel-art operations floor — click a desk to inspect agent telemetry
            and open the detail panel.
          </p>
        </div>

        <div className="office-telemetry font-mono text-[10px] uppercase">
          <span className="office-telemetry-item">
            <span className="office-status-dot office-status-live" />
            {liveCount} live
          </span>
          {blockedCount > 0 ? (
            <span className="office-telemetry-item text-amber">
              <span className="office-status-dot office-status-blocked" />
              {blockedCount} blocked
            </span>
          ) : null}
          {failedCount > 0 ? (
            <span className="office-telemetry-item text-danger">
              <span className="office-status-dot office-status-failed" />
              {failedCount} failed
            </span>
          ) : null}
        </div>
      </header>

      {projects.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase text-muted">Project</span>
          <select
            value={selectedProjectId ?? ""}
            onChange={(e) => router.push(`/office?projectId=${e.target.value}`)}
            className="office-select rounded border border-border bg-surface px-3 py-1.5 font-mono text-xs text-matrix"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.status})
              </option>
            ))}
          </select>
        </div>
      ) : projects.length === 1 ? (
        <p className="font-mono text-[10px] uppercase text-muted">
          {projects[0].name}
        </p>
      ) : null}

      <div className="office-floor-wrap">
        <div className="office-floor pixel-border">
          <div className="office-zone-label" style={{ gridArea: "plan-label" }}>
            {ZONE_LABELS.planning}
          </div>
          <div className="office-zone-label" style={{ gridArea: "dev-label" }}>
            {ZONE_LABELS.dev}
          </div>
          <div className="office-zone-label" style={{ gridArea: "qa-label" }}>
            {ZONE_LABELS.qa}
          </div>
          <div className="office-zone-label" style={{ gridArea: "ops-label" }}>
            {ZONE_LABELS.ops}
          </div>

          {OFFICE_LAYOUT.map(({ role, gridArea, label, zone }) => {
            const agent = agentsByRole[role];
            const status = agent?.status ?? "IDLE";
            const isSelected = selected?.role === role;

            return (
              <button
                key={role}
                type="button"
                onClick={() => agent && void selectAgent(agent)}
                disabled={!agent}
                style={{ gridArea }}
                className={[
                  "office-desk",
                  `office-desk-zone-${zone}`,
                  STATUS_DESK[status],
                  isSelected ? "office-desk-selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <div className="office-desk-top">
                  <span className="office-desk-label">{label}</span>
                  {agent && status === "RUNNING" ? (
                    <span className="office-desk-signal status-pulse" aria-hidden />
                  ) : null}
                </div>

                {agent ? (
                  <OfficeAvatar role={role} status={status} />
                ) : (
                  <div className="office-avatar office-avatar-vacant" aria-hidden />
                )}

                {agent ? (
                  <>
                    <p className="office-desk-name">{agent.displayName}</p>
                    <p className="office-desk-status">{agent.status}</p>
                  </>
                ) : (
                  <p className="office-desk-vacant">Vacant</p>
                )}
              </button>
            );
          })}
        </div>

        <div className="office-legend pixel-border">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
            Status legend
          </p>
          <ul className="mt-2 space-y-1.5 font-mono text-[9px] uppercase">
            <li className="flex items-center gap-2">
              <span className="office-status-dot office-status-idle" />
              <span className="text-muted">Idle / done</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="office-status-dot office-status-live" />
              <span className="text-matrix-dim">Assigned / reviewing</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="office-status-dot office-status-running" />
              <span className="text-matrix">Running</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="office-status-dot office-status-blocked" />
              <span className="text-amber">Blocked</span>
            </li>
            <li className="flex items-center gap-2">
              <span className="office-status-dot office-status-failed" />
              <span className="text-danger">Failed</span>
            </li>
          </ul>
        </div>
      </div>

      {selected ? (
        <OfficeAgentPanel
          agent={selected}
          currentTask={currentTask}
          onClose={closePanel}
        />
      ) : null}
    </div>
  );
}
