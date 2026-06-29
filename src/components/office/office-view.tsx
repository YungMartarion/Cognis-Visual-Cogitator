"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { OfficeAgentPanel } from "@/components/office/office-agent-panel";
import { OfficeCommsPanel } from "@/components/office/office-comms-panel";
import { OfficeDatacenterDeco } from "@/components/office/office-datacenter-deco";
import { OfficeWalkers } from "@/components/office/office-walkers";
import { useFloorComms } from "@/hooks/use-floor-comms";
import { discoveryRackHint, useProjectDiscovery } from "@/hooks/use-project-discovery";
import { fetchJson } from "@/lib/fetch-json";
import type { AgentDetailResponse } from "@/lib/api/types";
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
  { role: "ORCHESTRATOR", gridArea: "orch", label: "NOC-01", zone: "command" },
  { role: "PM", gridArea: "pm", label: "CTRL-02", zone: "planning" },
  { role: "ARCHITECT", gridArea: "arch", label: "CTRL-03", zone: "planning" },
  { role: "TECH_LEAD", gridArea: "tl", label: "RA-01", zone: "dev" },
  { role: "BACKEND", gridArea: "be", label: "RA-02", zone: "dev" },
  { role: "FRONTEND", gridArea: "fe", label: "RA-03", zone: "dev" },
  { role: "FULLSTACK", gridArea: "fs", label: "RA-04", zone: "dev" },
  { role: "QA", gridArea: "qa", label: "RB-01", zone: "qa" },
  { role: "REVIEWER", gridArea: "rev", label: "RB-02", zone: "qa" },
  { role: "RESEARCHER", gridArea: "res", label: "RB-03", zone: "qa" },
  { role: "DEVOPS", gridArea: "ops", label: "SP-01", zone: "ops" },
  { role: "DOCS", gridArea: "doc", label: "SP-02", zone: "ops" },
];

const STATUS_RACK: Record<AgentStatus, string> = {
  IDLE: "office-rack-idle",
  ASSIGNED: "office-rack-active",
  RUNNING: "office-rack-running",
  BLOCKED: "office-rack-blocked",
  REVIEWING: "office-rack-active",
  DONE: "office-rack-idle",
  FAILED: "office-rack-failed",
  PAUSED: "office-rack-idle",
};

const ZONE_LABELS: Record<OfficeZone, string> = {
  command: "Command NOC",
  planning: "Command NOC · Control Row",
  dev: "Rack Row A · Dev",
  qa: "Rack Row B · QA",
  ops: "Spine · Ops",
};

interface OfficeViewProps {
  agents: OfficeAgent[];
  projects: OfficeProject[];
  selectedProjectId?: string;
}

const MAX_COMMS = 100;

