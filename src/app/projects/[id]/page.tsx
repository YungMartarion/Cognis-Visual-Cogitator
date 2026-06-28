import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectActions } from "@/components/projects/project-actions";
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
      </div>

      <ProjectActions
        projectId={project.id}
        status={project.status}
        hasPendingApproval={project.approvalRequests.length > 0}
      />

      {project.repos.length > 0 ? (
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Repos
          </h3>
          <ul className="mt-2 space-y-1 text-sm">
            {project.repos.map((repo) => (
              <li key={repo.id} className="font-mono text-xs text-muted">
                {repo.name}
                {repo.url ? ` · ${repo.url}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Task Graph Summary
          </h3>
          {allTasks.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No tasks yet. Run Plan Project to decompose.
            </p>
          ) : (
            <>
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.entries(lifecycleCounts).map(([lifecycle, count]) => (
                  <span
                    key={lifecycle}
                    className="rounded border border-border px-2 py-0.5 font-mono text-[10px] text-muted"
                  >
                    {lifecycle}: {count}
                  </span>
                ))}
              </div>
              {edges.length > 0 ? (
                <ul className="mt-4 space-y-1 font-mono text-xs text-muted">
                  {edges.map((edge, i) => (
                    <li key={`${edge.from}-${edge.to}-${i}`}>
                      <span className="text-matrix-dim">{edge.from}</span>
                      {" → "}
                      <span className="text-foreground">{edge.to}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </div>

        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Epics & Tasks
          </h3>
          {project.epics.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No epics planned.</p>
          ) : (
            <ul className="mt-3 space-y-4">
              {project.epics.map((epic) => (
                <li key={epic.id}>
                  <p className="font-medium text-foreground">{epic.title}</p>
                  <ul className="mt-2 space-y-2 border-l border-border pl-3">
                    {epic.tasks.map((task) => (
                      <li key={task.id} className="text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span>{task.title}</span>
                          <span className="font-mono text-[10px] uppercase text-muted">
                            {task.lifecycle}
                          </span>
                        </div>
                        {task.ownerAgent ? (
                          <p className="text-xs text-muted">
                            {task.ownerAgent.displayName}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
