import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string; taskId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id: projectId, taskId } = await context.params;

  const task = await prisma.task.findFirst({
    where: { id: taskId, projectId },
    include: {
      ownerAgent: { select: { id: true, role: true, displayName: true } },
      epic: { select: { id: true, title: true } },
      dependencies: {
        include: {
          blockingTask: { select: { id: true, title: true, lifecycle: true } },
        },
      },
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  return NextResponse.json({ task });
}
