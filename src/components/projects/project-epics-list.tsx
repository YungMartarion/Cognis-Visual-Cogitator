interface ProjectEpicsListProps {
  epics: {
    id: string;
    title: string;
    tasks: {
      id: string;
      title: string;
      lifecycle: string;
      ownerAgent: { displayName: string } | null;
    }[];
  }[];
  loading?: boolean;
}

function toneForLifecycle(lifecycle: string): string {
  switch (lifecycle) {
    case "DONE":
      return "border-matrix/50 text-matrix";
    case "IN_PROGRESS":
    case "IN_REVIEW":
      return "border-matrix/30 text-matrix-dim";
    case "BLOCKED":
    case "FAILED":
      return "border-danger/40 text-danger";
    case "CANCELED":
      return "border-muted/40 text-muted";
    default:
      return "border-border text-muted";
  }
}

export function ProjectEpicsList({ epics, loading }: ProjectEpicsListProps) {
  const taskCount = epics.reduce((sum, epic) => sum + epic.tasks.length, 0);
  const doneCount = epics.reduce(
    (sum, epic) => sum + epic.tasks.filter((t) => t.lifecycle === "DONE").length,
    0,
  );

  return (
    <div className="pixel-border rounded bg-panel/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Epics & Tasks
        </h3>
        <span className="font-mono text-[10px] text-muted">
          {loading ? "syncing…" : `${doneCount}/${taskCount} done`}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted">
        Live lifecycle via{" "}
        <code className="font-mono text-matrix-dim">GET /api/projects/:id</code>
      </p>
      {epics.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No epics planned.</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {epics.map((epic) => (
            <li key={epic.id}>
              <p className="font-medium text-foreground">{epic.title}</p>
              <ul className="mt-2 space-y-2 border-l border-border pl-3">
                {epic.tasks.map((task) => (
                  <li key={task.id} className="text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span>{task.title}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${toneForLifecycle(task.lifecycle)}`}
                      >
                        {task.lifecycle}
                      </span>
                    </div>
                    {task.ownerAgent ? (
                      <p className="text-xs text-muted">{task.ownerAgent.displayName}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
