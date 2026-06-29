"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type RepoInfo = {
  id: string;
  name: string;
  url: string | null;
  localPath: string | null;
};

interface ProjectRepoPanelProps {
  projectId: string;
  repos: RepoInfo[];
}

export function ProjectRepoPanel({ projectId, repos }: ProjectRepoPanelProps) {
  const router = useRouter();
  const primary = repos[0];
  const [editing, setEditing] = useState(false);
  const [localPath, setLocalPath] = useState(primary?.localPath ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch(`/api/projects/${projectId}/repo`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ localPath: localPath.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "Update failed",
        );
      }
      setMessage("Workspace path updated");
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="pixel-border rounded bg-panel/70 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Workspace
        </h3>
        {!editing ? (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setError(null);
              setMessage(null);
              setLocalPath(primary?.localPath ?? "");
            }}
            className="rounded border border-border px-2 py-1 font-mono text-[10px] uppercase text-muted hover:border-matrix hover:text-matrix"
          >
            {primary?.localPath ? "Edit path" : "Set local path"}
          </button>
        ) : null}
      </div>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-matrix">{message}</p> : null}

      {editing ? (
        <form onSubmit={handleSave} className="space-y-3">
          <label className="block space-y-1">
            <span className="font-mono text-xs text-muted">Local path</span>
            <input
              required
              value={localPath}
              onChange={(e) => setLocalPath(e.target.value)}
              className="w-full rounded border border-border bg-surface px-3 py-2 font-mono text-sm outline-none focus:border-matrix"
              placeholder="C:\project\my-app"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading}
              className="rounded border border-matrix px-3 py-1.5 font-mono text-xs text-matrix hover:bg-panel disabled:opacity-50"
            >
              {loading ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => setEditing(false)}
              className="rounded border border-border px-3 py-1.5 font-mono text-xs text-muted hover:border-matrix-dim disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <ul className="space-y-2 text-sm">
          {repos.length === 0 ? (
            <li className="text-sm text-muted">
              No workspace linked. Set a local folder so Cursor SDK targets the
              right directory.
            </li>
          ) : (
            repos.map((repo) => (
              <li key={repo.id} className="space-y-1">
                <p className="font-medium text-foreground">{repo.name}</p>
                {repo.localPath ? (
                  <p className="font-mono text-xs text-matrix break-all">
                    {repo.localPath}
                  </p>
                ) : (
                  <p className="font-mono text-xs text-amber">
                    No local path — agents fall back to CURSOR_LOCAL_CWD
                  </p>
                )}
                {repo.url ? (
                  <p className="font-mono text-xs text-muted break-all">
                    {repo.url}
                  </p>
                ) : null}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
