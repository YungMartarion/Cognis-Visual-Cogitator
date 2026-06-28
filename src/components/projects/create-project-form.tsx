"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CreateProjectForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || undefined,
          repoUrl: repoUrl || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.formErrors?.[0] ?? data.error ?? "Create failed");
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
    <form onSubmit={handleSubmit} className="pixel-border rounded bg-panel/70 p-5 space-y-4">
      <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
        New Project
      </h3>

      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : null}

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
