"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface ApprovalRowProps {
  id: string;
  title: string;
  projectName: string;
  description: string | null;
  status: string;
}

export function ApprovalActions({
  id,
  status,
}: Pick<ApprovalRowProps, "id" | "status">) {
  const router = useRouter();
  const [loading, setLoading] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (status !== "PENDING") {
    return (
      <span className="font-mono text-[10px] uppercase text-muted">{status}</span>
    );
  }

  async function handle(action: "approve" | "reject") {
    setLoading(action);
    setError(null);

    try {
      const res = await fetch(`/api/approvals/${id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "reject" ? { reason: "Operator rejected" } : { executionMode: "DAG" },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {error ? <span className="text-xs text-danger">{error}</span> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!!loading}
          onClick={() => handle("approve")}
          className="rounded border border-matrix px-2 py-1 font-mono text-[10px] text-matrix hover:bg-panel disabled:opacity-50"
        >
          {loading === "approve" ? "…" : "Approve"}
        </button>
        <button
          type="button"
          disabled={!!loading}
          onClick={() => handle("reject")}
          className="rounded border border-danger/50 px-2 py-1 font-mono text-[10px] text-danger hover:bg-panel disabled:opacity-50"
        >
          {loading === "reject" ? "…" : "Reject"}
        </button>
      </div>
    </div>
  );
}
