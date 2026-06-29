"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface ProjectActionsProps {
  projectId: string;
  status: string;
  hasPendingApproval: boolean;
}

export function ProjectActions({
  projectId,
  status,
  hasPendingApproval,
}: ProjectActionsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runAction(
    key: string,
    url: string,
    method = "POST",
    body?: object,
  ) {
    setLoading(key);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action failed");
      setMessage(`${key} succeeded`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setLoading(null);
    }
  }

  const canPlan = status === "DRAFT" || status === "PLANNING";
  const canRequestApproval = status === "AWAITING_APPROVAL" && !hasPendingApproval;
  const canLaunchWave = status === "ACTIVE";
  const canPause = status === "ACTIVE";
  const canResume = status === "PAUSED";

  return (
    <div className="pixel-border rounded bg-panel/70 p-4 space-y-3">
      <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
        Orchestration Actions
      </h3>

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {message ? <p className="text-sm text-matrix">{message}</p> : null}

      <div className="flex flex-wrap gap-2">
        {canPlan ? (
          <button
            type="button"
            disabled={!!loading}
            onClick={() => runAction("plan", `/api/projects/${projectId}/plan`)}
            className="rounded border border-border px-3 py-1.5 font-mono text-xs hover:border-matrix disabled:opacity-50"
          >
            {loading === "plan" ? "Planning…" : "Plan Project"}
          </button>
        ) : null}

        {canRequestApproval ? (
          <button
            type="button"
            disabled={!!loading}
            onClick={() =>
              runAction(
                "approval",
                `/api/projects/${projectId}/request-approval`,
                "POST",
                { executionMode: "DAG" },
              )
            }
            className="rounded border border-amber/50 px-3 py-1.5 font-mono text-xs text-amber hover:border-amber disabled:opacity-50"
          >
            {loading === "approval" ? "Requesting…" : "Request Approval"}
          </button>
        ) : null}

        {canLaunchWave ? (
          <button
            type="button"
            disabled={!!loading}
            onClick={() =>
              runAction(
                "wave",
                `/api/projects/${projectId}/launch-wave`,
                "POST",
                { executionMode: "DAG" },
              )
            }
            className="rounded border border-matrix px-3 py-1.5 font-mono text-xs text-matrix hover:bg-panel disabled:opacity-50"
          >
            {loading === "wave" ? "Launching…" : "Launch Wave"}
          </button>
        ) : null}

        {canPause ? (
          <button
            type="button"
            disabled={!!loading}
            onClick={() =>
              runAction("pause", `/api/projects/${projectId}/pause`)
            }
            className="rounded border border-amber/50 px-3 py-1.5 font-mono text-xs text-amber hover:border-amber disabled:opacity-50"
          >
            {loading === "pause" ? "Pausing…" : "Pause Project"}
          </button>
        ) : null}

        {canResume ? (
          <button
            type="button"
            disabled={!!loading}
            onClick={() =>
              runAction("resume", `/api/projects/${projectId}/resume`)
            }
            className="rounded border border-matrix px-3 py-1.5 font-mono text-xs text-matrix hover:bg-panel disabled:opacity-50"
          >
            {loading === "resume" ? "Resuming…" : "Resume Project"}
          </button>
        ) : null}
      </div>

      <p className="text-xs text-muted">
        Run <code className="font-mono text-matrix-dim">npm run worker</code> for
        queue-driven execution. Plan → Request Approval → Approve on /approvals →
        agents execute via DAG.
      </p>
    </div>
  );
}
