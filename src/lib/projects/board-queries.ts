import { prisma } from "@/lib/prisma";
import { lifecycleToColumn } from "@/lib/orchestration/board-sync";
import { BOARD_COLUMNS } from "@/lib/constants";
import type { BoardColumnKey } from "@/generated/prisma/client";

export type BoardColumnView = {
  key: BoardColumnKey | string;
  label: string;
  tasks: {
    id: string;
    title: string;
    lifecycle: string;
    priority: number;
    epic: { title: string } | null;
    owner: { id: string; displayName: string; role: string } | null;
  }[];
};

function buildBoardFromDb(
  board: {
    columns: {
      key: BoardColumnKey;
      label: string;
      cards: {
        task: {
          id: string;
          title: string;
          lifecycle: string;
          priority: number;
          epic: { title: string } | null;
          ownerAgent: {
            id: string;
            displayName: string;
            role: string;
          } | null;
        };
      }[];
    }[];
  },
): BoardColumnView[] {
  return board.columns.map((col) => ({
    key: col.key,
    label: col.label,
    tasks: col.cards.map((c) => ({
      id: c.task.id,
      title: c.task.title,
      lifecycle: c.task.lifecycle,
      priority: c.task.priority,
      epic: c.task.epic,
      owner: c.task.ownerAgent,
    })),
  }));
}

function buildBoardFromTasks(
  tasks: {
    id: string;
    title: string;
    lifecycle: import("@/generated/prisma/client").TaskLifecycle;
    priority: number;
    epic: { title: string } | null;
    ownerAgent: { id: string; displayName: string; role: string } | null;
  }[],
): BoardColumnView[] {
  const columns: BoardColumnView[] = BOARD_COLUMNS.map((col) => ({
    key: col.key,
    label: col.label,
    tasks: [],
  }));

  for (const task of tasks) {
    const colKey = lifecycleToColumn(task.lifecycle);
    const column = columns.find((c) => c.key === colKey);
    if (!column) continue;
    column.tasks.push({
      id: task.id,
      title: task.title,
      lifecycle: task.lifecycle,
      priority: task.priority,
      epic: task.epic,
      owner: task.ownerAgent,
    });
  }

  return columns;
}

export async function getProjectGlobalBoard(
  projectId: string,
): Promise<BoardColumnView[]> {
  const board = await prisma.board.findFirst({
    where: { projectId, isGlobal: true },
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
                  epic: { select: { title: true } },
                  ownerAgent: {
                    select: { id: true, displayName: true, role: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (board) return buildBoardFromDb(board);

  const tasks = await prisma.task.findMany({
    where: { projectId },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    select: {
      id: true,
      title: true,
      lifecycle: true,
      priority: true,
      epic: { select: { title: true } },
      ownerAgent: { select: { id: true, displayName: true, role: true } },
    },
  });

  return buildBoardFromTasks(tasks);
}