export function OfficeView({ agents, projects, selectedProjectId }: OfficeViewProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<OfficeAgent | null>(null);
  const [currentTask, setCurrentTask] = useState<{
    id: string;
    title: string;
    lifecycle: string;
  } | null>(null);
  const [boardColumns, setBoardColumns] = useState<
    { key: string; label: string; tasks: { id: string; title: string; lifecycle?: string }[] }[] | null
  >(null);

  const agentFlowKey = agents.map((a) => `${a.role}:${a.status}`).join("|");

  const {
    messages: comms,
    paused: commsPaused,
    loading: commsLoading,
    clear: clearComms,
    togglePause: toggleCommsPause,
  } = useFloorComms(selectedProjectId, agentFlowKey);

  const { status: discoveryStatus, reload: reloadDiscovery } =
    useProjectDiscovery(selectedProjectId);

  useRealtimeRefresh(() => {
    void reloadDiscovery();
  }, selectedProjectId ? `project:${selectedProjectId}` : undefined);

  const agentsByRole = Object.fromEntries(agents.map((a) => [a.role, a]));

  const liveCount = agents.filter((a) =>
    ["RUNNING", "ASSIGNED", "REVIEWING"].includes(a.status),
  ).length;
  const blockedCount = agents.filter((a) => a.status === "BLOCKED").length;
  const failedCount = agents.filter((a) => a.status === "FAILED").length;

  const selectAgent = useCallback(async (agent: OfficeAgent) => {
    setSelected(agent);
    setBoardColumns(null);
    try {
      const data = await fetchJson<AgentDetailResponse>(`/api/agents/${agent.id}`);
      const runs = data.agent?.runs ?? [];
      const active = runs.find(
        (run) =>
          run.task &&
          ["IN_PROGRESS", "ASSIGNED", "IN_REVIEW"].includes(run.task.lifecycle),
      );
      setCurrentTask(active?.task ?? null);
      setBoardColumns(data.agent?.boardByColumn ?? null);
    } catch {
      setCurrentTask(null);
      setBoardColumns(null);
    }
  }, []);

  const reloadSelectedAgent = useCallback(async () => {
    if (!selected) return;
    try {
      const data = await fetchJson<AgentDetailResponse>(`/api/agents/${selected.id}`);
      const runs = data.agent?.runs ?? [];
      const active = runs.find(
        (run) =>
          run.task &&
          ["IN_PROGRESS", "ASSIGNED", "IN_REVIEW"].includes(run.task.lifecycle),
      );
      setCurrentTask(active?.task ?? null);
      setBoardColumns(data.agent?.boardByColumn ?? null);
    } catch {
      // keep prior panel state on transient errors
    }
  }, [selected]);

  useRealtimeRefresh(() => {
    void reloadSelectedAgent();
  }, selected && selectedProjectId ? `project:${selectedProjectId}` : undefined);

  const closePanel = () => {
    setSelected(null);
    setCurrentTask(null);
    setBoardColumns(null);
  };

  const selectByRole = (role: AgentRole) => {
    const agent = agentsByRole[role];
    if (agent) void selectAgent(agent);
  };

  return (
    <div className="office-view space-y-5">
      <RealtimeRefresh
        room={selectedProjectId ? `project:${selectedProjectId}` : undefined}
      />

      <header className="office-header">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted">
            Visual Layer · Data Center
          </p>
          <h2 className="text-2xl font-semibold text-matrix">Agent Floor</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Raised-floor NOC — agents patrol aisles; floor comms mirror live
            orchestration on the right. Click a rack or skull to inspect.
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

      <div className="office-main">
        <div className="office-floor-wrap">
          <div className="office-floor office-floor--datacenter pixel-border">
            <OfficeDatacenterDeco />
            <OfficeWalkers
              agents={agents.map((a) => ({
                role: a.role,
                displayName: a.displayName,
                status: a.status,
              }))}
              onSelect={selectByRole}
            />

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
            const discoveryHint =
              role === "PM" || role === "ARCHITECT"
                ? discoveryRackHint(role, discoveryStatus)
                : null;

            return (
              <button
                key={role}
                type="button"
                onClick={() => agent && void selectAgent(agent)}
                disabled={!agent}
                style={{ gridArea }}
                className={[
                  "office-rack",
                  `office-rack-zone-${zone}`,
                  STATUS_RACK[status],
                  isSelected ? "office-rack-selected" : "",
                  discoveryHint ? "office-rack-discovery" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <div className="office-rack-top">
                  <span className="office-rack-label">{label}</span>
                  {discoveryHint ? (
                    <span
                      className={`office-rack-discovery-badge ${discoveryHint.className}`}
                      title="Discovery gate status"
                    >
                      {discoveryHint.label}
                    </span>
                  ) : null}
                  {agent && status === "RUNNING" ? (
                    <span className="office-rack-signal status-pulse" aria-hidden />
                  ) : null}
                </div>
                <div className="office-rack-slots" aria-hidden />
                <div className="office-rack-slot-marker" aria-hidden />

                {agent ? (
                  <>
                    <p className="office-rack-name">{agent.displayName}</p>
                    <p className="office-rack-status">{agent.status}</p>
                  </>
                ) : (
                  <p className="office-rack-vacant">Empty slot</p>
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

        <OfficeCommsPanel
          messages={comms}
          paused={commsPaused}
          loading={commsLoading}
          maxMessages={MAX_COMMS}
          onTogglePause={toggleCommsPause}
          onClear={clearComms}
        />
      </div>

      {selected ? (
        <OfficeAgentPanel
          agent={selected}
          currentTask={currentTask}
          boardColumns={boardColumns}
          onClose={closePanel}
        />
      ) : null}
    </div>
  );
}
