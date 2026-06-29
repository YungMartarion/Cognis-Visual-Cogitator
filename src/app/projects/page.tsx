import { CreateProjectForm } from "@/components/projects/create-project-form";
import { ProjectListItem } from "@/components/projects/project-list-item";
import { prisma } from "@/lib/prisma";
import { getCursorIntegrationStatus } from "@/lib/orchestration/cursor-config";

export default async function ProjectsPage() {
  let projects: Awaited<ReturnType<typeof loadProjects>> = [];
  let dbReady = true;
  const cursor = getCursorIntegrationStatus();

  try {
    projects = await loadProjects();
  } catch {
    dbReady = false;
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="text-2xl font-semibold text-matrix">Projects</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Create projects, decompose into epics and tasks, and drive orchestration
          through the approval gate.
          {cursor.configured ? (
            <span className="ml-2 font-mono text-[10px] uppercase text-matrix">
              · Run with Cursor SDK
            </span>
          ) : null}
        </p>
      </section>

      {!dbReady ? (
        <div className="pixel-border rounded border-amber/40 bg-panel/80 p-4 text-sm text-amber">
          Database not connected. Run{" "}
          <code className="font-mono text-matrix">npm run setup</code>.
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <CreateProjectForm />

        <div className="pixel-border rounded bg-panel/70 p-5">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            All Projects
          </h3>
          {projects.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No projects yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {projects.map((project) => (
                <ProjectListItem
                  key={project.id}
                  project={project}
                  cursorConfigured={cursor.configured}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

async function loadProjects() {
  return prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { tasks: true, agents: true, epics: true } },
    },
  });
}
