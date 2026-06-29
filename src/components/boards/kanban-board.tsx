import type { BoardColumnKey } from "@/generated/prisma/client";
import Link from "next/link";

interface KanbanTask {
  id: string;
  title: string;
  lifecycle?: string;
  priority?: number;
  epic?: { title: string } | null;
  owner?: { id?: string; displayName: string } | null;
}

interface KanbanColumn {
  key: BoardColumnKey | string;
  label: string;
  tasks: KanbanTask[];
}

interface KanbanBoardProps {
  columns: KanbanColumn[];
  taskLinkPrefix?: string;
  onTaskClick?: (taskId: string) => void;
  showOwner?: boolean;
  compact?: boolean;
}

const COLUMN_TONE: Partial<Record<string, string>> = {
  IN_PROGRESS: "border-matrix/50",
  BLOCKED: "border-amber/50",
  REVIEW: "border-matrix-dim/50",
  DONE: "border-matrix/30",
  FAILED: "border-danger/50",
};

export function KanbanBoard({
  columns,
  taskLinkPrefix,
  onTaskClick,
  showOwner,
  compact,
}: KanbanBoardProps) {
  const colMin = compact ? "min-w-[120px]" : "min-w-[180px]";
  const cardText = compact ? "text-xs" : "text-sm";

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {columns.map((col) => (
        <div
          key={col.key}
          className={`${colMin} flex-1 rounded border bg-surface/50 ${COLUMN_TONE[col.key] ?? "border-border"}`}
        >
          <div className={`border-b border-border ${compact ? "px-2 py-1.5" : "px-3 py-2"}`}>
            <p className="font-mono text-[10px] uppercase tracking-wider text-matrix">
              {col.label}
            </p>
            <p className="text-xs text-muted">{col.tasks.length}</p>
          </div>
          <ul className={`space-y-2 ${compact ? "p-1.5" : "p-2"}`}>
            {col.tasks.length === 0 ? (
              <li className="px-2 py-4 text-center text-xs text-muted">—</li>
            ) : (
              col.tasks.map((task) => (
                <li
                  key={task.id}
                  className={`rounded border border-border/70 bg-panel/80 px-2 py-2 ${cardText}`}
                >
                  {onTaskClick ? (
                    <button
                      type="button"
                      onClick={() => onTaskClick(task.id)}
                      className="text-left hover:text-matrix"
                    >
                      {task.title}
                    </button>
                  ) : taskLinkPrefix ? (
                    <Link
                      href={`${taskLinkPrefix}/${task.id}`}
                      className="hover:text-matrix"
                    >
                      {task.title}
                    </Link>
                  ) : (
                    <span>{task.title}</span>
                  )}
                  {showOwner && task.owner ? (
                    <p className="mt-0.5 text-[10px] text-matrix-dim">
                      {task.owner.id ? (
                        <Link href={`/agents/${task.owner.id}`} className="hover:text-matrix">
                          {task.owner.displayName}
                        </Link>
                      ) : (
                        task.owner.displayName
                      )}
                    </p>
                  ) : null}
                  {task.lifecycle ? (
                    <p className="mt-1 font-mono text-[10px] uppercase text-muted">
                      {task.lifecycle}
                    </p>
                  ) : null}
                  {task.epic ? (
                    <p className="mt-0.5 text-[10px] text-muted">{task.epic.title}</p>
                  ) : null}
                </li>
              ))
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
