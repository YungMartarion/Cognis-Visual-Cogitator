/**
 * Shared HTTP API contracts — imported by route handlers and client hooks.
 */
import type { BoardColumnView } from "@/lib/projects/board-queries";
import type {
  DiscoveryGateId,
  DiscoveryDocument,
  DiscoveryGate,
  GateState,
  ProjectDiscoveryStatus,
} from "@/lib/projects/discovery";
import type { SystemStatus } from "@/lib/orchestration/halt";
import type { ExecutorStatusSummary } from "@/lib/orchestration/executor-status";
import type { SimCommsMessage } from "@/lib/office/simulation";

export type {
  BoardColumnView,
  DiscoveryGateId,
  DiscoveryDocument,
  DiscoveryGate,
  GateState,
  ProjectDiscoveryStatus,
  SystemStatus,
  ExecutorStatusSummary,
  SimCommsMessage,
};

export type DiscoveryResponse = {
  discovery: ProjectDiscoveryStatus;
};

export type DiscoveryListResponse = {
  projects: ProjectDiscoveryStatus[];
};

export type DiscoveryApproveResponse = {
  discovery: ProjectDiscoveryStatus;
  wave?: { queuedCount: number; waveId?: string } | null;
  waveError?: string | null;
};

export type TaskGraphNode = {
  id: string;
  title: string;
  lifecycle: string;
  owner?: string;
  priority: number;
};

export type TaskGraphEdge = {
  from: string;
  to: string;
  blockingTitle: string;
};

export type ProjectTaskGraphSnapshot = {
  projectStatus: string;
  lifecycleCounts: Record<string, number>;
  nodes: TaskGraphNode[];
  edges: TaskGraphEdge[];
  totalTasks: number;
};

export type ProjectDetailResponse = {
  project: {
    status: string;
    _count?: { tasks: number };
  };
  taskGraph: {
    lifecycleCounts: Record<string, number>;
    nodes: TaskGraphNode[];
    edges: TaskGraphEdge[];
  };
};

export type ProjectBoardResponse = {
  project: { id: string; name: string };
  columns: BoardColumnView[];
  taskCount: number;
};

export type ProjectTaskDetailResponse = {
  id: string;
  title: string;
  description: string | null;
  acceptanceCriteria: string | null;
  lifecycle: string;
  priority: number;
  ownerAgent: { id: string; role: string; displayName: string } | null;
  epic: { id: string; title: string } | null;
  dependencies: {
    blockingTaskId: string;
    blockingTask: { id: string; title: string; lifecycle: string };
  }[];
};

export type ProjectTasksListResponse = {
  tasks: ProjectTaskDetailResponse[];
};

export type AgentBoardColumn = {
  key: string;
  label: string;
  tasks: { id: string; title: string; lifecycle?: string }[];
};

export type AgentDetailResponse = {
  agent: {
    boardByColumn?: AgentBoardColumn[];
    runs: {
      task: { lifecycle: string; id: string; title: string } | null;
    }[];
  };
};

export type OfficeCommsResponse = {
  messages: SimCommsMessage[];
};

export type MissionControlBottleneck = {
  agentId: string;
  count: number;
  displayName: string;
  role: string;
  projectName: string;
};

export type MissionControlStats = {
  queue: {
    orchestrationWait: number;
    orchestrationActive: number;
    healthy: boolean;
  };
  blockedTasks: number;
  pendingApprovals: number;
  runningAgents: number;
  inProgressTasks: number;
  parallelismHint: number;
  approvalLatencyMs: number | null;
  bottleneck: MissionControlBottleneck | null;
  throughputTrend: number[];
  executor?: ExecutorStatusSummary;
};

export type QueueWaveResponse = {
  waveId: string;
  queuedCount: number;
  executionMode?: string;
};
