import { NextResponse } from "next/server";
import { getProjectGlobalBoard } from "@/lib/projects/board-queries";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const project = await prisma.project.findUnique({
    where: { id },
    select: { id: true, name: true },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const columns = await getProjectGlobalBoard(id);

  const taskCount = columns.reduce((sum, col) => sum + col.tasks.length, 0);

  return NextResponse.json({
    project,
    columns,
    taskCount,
  });
}
