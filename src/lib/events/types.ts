export const SYSTEM_EVENT_TYPES = [
  "ProjectCreated",
  "ProjectPlanned",
  "ApprovalRequested",
  "ApprovalGranted",
  "ApprovalRejected",
  "WaveQueued",
  "AgentAssigned",
  "AgentStarted",
  "SubagentSpawned",
  "ArtifactProduced",
  "ReviewRequested",
  "ReviewPassed",
  "ReviewRejected",
  "TaskCompleted",
  "TaskFailed",
  "ProjectCompleted",
  "ProjectDeleted",
  "AgentMessageSent",
  "AgentMessageReceived",
  "AchievementUnlocked",
  "TaskCreated",
  "OperatorCommandReceived",
] as const;

export type SystemEventType = (typeof SYSTEM_EVENT_TYPES)[number];

export interface AppendEventInput {
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
  causationId?: string;
  correlationId?: string;
}

export interface DomainEvent {
  id: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  sequence: number;
  payload: Record<string, unknown>;
  causationId: string | null;
  correlationId: string | null;
  createdAt: Date;
}
