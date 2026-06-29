"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { MissionControlStats } from "@/lib/api/types";
import { MetricSparkline } from "@/components/metrics/metric-sparkline";

export function MissionControlLive() {
  const router = useRouter();
  const [stats, setStats] = useState<MissionControlStats | null>(null);

  useRealtimeRefresh(() => {
    router.refresh();
    void fetchJson<MissionControlStats>("/api/mission-control/stats")
      .then(setStats)
      .catch(() => {});
  });

  useEffect(() => {
    void fetchJson<MissionControlStats>("/api/mission-control/stats")
      .then(setStats)
      .catch(() => {});
  }, []);

  if (!stats) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase">
      <span
        className={`rounded border px-2 py-1 ${
          stats.queue.healthy
            ? "border-matrix/40 text-matrix"
            : "border-amber/40 text-amber"
        }`}
      >
        Queue: {stats.queue.orchestrationActive} active · {stats.queue.orchestrationWait}{" "}
        waiting
      </span>
      <span className="rounded border border-border px-2 py-1 text-muted">
        In progress: {stats.inProgressTasks}
      </span>
      {stats.approvalLatencyMs != null ? (
        <span className="rounded border border-border px-2 py-1 text-muted">
          Approval latency: {Math.round(stats.approvalLatencyMs / 1000)}s avg
        </span>
      ) : null}
      {stats.bottleneck ? (
        <span className="rounded border border-amber/30 px-2 py-1 text-amber">
          Bottleneck: {stats.bottleneck.displayName} ({stats.bottleneck.count})
        </span>
      ) : null}
      {stats.throughputTrend.length > 1 ? (
        <MetricSparkline values={stats.throughputTrend} label="Done trend" />
      ) : null}
      {stats.executor ? (
        <span
          className={`rounded border px-2 py-1 ${
            stats.executor.configured
              ? "border-matrix/40 text-matrix"
              : "border-border text-muted"
          }`}
          title={
            stats.executor.lastRun
              ? `Last run: ${stats.executor.lastRun.agentName} via ${stats.executor.lastRun.source}`
              : "No completed agent runs yet"
          }
        >
          Cursor: {stats.executor.configured ? "SDK" : "stub"}
          {stats.executor.lastRun
            ? ` · last ${stats.executor.lastRun.source === "cursor-sdk" ? "SDK" : "local"}`
            : ""}
        </span>
      ) : null}
      <span className="status-pulse rounded border border-matrix/30 px-2 py-1 text-matrix">
        Live
      </span>
    </div>
  );
}
