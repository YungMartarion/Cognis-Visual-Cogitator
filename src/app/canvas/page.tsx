import { prisma } from "@/lib/prisma";
import { CanvasView } from "@/components/canvas/canvas-view";

export default async function CanvasPage() {
  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true },
  });

  const defaultProjectId = projects[0]?.id ?? "";
  let initialData = null;

  if (defaultProjectId) {
    const [tasks, dependencies, notes] = await Promise.all([
      prisma.task.findMany({
        where: { projectId: defaultProjectId },
        select: {
          id: true,
          title: true,
          lifecycle: true,
          ownerAgent: { select: { displayName: true, role: true } },
        },
      }),
      prisma.taskDependency.findMany({
        where: { dependentTask: { projectId: defaultProjectId } },
        select: { id: true, dependentTaskId: true, blockingTaskId: true },
      }),
      prisma.memoryEntry.findMany({
        where: {
          projectId: defaultProjectId,
          scope: "WORKSPACE",
          key: { startsWith: "canvas:note:" },
        },
        orderBy: { updatedAt: "desc" },
        select: { id: true, content: true, updatedAt: true },
      }),
    ]);
    initialData = {
      projectId: defaultProjectId,
      tasks,
      dependencies,
      whiteboardNotes: notes.map((n) => ({
        ...n,
        updatedAt: n.updatedAt.toISOString(),
      })),
    };
  }

  return (
    <CanvasView
      projects={projects}
      initialData={initialData}
    />
  );
}
