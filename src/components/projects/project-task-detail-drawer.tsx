"use client";

import Link from "next/link";
import { useProjectTaskDetail } from "@/hooks/use-project-task-detail";

interface ProjectTaskDetailDrawerProps {
  projectId: string;
  taskId: string | null;
  onClose: () => void;
  onSelectTask?: (taskId: string) => void;
}

export function ProjectTaskDetailDrawer({
  projectId,
  taskId,
  onClose,
  onSelectTask,
}: ProjectTaskDetailDrawerProps) {
  const { task, loading, error } = useProjectTaskDetail(projectId, taskId);

  if (!taskId) return null;

  return (
    <>
      <button
        type="button"
        className="fixed inset-0 z-40 bg-black/50"
        aria-label="Close task detail"
        onClick={onClose}
      />
      <aside className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-border bg-panel shadow-xl">
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
            Task detail
          </p>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-xs text-muted hover:text-matrix"
          >
            ✕ Close
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          {loading && !task ? (
            <p className="text-sm text-muted">Loading task…</p>
          ) : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}

          {task ? (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-semibold text-matrix">{task.title}</h3>
                <p className="mt-1 font-mono text-[10px] uppercase text-muted">
                  {task.lifecycle} · priority {task.priority}
                </p>
              </div>

              {task.description ? (
                <div>
                  <p className="font-mono text-[10px] uppercase text-muted">Description</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                    {task.description}
                  </p>
                </div>
              ) : null}

              {task.acceptanceCriteria ? (
                <div>
                  <p className="font-mono text-[10px] uppercase text-muted">
                    Acceptance criteria
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                    {task.acceptanceCriteria}
                  </p>
                </div>
              ) : null}

              {task.ownerAgent ? (
                <div>
                  <p className="font-mono text-[10px] uppercase text-muted">Owner</p>
                  <Link
                    href={`/agents/${task.ownerAgent.id}`}
                    className="mt-1 inline-block text-sm text-matrix hover:underline"
                  >
                    {task.ownerAgent.displayName}
                  </Link>
                  <p className="font-mono text-[10px] uppercase text-muted">
                    {task.ownerAgent.role}
                  </p>
                </div>
              ) : null}

              {task.epic ? (
                <div>
                  <p className="font-mono text-[10px] uppercase text-muted">Epic</p>
                  <p className="mt-1 text-sm text-foreground">{task.epic.title}</p>
                </div>
              ) : null}

              {task.dependencies.length > 0 ? (
                <div>
                  <p className="font-mono text-[10px] uppercase text-muted">Blocked by</p>
                  <ul className="mt-2 space-y-1">
                    {task.dependencies.map((dep) => (
                      <li
                        key={dep.blockingTaskId}
                        className="rounded border border-border/70 bg-surface/50 px-2 py-1.5 text-sm"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTask?.(dep.blockingTaskId)}
                          className="text-left hover:text-matrix"
                        >
                          {dep.blockingTask.title}
                        </button>
                        <p className="font-mono text-[10px] uppercase text-muted">
                          {dep.blockingTask.lifecycle}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <p className="font-mono text-[9px] text-muted">
                Wired to{" "}
                <code className="text-matrix-dim">
                  GET /api/projects/:id/tasks/:taskId
                </code>
              </p>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}
