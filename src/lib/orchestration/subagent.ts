import { emitSystemEvent } from "@/lib/events/emitter";
import { seedAgentBoard } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { AgentRole, AgentStatus } from "@/generated/prisma/client";

export async function spawnSubagent(input: {
  parentAgentId: string;
  role: AgentRole;
  displayName: string;
  runId?: string;
  correlationId?: string;
  causationId?: string;
}) {
  const parent = await prisma.agent.findUniqueOrThrow({
    where: { id: input.parentAgentId },
  });

  const child = await prisma.agent.create({
    data: {
      projectId: parent.projectId,
      role: input.role,
      displayName: input.displayName,
      parentAgentId: parent.id,
      status: AgentStatus.IDLE,
    },
  });

  await prisma.$transaction(async (tx) => {
    await seedAgentBoard(tx, parent.projectId, child.id, child.displayName);
  });

  const link = await prisma.subagentLink.create({
    data: {
      parentAgentId: parent.id,
      childAgentId: child.id,
      runId: input.runId,
    },
  });

  await emitSystemEvent({
    aggregateType: "Agent",
    aggregateId: child.id,
    eventType: "SubagentSpawned",
    payload: {
      parentAgentId: parent.id,
      childAgentId: child.id,
      role: input.role,
      displayName: input.displayName,
      linkId: link.id,
      runId: input.runId,
    },
    correlationId: input.correlationId ?? parent.projectId,
    causationId: input.causationId,
  });

  return { child, link };
}
