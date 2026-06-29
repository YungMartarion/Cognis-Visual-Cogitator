"use client";

const LIFECYCLE_ORDER = [
  "DRAFT",
  "APPROVED",
  "QUEUED",
  "ASSIGNED",
  "IN_PROGRESS",
  "BLOCKED",
  "IN_REVIEW",
  "DONE",
  "FAILED",
  "CANCELED",
];

interface ProjectLifecycleCountsProps {
  lifecycleCounts: Record<string, number>;
  totalTasks: number;
  projectStatus: string;
  loading: boolean;
  error: string | null;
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

export function ProjectLifecycleCounts({
  lifecycleCounts,
  totalTasks,
  projectStatus,
  loading,
  error,
}: ProjectLifecycleCountsProps) {
  const done = lifecycleCounts.DONE ?? 0;
  const inFlight =
    (lifecycleCounts.IN_PROGRESS ?? 0) +
    (lifecycleCounts.IN_REVIEW ?? 0) +
    (lifecycleCounts.ASSIGNED ?? 0);

  const ordered = [
    ...LIFECYCLE_ORDER.filter((k) => lifecycleCounts[k] != null),
    ...Object.keys(lifecycleCounts).filter((k) => !LIFECYCLE_ORDER.includes(k)),
  ];

  if (totalTasks === 0 && ordered.length === 0) {
    return (
      <div className="pixel-border rounded bg-panel/70 p-4">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Task Lifecycle
        </h3>
        <p className="mt-3 text-sm text-muted">
          No tasks yet. Run Plan Project to decompose.
        </p>
      </div>
    );
  }

  return (
    <div className="pixel-border rounded bg-panel/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Task Lifecycle
        </h3>
        <div className="flex items-center gap-2">
          {projectStatus === "ACTIVE" || projectStatus === "PAUSED" ? (
            <span className="status-pulse font-mono text-[9px] uppercase text-matrix-dim">
              Live · 2s poll
            </span>
          ) : null}
          <span className="font-mono text-[10px] text-muted">
            {loading ? "syncing…" : `${done}/${totalTasks} done`}
          </span>
        </div>
      </div>

      {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}

      <p className="mt-1 text-xs text-muted">
        Wired to <code className="font-mono text-matrix-dim">GET /api/projects/:id</code>
        {inFlight > 0 ? ` · ${inFlight} in flight` : null}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {ordered.map((lifecycle) => (
          <span
            key={lifecycle}
            className={`rounded border px-2 py-0.5 font-mono text-[10px] ${toneForLifecycle(lifecycle)}`}
          >
            {lifecycle}: {lifecycleCounts[lifecycle]}
          </span>
        ))}
      </div>
    </div>
  );
}
