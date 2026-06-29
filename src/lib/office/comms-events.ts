import type { AgentRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { DomainEvent } from "@/lib/events/types";
import type { SimCommsMessage } from "@/lib/office/simulation";

export const FLOOR_COMMS_EVENT_TYPES = [
  "WaveQueued",
  "AgentAssigned",
  "AgentStarted",
  "SubagentSpawned",
  "ReviewRequested",
  "ReviewPassed",
  "ReviewRejected",
  "TaskCompleted",
  "TaskFailed",
  "ArtifactProduced",
  "ApprovalRequested",
  "ApprovalGranted",
  "TaskCreated",
  "OperatorCommandReceived",
  "AgentMessageSent",
] as const;

type AgentRef = { id: string; role: AgentRole; displayName: string };

const ORCH: AgentRole = "ORCHESTRATOR";
const TL: AgentRole = "TECH_LEAD";

function agentRef(
  lookup: Map<string, AgentRef>,
  id: unknown,
  fallback: AgentRole = ORCH,
): { role: AgentRole; name: string } {
  if (typeof id === "string") {
    const a = lookup.get(id);
    if (a) return { role: a.role, name: a.displayName };
  }
  return { role: fallback, name: fallback };
}

function taskHint(payload: Record<string, unknown>, tasks: Map<string, string>): string {
  const taskId = payload.taskId;
  if (typeof taskId !== "string") return "";
  const title = tasks.get(taskId);
  return title ? ` · ${title}` : "";
}

export function mapEventToFloorComms(
  event: DomainEvent,
  lookup: Map<string, AgentRef>,
  tasks: Map<string, string>,
): SimCommsMessage | null {
  const p = event.payload;
  const hint = taskHint(p, tasks);

  switch (event.eventType) {
    case "WaveQueued": {
      const tl = [...lookup.values()].find((a) => a.role === TL);
      return {
        id: event.id,
        fromRole: ORCH,
        fromName: "NOC",
        toRole: TL,
        toName: tl?.displayName ?? "Tech Lead",
        body: `волна в очереди · wave queued${hint}`,
        kind: "sync",
        at: event.createdAt.getTime(),
      };
    }

    case "AgentAssigned": {
      const to = agentRef(lookup, p.agentId, TL);
      return {
        id: event.id,
        fromRole: ORCH,
        fromName: "NOC",
        toRole: to.role,
        toName: to.name,
        body: `назначена задача · task assigned${hint}`,
        kind: "handoff",
        at: event.createdAt.getTime(),
      };
    }

    case "AgentStarted": {
      const from = agentRef(lookup, p.agentId, TL);
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: TL,
        toName: "Tech Lead",
        body: `run started · в работе${hint}`,
        kind: "status",
        at: event.createdAt.getTime(),
      };
    }

    case "SubagentSpawned": {
      const from = agentRef(lookup, p.parentAgentId, ORCH);
      const to = agentRef(lookup, p.childAgentId, "RESEARCHER");
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: to.role,
        toName: to.name,
        body: `spawn subagent · ${String(p.displayName ?? to.name)}`,
        kind: "sync",
        at: event.createdAt.getTime(),
      };
    }

    case "ReviewRequested": {
      const from = agentRef(lookup, p.runAgentId, TL);
      const to = agentRef(lookup, p.reviewerAgentId, "REVIEWER");
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: to.role,
        toName: to.name,
        body: `review requested · на review${hint}`,
        kind: "handoff",
        at: event.createdAt.getTime(),
      };
    }

    case "ReviewPassed": {
      const from = agentRef(lookup, p.reviewerAgentId, "REVIEWER");
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: ORCH,
        toName: "NOC",
        body: `review passed · approved${hint}`,
        kind: "status",
        at: event.createdAt.getTime(),
      };
    }

    case "ReviewRejected": {
      const from = agentRef(lookup, p.reviewerAgentId, "REVIEWER");
      const to = agentRef(lookup, p.runAgentId, TL);
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: to.role,
        toName: to.name,
        body: `review rejected · needs rework${hint}`,
        kind: "blocked",
        at: event.createdAt.getTime(),
      };
    }

    case "TaskCompleted": {
      const from = agentRef(lookup, p.agentId, TL);
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: ORCH,
        toName: "NOC",
        body: `task done · волна закрыта${hint}`,
        kind: "status",
        at: event.createdAt.getTime(),
      };
    }

    case "TaskFailed": {
      const from = agentRef(lookup, p.agentId, TL);
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: ORCH,
        toName: "NOC",
        body: `task failed · triage needed${hint}`,
        kind: "blocked",
        at: event.createdAt.getTime(),
      };
    }

    case "ArtifactProduced": {
      const from = agentRef(lookup, p.agentId, TL);
      return {
        id: event.id,
        fromRole: from.role,
        fromName: from.name,
        toRole: "REVIEWER",
        toName: "Reviewer",
        body: `artifact ready · ${String(p.title ?? "output")}`,
        kind: "handoff",
        at: event.createdAt.getTime(),
      };
    }

    case "ApprovalRequested":
      return {
        id: event.id,
        fromRole: ORCH,
        fromName: "NOC",
        toRole: "PM",
        toName: "PM",
        body: "approval requested · ждём оператора",
        kind: "sync",
        at: event.createdAt.getTime(),
      };

    case "ApprovalGranted":
      return {
        id: event.id,
        fromRole: "PM",
        fromName: "PM",
        toRole: ORCH,
        toName: "NOC",
        body: "approval granted · волна разблокирована",
        kind: "status",
        at: event.createdAt.getTime(),
      };

    case "OperatorCommandReceived": {
      const preview =
        typeof p.preview === "string" ? p.preview.slice(0, 80) : "operator command";
      return {
        id: event.id,
        fromRole: "PM",
        fromName: "Operator",
        toRole: ORCH,
        toName: "NOC",
        body: `telegram command · ${preview}`,
        kind: "sync",
        at: event.createdAt.getTime(),
      };
    }

    case "TaskCreated": {
      const title = typeof p.title === "string" ? p.title : "new task";
      const source = p.source === "telegram" ? " · telegram" : "";
      return {
        id: event.id,
        fromRole: ORCH,
        fromName: "NOC",
        toRole: TL,
        toName: "Tech Lead",
        body: `task created${source} · ${title}`,
        kind: "handoff",
        at: event.createdAt.getTime(),
      };
    }

    case "AgentMessageSent": {
      if (p.source !== "telegram") return null;
      const preview =
        typeof p.preview === "string" ? p.preview.slice(0, 80) : "message";
      return {
        id: event.id,
        fromRole: "PM",
        fromName: "Operator",
        toRole: ORCH,
        toName: "NOC",
        body: `telegram · ${preview}`,
        kind: "sync",
        at: event.createdAt.getTime(),
      };
    }

    default:
      return null;
  }
}

