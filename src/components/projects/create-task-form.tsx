"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AGENT_ROLE_LABELS } from "@/lib/agent-labels";
import type { AgentRole } from "@/generated/prisma/client";

interface CreateTaskFormProps {
  projectId: string;
}

export function CreateTaskForm({ projectId }: CreateTaskFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [ownerRole, setOwnerRole] = useState<AgentRole | "">("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch(`/api/projects/${projectId}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          ownerRole: ownerRole || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create task");

      setTitle("");
      setDescription("");
      setOwnerRole("");
      setMessage("Task created");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create task");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="pixel-border rounded bg-panel/70 p-4 space-y-3"
    >
      <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
        Add Task
      </h3>
      <p className="text-xs text-muted">
        Create a draft task on the project board. Assign an owner role to route
        work to the matching agent.
      </p>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-matrix">{message}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="font-mono text-[10px] uppercase text-muted">Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            required
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-1.5 text-sm"
            placeholder="Implement operator board view"
          />
        </label>

        <label className="block sm:col-span-2">
          <span className="font-mono text-[10px] uppercase text-muted">
            Description
          </span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={2}
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-1.5 text-sm"
            placeholder="Optional details or acceptance notes"
          />
        </label>

        <label className="block">
          <span className="font-mono text-[10px] uppercase text-muted">
            Owner role
          </span>
          <select
            value={ownerRole}
            onChange={(e) => setOwnerRole(e.target.value as AgentRole | "")}
            className="mt-1 w-full rounded border border-border bg-surface px-3 py-1.5 font-mono text-xs"
          >
            <option value="">Unassigned</option>
            {Object.entries(AGENT_ROLE_LABELS).map(([role, label]) => (
              <option key={role} value={role}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <button
        type="submit"
        disabled={loading || !title.trim()}
        className="rounded border border-matrix px-3 py-1.5 font-mono text-xs text-matrix hover:bg-panel disabled:opacity-50"
      >
        {loading ? "Creating…" : "Create Task"}
      </button>
    </form>
  );
}
