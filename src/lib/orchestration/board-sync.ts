import { prisma } from "@/lib/prisma";
import {
  BoardColumnKey,
  TaskLifecycle,
  type Task,
} from "@/generated/prisma/client";

const LIFECYCLE_TO_COLUMN: Partial<Record<TaskLifecycle, BoardColumnKey>> = {
  [TaskLifecycle.DRAFT]: BoardColumnKey.BACKLOG,
  [TaskLifecycle.DECOMPOSED]: BoardColumnKey.BACKLOG,
  [TaskLifecycle.AWAITING_APPROVAL]: BoardColumnKey.BACKLOG,
  [TaskLifecycle.APPROVED]: BoardColumnKey.BACKLOG,
  [TaskLifecycle.QUEUED]: BoardColumnKey.READY,
  [TaskLifecycle.ASSIGNED]: BoardColumnKey.READY,
  [TaskLifecycle.IN_PROGRESS]: BoardColumnKey.IN_PROGRESS,
  [TaskLifecycle.BLOCKED]: BoardColumnKey.BLOCKED,
  [TaskLifecycle.IN_REVIEW]: BoardColumnKey.REVIEW,
  [TaskLifecycle.DONE]: BoardColumnKey.DONE,
  [TaskLifecycle.FAILED]: BoardColumnKey.FAILED,
  [TaskLifecycle.REJECTED]: BoardColumnKey.FAILED,
  [TaskLifecycle.CANCELED]: BoardColumnKey.FAILED,
};

export function lifecycleToColumn(lifecycle: TaskLifecycle): BoardColumnKey {
  return LIFECYCLE_TO_COLUMN[lifecycle] ?? BoardColumnKey.BACKLOG;
}

async function syncTaskOnBoard(
  boardId: string,
  columns: { id: string; key: BoardColumnKey }[],
  taskId: string,
  columnKey: BoardColumnKey,
) {
  const targetColumn = columns.find((c) => c.key === columnKey);
  if (!targetColumn) return;

  const columnIds = columns.map((c) => c.id);
  const existing = await prisma.boardCard.findFirst({
    where: { taskId, column: { boardId } },
  });

  if (existing) {
    if (existing.columnId !== targetColumn.id) {
      await prisma.boardCard.update({
        where: { id: existing.id },
        data: { columnId: targetColumn.id },
      });
    }
    await prisma.boardCard.deleteMany({
      where: {
        taskId,
        columnId: { in: columnIds.filter((id) => id !== targetColumn.id) },
      },
    });
    return;
  }

  const maxPos = await prisma.boardCard.aggregate({
    where: { columnId: targetColumn.id },
    _max: { position: true },
  });

  await prisma.boardCard.create({
    data: {
      columnId: targetColumn.id,
      taskId,
      position: (maxPos._max.position ?? -1) + 1,
    },
  });

  // Remove stale cards on other columns of the same board
  await prisma.boardCard.deleteMany({
    where: {
      taskId,
      columnId: { in: columnIds.filter((id) => id !== targetColumn.id) },
    },
  });
}

export async function syncTaskBoardCard(
  task: Pick<Task, "id" | "projectId" | "lifecycle" | "ownerAgentId">,
) {
  const columnKey = lifecycleToColumn(task.lifecycle);

  const boards = await prisma.board.findMany({
    where: task.ownerAgentId
      ? {
          projectId: task.projectId,
          OR: [{ isGlobal: true }, { agentId: task.ownerAgentId }],
        }
      : { projectId: task.projectId, isGlobal: true },
    include: { columns: true },
  });

  for (const board of boards) {
    if (!board.isGlobal && board.agentId !== task.ownerAgentId) continue;
    await syncTaskOnBoard(board.id, board.columns, task.id, columnKey);
  }
}
