"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fetchJson } from "@/lib/fetch-json";
import type {
  DiscoveryApproveResponse,
  DiscoveryGateId,
  ProjectDiscoveryStatus,
} from "@/lib/api/types";

interface DiscoveryGateActionsProps {
  projectId: string;
  canApproveG1: boolean;
  canApproveG2: boolean;
  compact?: boolean;
  onSuccess?: (discovery: ProjectDiscoveryStatus) => void;
}

export function DiscoveryGateActions({
  projectId,
  canApproveG1,
  canApproveG2,
  compact = false,
  onSuccess,
}: DiscoveryGateActionsProps) {
  const router = useRouter();
  const [loading, setLoading] = useState<DiscoveryGateId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waveQueued, setWaveQueued] = useState<number | null>(null);

  async function approve(gate: DiscoveryGateId) {
    setLoading(gate);
    setError(null);
    setWaveQueued(null);

    try {
      const data = await fetchJson<DiscoveryApproveResponse>(
        `/api/projects/${projectId}/discovery`,
        {
        method: "POST",
        headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gate, queueWave: gate === "g2" }),
        },
      );
      if (data.wave?.queuedCount != null) {
        setWaveQueued(data.wave.queuedCount);
      }
      onSuccess?.(data.discovery);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed");
    } finally {
      setLoading(null);
    }
  }

  if (!canApproveG1 && !canApproveG2) return null;

  return (
    <div className={`discovery-gate-actions ${compact ? "discovery-gate-actions-compact" : ""}`}>
      {error ? (
        <p className="font-mono text-[10px] text-danger">{error}</p>
      ) : null}
      {waveQueued != null ? (
        <p className="font-mono text-[10px] text-matrix">
          Wave queued — {waveQueued} task(s)
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {canApproveG1 ? (
          <button
            type="button"
            disabled={!!loading}
            onClick={() => void approve("g1")}
            className="discovery-approve-btn discovery-approve-g1"
          >
            {loading === "g1"
              ? "…"
              : compact
                ? "Approve G1"
                : "Approve requirements · Одобрить G1"}
          </button>
        ) : null}
        {canApproveG2 ? (
          <button
            type="button"
            disabled={!!loading}
            onClick={() => void approve("g2")}
            className="discovery-approve-btn discovery-approve-g2"
          >
            {loading === "g2"
              ? "…"
              : compact
                ? "Approve G2"
                : "Approve architecture · Одобрить G2"}
          </button>
        ) : null}
      </div>
      {!compact ? (
        <p className="font-mono text-[9px] text-muted">
          Mirrors Telegram:{" "}
          <code className="text-matrix-dim">approve requirements</code> /{" "}
          <code className="text-matrix-dim">approve architecture</code>
        </p>
      ) : null}
    </div>
  );
}
