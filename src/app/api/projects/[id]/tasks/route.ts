import { NextResponse } from "next/server";
import { z } from "zod";
import { emitSystemEvent } from "@/lib/events/emitter";
import { getAgentByRole } from "@/lib/orchestration/agents";
import { syncTaskBoardCard } from "@/lib/orchestration/board-sync";
import { prisma } from "@/lib/prisma";
import { AgentRole, TaskLifecycle } from "@/generated/prisma/client";

type RouteContext = { params: Promise<{ id: string }> };

const createTaskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  acceptanceCriteria: z.string().max(2000).optional(),
  epicId: z.string().optional(),
  ownerRole: z.nativeEnum(AgentRole).optional(),
  priority: z.number().int().min(0).max(10).optional(),
  blockingTaskIds: z.array(z.string()).optional(),
});

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const tasks = await prisma.task.findMany({
    where: { projectId: id },
    orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
    include: {
      ownerAgent: { select: { id: true, role: true, displayName: true } },
      epic: { select: { id: true, title: true } },
      dependencies: {
        select: { blockingTaskId: true, dependentTaskId: true },
      },
    },
  });

  return NextResponse.json({ tasks });
}

export async function POST(request: Request, context: RouteContext) {
  const { id: projectId } = await context.params;

  const body = await request.json();
  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
    });

    let ownerAgentId: string | undefined;
    if (parsed.data.ownerRole) {
      const agent = await getAgentByRole(projectId, parsed.data.ownerRole);
      ownerAgentId = agent?.id;
    }

    const task = await prisma.task.create({
      data: {
        projectId,
        epicId: parsed.data.epicId,
        title: parsed.data.title,
        description: parsed.data.description,
        acceptanceCriteria: parsed.data.acceptanceCriteria,
        ownerAgentId,
        lifecycle: TaskLifecycle.DRAFT,
        priority: parsed.data.priority ?? 0,
      },
    });

    if (parsed.data.blockingTaskIds?.length) {
      await prisma.taskDependency.createMany({
        data: parsed.data.blockingTaskIds.map((blockingTaskId) => ({
          dependentTaskId: task.id,
          blockingTaskId,
        })),
      });
    }

    await syncTaskBoardCard(task);

    await emitSystemEvent({
      aggregateType: "Task",
      aggregateId: task.id,
      eventType: "TaskCreated",
      payload: {
        projectId,
        title: task.title,
        lifecycle: task.lifecycle,
      },
      correlationId: projectId,
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Create failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
