import { prisma } from "@/lib/prisma";
import { AgentRole } from "@/generated/prisma/client";

export async function getAgentByRole(projectId: string, role: AgentRole) {
  return prisma.agent.findFirst({
    where: { projectId, role },
  });
}
