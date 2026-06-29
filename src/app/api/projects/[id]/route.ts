import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { deleteProject } from "@/lib/projects/service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      repos: true,
      epics: {
        orderBy: { priority: "desc" },
        include: { _count: { select: { tasks: true } } },
      },
      tasks: {
        orderBy: [{ priority: "desc" }, { createdAt: "asc" }],
        include: {
          ownerAgent: { select: { id: true, role: true, displayName: true } },
          dependencies: {
            include: {
              blockingTask: { select: { id: true, title: true, lifecycle: true } },
            },
          },
        },
      },
      approvalRequests: {
        orderBy: { createdAt: "desc" },
        take: 5,
      },
      _count: { select: { agents: true, tasks: true, epics: true } },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const lifecycleCounts = project.tasks.reduce(
    (acc, task) => {
      acc[task.lifecycle] = (acc[task.lifecycle] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return NextResponse.json({
    project,
    taskGraph: {
      nodes: project.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        lifecycle: t.lifecycle,
        owner: t.ownerAgent?.displayName,
        priority: t.priority,
      })),
      edges: project.tasks.flatMap((t) =>
        t.dependencies.map((d) => ({
          from: d.blockingTaskId,
          to: t.id,
          blockingTitle: d.blockingTask.title,
        })),
      ),
      lifecycleCounts,
    },
  });
}

export async function DELETE(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const removeDocs =
    new URL(request.url).searchParams.get("removeDocs") === "true";

  const existing = await prisma.project.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  try {
    const result = await deleteProject(id, { removeDocs });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
