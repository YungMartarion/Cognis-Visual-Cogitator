"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ProjectSource = "local" | "remote";

export function CreateProjectForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState<ProjectSource>("local");
  const [localPath, setLocalPath] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const payload: Record<string, string | undefined> = {
        name,
        description: description || undefined,
      };

      if (source === "local") {
        if (!localPath.trim()) {
          throw new Error("Local folder path is required");
        }
        payload.localPath = localPath.trim();
      } else if (repoUrl.trim()) {
        payload.repoUrl = repoUrl.trim();
      }

      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.formErrors?.[0] ??
            data.error?.fieldErrors?.localPath?.[0] ??
            (typeof data.error === "string" ? data.error : null) ??
            "Create failed",
        );
      }

      router.push(`/projects/${data.project.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="pixel-border rounded bg-panel/70 p-5 space-y-4"
    >
      <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
        New Project
      </h3>

      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <label className="block space-y-1">
        <span className="font-mono text-xs text-muted">Name</span>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-matrix"
          placeholder="My delivery project"
        />
      </label>

      <label className="block space-y-1">
        <span className="font-mono text-xs text-muted">Description</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className="w-full rounded border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-matrix"
        />
      </label>

      <fieldset className="space-y-2">
        <legend className="font-mono text-xs text-muted">Workspace</legend>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSource("local")}
            className={`rounded border px-3 py-1.5 font-mono text-xs transition ${
              source === "local"
                ? "border-matrix text-matrix"
                : "border-border text-muted hover:border-matrix-dim"
            }`}
          >
            Local folder
          </button>
          <button
            type="button"
            onClick={() => setSource("remote")}
            className={`rounded border px-3 py-1.5 font-mono text-xs transition ${
              source === "remote"
                ? "border-matrix text-matrix"
                : "border-border text-muted hover:border-matrix-dim"
            }`}
          >
            Remote repo
          </button>
        </div>
      </fieldset>

      {source === "local" ? (
        <label className="block space-y-1">
          <span className="font-mono text-xs text-muted">
            Local path (absolute)
          </span>
          <input
            required
            value={localPath}
            onChange={(e) => setLocalPath(e.target.value)}
            className="w-full rounded border border-border bg-surface px-3 py-2 font-mono text-sm outline-none focus:border-matrix"
            placeholder="C:\project\my-app"
          />
          <p className="text-xs text-muted">
            Cursor SDK will run agents in this folder. The directory must already
            exist on disk.
          </p>
        </label>
      ) : (
        <label className="block space-y-1">
          <span className="font-mono text-xs text-muted">Repo URL (optional)</span>
          <input
            type="url"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            className="w-full rounded border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-matrix"
            placeholder="https://github.com/org/repo"
          />
        </label>
      )}

      <button
        type="submit"
        disabled={loading}
        className="rounded border border-matrix bg-surface px-4 py-2 font-mono text-xs text-matrix transition hover:bg-panel disabled:opacity-50"
      >
        {loading ? "Creating…" : "Create Project"}
      </button>
    </form>
  );
}
