import { prisma } from "@/lib/prisma";
import { lifecycleToColumn } from "@/lib/orchestration/board-sync";
import type { AgentStatus, BoardColumnKey } from "@/generated/prisma/client";

export async function listAgents(filters?: {
  projectId?: string;
  status?: AgentStatus;
}) {
  return prisma.agent.findMany({
    where: {
      ...(filters?.projectId ? { projectId: filters.projectId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
    },
    orderBy: [{ projectId: "asc" }, { role: "asc" }],
    include: {
      project: { select: { id: true, name: true } },
      _count: {
        select: {
          ownedTasks: true,
          runs: true,
          artifacts: true,
        },
      },
    },
  });
}

export async function getAgentDetail(agentId: string) {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: {
      project: { select: { id: true, name: true, status: true } },
      runs: {
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          task: { select: { id: true, title: true, lifecycle: true } },
        },
      },
      ownedTasks: {
        orderBy: { updatedAt: "desc" },
        include: {
          epic: { select: { title: true } },
        },
      },
      artifacts: {
        orderBy: { createdAt: "desc" },
        take: 20,
      },
      memories: {
        orderBy: { updatedAt: "desc" },
      },
      boards: {
        include: {
          columns: {
            orderBy: { position: "asc" },
            include: {
              cards: {
                orderBy: { position: "asc" },
                include: {
                  task: {
                    select: {
                      id: true,
                      title: true,
                      lifecycle: true,
                      priority: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!agent) return null;

  const boardByColumn =
    agent.boards.length > 0
      ? buildBoardFromDb(agent.boards[0])
      : buildAgentBoardFromTasks(agent.ownedTasks);

  return { ...agent, boardByColumn };
}

function buildBoardFromDb(
  board: {
    columns: {
      key: BoardColumnKey;
      label: string;
      cards: {
        task: {
          id: string;
          title: string;
          lifecycle: import("@/generated/prisma/client").TaskLifecycle;
          priority: number;
        };
        taskId: string;
      }[];
    }[];
  },
) {
  return board.columns.map((col) => ({
    key: col.key,
    label: col.label,
    tasks: col.cards.map((c) => ({
      id: c.task.id,
      title: c.task.title,
      lifecycle: c.task.lifecycle,
      priority: c.task.priority,
      epic: null as { title: string } | null,
    })),
  }));
}

function buildAgentBoardFromTasks(
  tasks: {
    id: string;
    title: string;
    lifecycle: import("@/generated/prisma/client").TaskLifecycle;
    priority: number;
    epic: { title: string } | null;
  }[],
) {
  const columns: Record<
    BoardColumnKey,
    { key: BoardColumnKey; label: string; tasks: typeof tasks }
  > = {
    BACKLOG: { key: "BACKLOG", label: "Backlog", tasks: [] },
    READY: { key: "READY", label: "Ready", tasks: [] },
    IN_PROGRESS: { key: "IN_PROGRESS", label: "In Progress", tasks: [] },
    BLOCKED: { key: "BLOCKED", label: "Blocked", tasks: [] },
    REVIEW: { key: "REVIEW", label: "Review", tasks: [] },
    DONE: { key: "DONE", label: "Done", tasks: [] },
    FAILED: { key: "FAILED", label: "Failed", tasks: [] },
  };

  for (const task of tasks) {
    const col = lifecycleToColumn(task.lifecycle);
    columns[col].tasks.push(task);
  }

  return Object.values(columns);
}

export async function getAgentCurrentTask(agentId: string) {
  return prisma.task.findFirst({
    where: {
      ownerAgentId: agentId,
      lifecycle: { in: ["IN_PROGRESS", "ASSIGNED", "IN_REVIEW"] },
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true, lifecycle: true },
  });
}
