import type { AgentRole, AgentStatus } from "@/generated/prisma/client";

export type SimVec = { x: number; y: number };

export type SimAgentState = {
  role: AgentRole;
  displayName: string;
  status: AgentStatus;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  home: SimVec;
};

export type SimCommsMessage = {
  id: string;
  fromRole: AgentRole;
  fromName: string;
  toRole: AgentRole;
  toName: string;
  body: string;
  kind: "sync" | "handoff" | "blocked" | "status" | "patrol";
  at: number;
};

/** Rack home positions (% of floor) */
export const RACK_HOME: Record<AgentRole, SimVec> = {
  ORCHESTRATOR: { x: 12, y: 14 },
  PM: { x: 37, y: 14 },
  ARCHITECT: { x: 62, y: 14 },
  TECH_LEAD: { x: 12, y: 40 },
  BACKEND: { x: 37, y: 40 },
  FRONTEND: { x: 62, y: 40 },
  FULLSTACK: { x: 87, y: 40 },
  QA: { x: 12, y: 66 },
  REVIEWER: { x: 37, y: 66 },
  RESEARCHER: { x: 62, y: 66 },
  DEVOPS: { x: 87, y: 66 },
  DOCS: { x: 37, y: 88 },
};

/** Aisle junction nodes for patrol routes */
export const PATROL_NODES: SimVec[] = [
  { x: 25, y: 22 },
  { x: 50, y: 22 },
  { x: 75, y: 22 },
  { x: 25, y: 48 },
  { x: 50, y: 48 },
  { x: 75, y: 48 },
  { x: 25, y: 74 },
  { x: 50, y: 74 },
  { x: 75, y: 74 },
];

const ROLE_SHORT: Record<AgentRole, string> = {
  ORCHESTRATOR: "ORCH",
  PM: "PM",
  ARCHITECT: "ARCH",
  TECH_LEAD: "TL",
  BACKEND: "BE",
  FRONTEND: "FE",
  FULLSTACK: "FS",
  QA: "QA",
  REVIEWER: "REV",
  RESEARCHER: "RES",
  DEVOPS: "OPS",
  DOCS: "DOC",
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function dist(a: SimVec, b: SimVec): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function roleShort(role: AgentRole): string {
  return ROLE_SHORT[role];
}

export function initSimAgent(
  role: AgentRole,
  displayName: string,
  status: AgentStatus,
): SimAgentState {
  const home = RACK_HOME[role];
  return {
    role,
    displayName,
    status,
    x: home.x,
    y: home.y,
    targetX: home.x,
    targetY: home.y,
    home,
  };
}

export function pickPatrolTarget(role: AgentRole): SimVec {
  const home = RACK_HOME[role];
  const nearby = PATROL_NODES.filter((n) => dist(n, home) < 45);
  return pick(nearby.length > 0 ? nearby : PATROL_NODES);
}

export function pickBlockedTarget(
  role: AgentRole,
  peers: SimAgentState[],
): SimVec {
  const orchestrator = peers.find((p) => p.role === "ORCHESTRATOR");
  const techLead = peers.find((p) => p.role === "TECH_LEAD");
  const peer = peers.find((p) => p.role !== role && p.status === "RUNNING");
  const target = peer ?? techLead ?? orchestrator;
  return target ? { x: target.x, y: target.y } : RACK_HOME.ORCHESTRATOR;
}

export function resolveTarget(
  agent: SimAgentState,
  peers: SimAgentState[],
): SimVec {
  switch (agent.status) {
    case "RUNNING":
    case "ASSIGNED":
    case "REVIEWING":
      return agent.home;
    case "BLOCKED":
      return pickBlockedTarget(agent.role, peers);
    case "FAILED":
      return agent.home;
    case "IDLE":
    case "DONE":
    case "PAUSED":
    default:
      return pickPatrolTarget(agent.role);
  }
}

const SYNC_LINES = [
  "синхронизирую статус волны · syncing wave status",
  "пинг по задаче · task ping",
  "обмен контекстом · context swap",
  "проверка зависимостей · dependency check",
];

const HANDOFF_LINES = [
  "передаю артефакт · handing off artifact",
  "контекст в очереди · context queued",
  "готово к review · ready for review",
  "patch готов · patch ready",
];

const BLOCKED_LINES = [
  "жду разблокировку · waiting on unblock",
  "зависимость не закрыта · dependency open",
  "нужен input от тебя · need your input",
];

const STATUS_LINES: Partial<Record<AgentStatus, string[]>> = {
  RUNNING: ["старт run · run started", "в работе · in progress"],
  BLOCKED: ["BLOCKED — эскалация · escalating"],
  FAILED: ["run failed — нужен triage · triage needed"],
  DONE: ["волна закрыта · wave closed"],
};

export function makeEncounterMessage(
  a: SimAgentState,
  b: SimAgentState,
): SimCommsMessage {
  const kind =
    a.status === "BLOCKED" || b.status === "BLOCKED"
      ? "blocked"
      : a.status === "RUNNING" || b.status === "RUNNING"
        ? "handoff"
        : "sync";

  const lines =
    kind === "blocked"
      ? BLOCKED_LINES
      : kind === "handoff"
        ? HANDOFF_LINES
        : SYNC_LINES;

  return {
    id: `${Date.now()}-${a.role}-${b.role}`,
    fromRole: a.role,
    fromName: a.displayName,
    toRole: b.role,
    toName: b.displayName,
    body: pick(lines),
    kind,
    at: Date.now(),
  };
}

export function makeStatusMessage(agent: SimAgentState): SimCommsMessage | null {
  const lines = STATUS_LINES[agent.status];
  if (!lines) return null;

  const toRole: AgentRole =
    agent.status === "BLOCKED" ? "ORCHESTRATOR" : "TECH_LEAD";

  return {
    id: `status-${Date.now()}-${agent.role}`,
    fromRole: agent.role,
    fromName: agent.displayName,
    toRole,
    toName: toRole,
    body: pick(lines),
    kind: "status",
    at: Date.now(),
  };
}

export function makePatrolMessage(agent: SimAgentState): SimCommsMessage {
  return {
    id: `patrol-${Date.now()}-${agent.role}`,
    fromRole: agent.role,
    fromName: agent.displayName,
    toRole: "ORCHESTRATOR",
    toName: "NOC",
    body: pick([
      "патруль прохода · aisle patrol",
      "heartbeat · floor ok",
      "telemetry nominal · nominal",
    ]),
    kind: "patrol",
    at: Date.now(),
  };
}

export const PROXIMITY_THRESHOLD = 9;
export const MOVE_SPEED = 0.045;
export const ARRIVE_THRESHOLD = 1.2;
