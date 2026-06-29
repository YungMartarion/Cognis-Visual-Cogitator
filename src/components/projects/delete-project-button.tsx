"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface DeleteProjectButtonProps {
  projectId: string;
  projectName: string;
  redirectTo?: string;
  compact?: boolean;
}

export function DeleteProjectButton({
  projectId,
  projectName,
  redirectTo = "/projects",
  compact = false,
}: DeleteProjectButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [removeDocs, setRemoveDocs] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canConfirm = confirmName.trim() === projectName.trim();

  async function handleDelete() {
    if (!canConfirm) return;

    setLoading(true);
    setError(null);

    try {
      const params = removeDocs ? "?removeDocs=true" : "";
      const res = await fetch(`/api/projects/${projectId}${params}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Delete failed");

      setOpen(false);
      router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    if (loading) return;
    setOpen(false);
    setConfirmName("");
    setRemoveDocs(false);
    setError(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          compact
            ? "rounded border border-danger/40 px-2 py-1 font-mono text-[10px] text-danger hover:border-danger"
            : "rounded border border-danger/40 px-3 py-1.5 font-mono text-xs text-danger hover:border-danger"
        }
      >
        Delete
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-project-title"
            className="pixel-border w-full max-w-md rounded bg-panel p-5 shadow-xl"
          >
            <h3
              id="delete-project-title"
              className="font-mono text-sm uppercase tracking-[0.15em] text-danger"
            >
              Delete Project
            </h3>
            <p className="mt-3 text-sm text-muted">
              This permanently removes{" "}
              <span className="text-foreground">«{projectName}»</span> from
              Cognis — tasks, agents, approvals, and related records. This
              cannot be undone.
            </p>

            <label className="mt-4 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={removeDocs}
                onChange={(e) => setRemoveDocs(e.target.checked)}
                className="mt-1"
              />
              <span>
                Also delete{" "}
                <code className="font-mono text-[11px] text-matrix-dim">
                  docs/projects/…
                </code>{" "}
                from the repo (off by default)
              </span>
            </label>

            <label className="mt-4 block space-y-1">
              <span className="font-mono text-xs text-muted">
                Type project name to confirm
              </span>
              <input
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                className="w-full rounded border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-danger"
                placeholder={projectName}
                autoFocus
              />
            </label>

            {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleClose}
                className="rounded border border-border px-3 py-1.5 font-mono text-xs hover:border-matrix disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canConfirm || loading}
                onClick={handleDelete}
                className="rounded border border-danger bg-danger/10 px-3 py-1.5 font-mono text-xs text-danger hover:bg-danger/20 disabled:opacity-50"
              >
                {loading ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
