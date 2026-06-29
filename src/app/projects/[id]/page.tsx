import Link from "next/link";
import { notFound } from "next/navigation";
import { DiscoveryPanel } from "@/components/discovery/discovery-panel";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import { CreateTaskForm } from "@/components/projects/create-task-form";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { ProjectActions } from "@/components/projects/project-actions";
import { ProjectBoardPanel } from "@/components/projects/project-board-panel";
import { ProjectDocsIndex } from "@/components/projects/project-docs-index";
import { ProjectObservabilitySection } from "@/components/projects/project-observability-section";
import { ProjectRepoPanel } from "@/components/projects/project-repo-panel";
import { ProjectSectionNav } from "@/components/projects/project-section-nav";
import { getProjectGlobalBoard } from "@/lib/projects/board-queries";
import { getProjectDiscoveryStatus } from "@/lib/projects/discovery";
import { prisma } from "@/lib/prisma";

type PageProps = { params: Promise<{ id: string }> };

export default async function ProjectDetailPage({ params }: PageProps) {
  const { id } = await params;

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      repos: true,
      epics: {
        orderBy: { priority: "desc" },
        include: {
          tasks: {
            orderBy: { priority: "desc" },
            include: {
              ownerAgent: { select: { displayName: true, role: true } },
              dependencies: {
                include: { blockingTask: { select: { title: true } } },
              },
            },
          },
        },
      },
      tasks: {
        where: { epicId: null },
        orderBy: { createdAt: "asc" },
      },
      approvalRequests: {
        where: { status: "PENDING" },
        take: 1,
      },
    },
  });

  if (!project) notFound();

  const [discoveryStatus, boardColumns] = await Promise.all([
    getProjectDiscoveryStatus(id),
    getProjectGlobalBoard(id),
  ]);

  const allTasks = project.epics.flatMap((e) => e.tasks);
  const edges = allTasks.flatMap((t) =>
    t.dependencies.map((d) => ({
      from: d.blockingTask.title,
      to: t.title,
    })),
  );

  const lifecycleCounts = allTasks.reduce(
    (acc, t) => {
      acc[t.lifecycle] = (acc[t.lifecycle] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="space-y-6">
      <RealtimeRefresh room={`project:${id}`} />

      <div className="flex items-start justify-between gap-4">
        <div>
          <Link
            href="/projects"
            className="font-mono text-xs text-matrix-dim hover:text-matrix"
          >
            ← Projects
          </Link>
          <h2 className="mt-2 text-2xl font-semibold text-matrix">
            {project.name}
          </h2>
          {project.description ? (
            <p className="mt-1 max-w-2xl text-sm text-muted">
              {project.description}
            </p>
          ) : null}
          <p className="mt-2 font-mono text-xs uppercase text-muted">
            Status: {project.status}
          </p>
        </div>
        <DeleteProjectButton
          projectId={project.id}
          projectName={project.name}
        />
      </div>

      <ProjectSectionNav projectId={project.id} />

      <ProjectActions
        projectId={project.id}
        status={project.status}
        hasPendingApproval={project.approvalRequests.length > 0}
      />

      <section id="board" className="scroll-mt-16">
        <ProjectBoardPanel
          projectId={project.id}
          projectStatus={project.status}
          initialColumns={boardColumns}
        />
      </section>

      <section id="discovery" className="scroll-mt-16">
        <DiscoveryPanel projectId={project.id} initialStatus={discoveryStatus} />
      </section>

      <section id="docs" className="scroll-mt-16">
        <ProjectDocsIndex projectId={project.id} projectName={project.name} />
      </section>

      <section id="repo" className="scroll-mt-16">
        <ProjectRepoPanel projectId={project.id} repos={project.repos} />
      </section>

      <section id="tasks" className="scroll-mt-16">
        <CreateTaskForm projectId={project.id} />
      </section>

      <section id="observability" className="scroll-mt-16">
        <ProjectObservabilitySection
          projectId={project.id}
          projectStatus={project.status}
          initialCounts={lifecycleCounts}
          initialEdges={edges}
          epics={project.epics.map((epic) => ({
            id: epic.id,
            title: epic.title,
            tasks: epic.tasks.map((task) => ({
              id: task.id,
              title: task.title,
              lifecycle: task.lifecycle,
              ownerAgent: task.ownerAgent,
            })),
          }))}
        />
      </section>
    </div>
  );
}
