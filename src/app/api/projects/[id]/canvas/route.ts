import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { emitSystemEvent } from "@/lib/events/emitter";
import { MemoryScope } from "@/generated/prisma/client";

type RouteContext = { params: Promise<{ id: string }> };

const NOTE_KEY_PREFIX = "canvas:note:";

export async function GET(_request: Request, context: RouteContext) {
  const { id: projectId } = await context.params;

  const [tasks, dependencies, notes, project] = await Promise.all([
    prisma.task.findMany({
      where: { projectId },
      select: {
        id: true,
        title: true,
        lifecycle: true,
        ownerAgentId: true,
        ownerAgent: { select: { displayName: true, role: true } },
      },
    }),
    prisma.taskDependency.findMany({
      where: { dependentTask: { projectId } },
      select: {
        id: true,
        dependentTaskId: true,
        blockingTaskId: true,
      },
    }),
    prisma.memoryEntry.findMany({
      where: {
        projectId,
        scope: MemoryScope.WORKSPACE,
        key: { startsWith: NOTE_KEY_PREFIX },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, name: true },
    }),
  ]);

  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const whiteboardNotes = notes.map((n) => ({
    id: n.id,
    key: n.key,
    content: n.content,
    updatedAt: n.updatedAt,
  }));

  return NextResponse.json({
    project,
    tasks,
    dependencies,
    whiteboardNotes,
  });
}

export async function POST(request: Request, context: RouteContext) {
  const { id: projectId } = await context.params;
  const body = await request.json();
  const content = typeof body.content === "string" ? body.content.trim() : "";

  if (!content) {
    return NextResponse.json({ error: "content required" }, { status: 400 });
  }

  const key = `${NOTE_KEY_PREFIX}${Date.now()}`;
  const note = await prisma.memoryEntry.create({
    data: {
      scope: MemoryScope.WORKSPACE,
      projectId,
      key,
      content,
    },
  });

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: projectId,
    eventType: "CanvasNoteAdded",
    payload: { noteId: note.id, key },
    correlationId: projectId,
  });

  return NextResponse.json({ note }, { status: 201 });
}
