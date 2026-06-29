"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KanbanBoard } from "@/components/boards/kanban-board";
import { ProjectTaskDetailDrawer } from "@/components/projects/project-task-detail-drawer";
import { useProjectBoard } from "@/hooks/use-project-board";
import type { BoardColumnView } from "@/lib/projects/board-queries";

interface ProjectBoardPanelProps {
  projectId: string;
  projectStatus: string;
  initialColumns: BoardColumnView[];
}

export function ProjectBoardPanel({
  projectId,
  projectStatus,
  initialColumns,
}: ProjectBoardPanelProps) {
  const router = useRouter();
  const { columns, taskCount, loading, error, reload } = useProjectBoard(
    projectId,
    initialColumns,
    projectStatus,
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const openTask = useCallback((taskId: string) => {
    setSelectedTaskId(taskId);
    window.history.replaceState(null, "", `#task-${taskId}`);
  }, []);

  const closeTask = useCallback(() => {
    setSelectedTaskId(null);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    const match = hash.match(/^#task-(.+)$/);
    if (match) setSelectedTaskId(match[1]);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeTask();
    };
    if (selectedTaskId) {
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
  }, [selectedTaskId, closeTask]);

  const handleReload = () => {
    void reload();
    router.refresh();
  };

  return (
    <>
      <section id="board" className="scroll-mt-16 pixel-border rounded bg-panel/70 p-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Project Board
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={handleReload}
              className="rounded border border-border px-2 py-0.5 font-mono text-[9px] uppercase text-muted hover:border-matrix hover:text-matrix disabled:opacity-50"
            >
              Refresh
            </button>
            <span className="font-mono text-[10px] text-muted">
              {loading ? "syncing…" : `${taskCount} tasks`}
            </span>
            {projectStatus === "ACTIVE" || projectStatus === "PAUSED" ? (
              <span className="status-pulse font-mono text-[9px] uppercase text-matrix-dim">
                Live
              </span>
            ) : null}
          </div>
        </div>
        <p className="mt-1 text-xs text-muted">
          Global kanban — click a card for detail. Synced via{" "}
          <code className="font-mono text-matrix-dim">GET /api/projects/:id/board</code>
        </p>
        {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}
        <div className="mt-4">
          {taskCount === 0 ? (
            <p className="text-sm text-muted">
              No tasks on the board yet. Plan the project or add a task below.
            </p>
          ) : (
            <KanbanBoard
              columns={columns.map((col) => ({
                key: col.key,
                label: col.label,
                tasks: col.tasks.map((t) => ({
                  id: t.id,
                  title: t.title,
                  lifecycle: t.lifecycle,
                  priority: t.priority,
                  epic: t.epic,
                  owner: t.owner,
                })),
              }))}
              showOwner
              onTaskClick={openTask}
            />
          )}
        </div>
      </section>

      <ProjectTaskDetailDrawer
        projectId={projectId}
        taskId={selectedTaskId}
        onClose={closeTask}
        onSelectTask={openTask}
      />
    </>
  );
}
