import {
  MessageDirection,
  type AgentMessage,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export type AgentMessageDto = {
  id: string;
  agentId: string;
  projectId: string;
  direction: MessageDirection;
  content: string;
  runId: string | null;
  createdAt: string;
};

export function toAgentMessageDto(msg: AgentMessage): AgentMessageDto {
  return {
    id: msg.id,
    agentId: msg.agentId,
    projectId: msg.projectId,
    direction: msg.direction,
    content: msg.content,
    runId: msg.runId,
    createdAt: msg.createdAt.toISOString(),
  };
}

export async function listAgentMessages(agentId: string, limit = 100) {
  const messages = await prisma.agentMessage.findMany({
    where: { agentId },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  return messages.map(toAgentMessageDto);
}

export async function getAgentsWithRecentChat(projectId?: string, limit = 5) {
  const agents = await prisma.agent.findMany({
    where: projectId ? { projectId } : undefined,
    select: {
      id: true,
      displayName: true,
      role: true,
      status: true,
      project: { select: { id: true, name: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true, content: true, direction: true },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 20,
  });

  return agents
    .filter((a) => a.messages.length > 0)
    .slice(0, limit)
    .map((a) => ({
      id: a.id,
      displayName: a.displayName,
      role: a.role,
      status: a.status,
      project: a.project,
      lastMessage: a.messages[0],
    }));
}
