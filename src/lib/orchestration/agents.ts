import { prisma } from "@/lib/prisma";
import { AgentRole } from "@/generated/prisma/client";

export async function getAgentByRole(projectId: string, role: AgentRole) {
  return prisma.agent.findFirst({
    where: { projectId, role },
  });
}

/** Route a task to its owner agent — never fall back to another role. */
export async function resolveAgentForTask(
  projectId: string,
  task: { id: string; ownerAgentId: string | null },
  explicitAgentId?: string,
): Promise<string> {
  if (explicitAgentId) {
    const agent = await prisma.agent.findFirst({
      where: { id: explicitAgentId, projectId },
      select: { id: true },
    });
    if (!agent) {
      throw new Error(`Agent ${explicitAgentId} not found in project`);
    }
    return agent.id;
  }

  if (task.ownerAgentId) {
    const owner = await prisma.agent.findFirst({
      where: { id: task.ownerAgentId, projectId },
      select: { id: true },
    });
    if (owner) return owner.id;
  }

  throw new Error(
    `No agent routed for task ${task.id} — assign ownerAgentId at plan time or pass agentId`,
  );
}
