"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { DiscoveryListResponse, GateState } from "@/lib/api/types";
import type { ProjectDiscoveryStatus } from "@/lib/projects/discovery";
import { DiscoveryGateActions } from "@/components/discovery/discovery-gate-actions";
import {
  canShowQueueWave,
  DiscoveryQueueWave,
} from "@/components/discovery/discovery-queue-wave";

function phaseLabel(phase: ProjectDiscoveryStatus["phase"]): string {
  switch (phase) {
    case "discovery":
      return "Discovery";
    case "implementation":
      return "Implementation";
    case "complete":
      return "Complete";
  }
}

function gateDot(state: GateState): string {
  switch (state) {
    case "approved":
      return "discovery-dot-approved";
    case "ready":
      return "discovery-dot-ready";
    default:
      return "discovery-dot-pending";
  }
}

export function DiscoveryStrip() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectDiscoveryStatus[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await fetchJson<DiscoveryListResponse>(
        "/api/mission-control/discovery",
      );
      setProjects(data.projects);
    } catch {
      setProjects([]);
    }
  }, []);

  useRealtimeRefresh(() => {
    router.refresh();
    void load();
  });

  useEffect(() => {
    void load();
  }, [load]);

  if (projects.length === 0) return null;

  return (
    <section className="discovery-strip pixel-border rounded bg-panel/80 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-matrix">
          Discovery · Discovery gates
        </span>
        <span className="status-pulse font-mono text-[9px] uppercase text-matrix-dim">
          Live
        </span>
      </div>

      <ul className="mt-3 space-y-2">
        {projects.map((p) => (
          <li key={p.projectId} className="discovery-strip-row">
            <Link
              href={`/projects/${p.projectId}`}
              className="discovery-strip-project hover:text-matrix"
            >
              {p.projectName}
            </Link>
            <span className="font-mono text-[9px] uppercase text-muted">
              {phaseLabel(p.phase)}
            </span>
            <div className="discovery-strip-gates">
              <span className="discovery-strip-gate" title={p.gates.g1.labelEn}>
                <span className={`discovery-dot ${gateDot(p.gates.g1.state)}`} />
                G1
              </span>
              <span className="discovery-strip-gate" title={p.gates.g2.labelEn}>
                <span className={`discovery-dot ${gateDot(p.gates.g2.state)}`} />
                G2
              </span>
            </div>
            {(p.canApproveG1 || p.canApproveG2) && (
              <DiscoveryGateActions
                projectId={p.projectId}
                canApproveG1={p.canApproveG1}
                canApproveG2={p.canApproveG2}
                compact
                onSuccess={(updated) =>
                  setProjects((prev) =>
                    prev.map((row) =>
                      row.projectId === updated.projectId ? updated : row,
                    ),
                  )
                }
              />
            )}
            {canShowQueueWave(p.gates) && !p.canApproveG1 && !p.canApproveG2 ? (
              <DiscoveryQueueWave projectId={p.projectId} compact />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
