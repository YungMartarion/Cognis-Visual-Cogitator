"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fetchJson } from "@/lib/fetch-json";

interface DiscoveryQueueWaveProps {
  projectId: string;
  compact?: boolean;
  className?: string;
}

export function DiscoveryQueueWave({
  projectId,
  compact = false,
  className = "",
}: DiscoveryQueueWaveProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function queueWave() {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const result = await fetchJson<{ queuedCount: number; waveId: string }>(
        `/api/projects/${projectId}/launch-wave`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ executionMode: "DAG" }),
        },
      );
      setMessage(
        compact
          ? `${result.queuedCount} queued`
          : `Wave queued — ${result.queuedCount} task(s) · ${result.waveId.slice(0, 8)}`,
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Queue wave failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`discovery-queue-wave ${className}`}>
      <button
        type="button"
        disabled={loading}
        onClick={() => void queueWave()}
        className="discovery-queue-wave-btn"
      >
        {loading
          ? "…"
          : compact
            ? "Queue wave"
            : "Queue wave · Запустить волну"}
      </button>
      {message ? (
        <p className="font-mono text-[9px] text-matrix">{message}</p>
      ) : null}
      {error ? (
        <p className="font-mono text-[9px] text-danger">{error}</p>
      ) : null}
      {!compact ? (
        <p className="font-mono text-[9px] text-muted">
          Mirrors Telegram:{" "}
          <code className="text-matrix-dim">queue wave</code> /{" "}
          <code className="text-matrix-dim">/run</code>
        </p>
      ) : null}
    </div>
  );
}

export function canShowQueueWave(
  gates: { g1: { state: string }; g2: { state: string } },
): boolean {
  return gates.g2.state === "approved";
}