async function buildLookups(projectId: string) {
  const agents = await prisma.agent.findMany({
    where: { projectId },
    select: { id: true, role: true, displayName: true },
  });
  return new Map(agents.map((a) => [a.id, a]));
}

async function buildTaskTitles(taskIds: string[]) {
  if (taskIds.length === 0) return new Map<string, string>();
  const tasks = await prisma.task.findMany({
    where: { id: { in: taskIds } },
    select: { id: true, title: true },
  });
  return new Map(tasks.map((t) => [t.id, t.title]));
}

function collectTaskIds(events: DomainEvent[]): string[] {
  const ids = new Set<string>();
  for (const e of events) {
    const taskId = e.payload.taskId;
    if (typeof taskId === "string") ids.add(taskId);
  }
  return [...ids];
}

export async function queryFloorComms(
  projectId: string,
  options: { limit?: number; after?: Date } = {},
) {
  const limit = Math.min(options.limit ?? 100, 100);

  const events = await prisma.event.findMany({
    where: {
      eventType: { in: [...FLOOR_COMMS_EVENT_TYPES] },
      OR: [
        { correlationId: projectId },
        { payload: { path: ["projectId"], equals: projectId } },
      ],
      ...(options.after ? { createdAt: { gt: options.after } } : {}),
    },
    orderBy: { createdAt: options.after ? "asc" : "desc" },
    take: limit,
  });

  const ordered = options.after ? events : [...events].reverse();
  const domainEvents: DomainEvent[] = ordered.map((e) => ({
    ...e,
    payload: (e.payload ?? {}) as Record<string, unknown>,
  }));
  const lookup = await buildLookups(projectId);
  const tasks = await buildTaskTitles(collectTaskIds(domainEvents));

  const messages = domainEvents
    .map((e) => mapEventToFloorComms(e, lookup, tasks))
    .filter((m): m is SimCommsMessage => m !== null);

  return messages;
}
