"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { ProjectDiscoveryStatus } from "@/lib/projects/discovery";
import { DiscoveryGateActions } from "@/components/discovery/discovery-gate-actions";
import { DiscoveryGateBadge } from "@/components/discovery/discovery-gate-badge";

export function DiscoveryApprovalsPanel() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectDiscoveryStatus[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await fetchJson<{ projects: ProjectDiscoveryStatus[] }>(
        "/api/mission-control/discovery",
      );
      setProjects(data.projects.filter((p) => p.canApproveG1 || p.canApproveG2));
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
    <div className="pixel-border rounded bg-panel/70 p-5">
      <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
        Discovery Gates · Ворота discovery ({projects.length})
      </h3>
      <p className="mt-1 text-xs text-muted">
        In-app approval for requirements (G1) and architecture (G2). Mirrors Telegram keywords.
      </p>
      <ul className="mt-4 space-y-3">
        {projects.map((p) => (
          <li
            key={p.projectId}
            className="rounded border border-amber/30 bg-surface/60 px-4 py-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link
                  href={`/projects/${p.projectId}`}
                  className="font-medium hover:text-matrix"
                >
                  {p.projectName}
                </Link>
                <div className="mt-2 flex flex-wrap gap-2">
                  <DiscoveryGateBadge
                    gateId="g1"
                    labelEn={p.gates.g1.labelEn}
                    labelRu={p.gates.g1.labelRu}
                    state={p.gates.g1.state}
                    compact
                  />
                  <DiscoveryGateBadge
                    gateId="g2"
                    labelEn={p.gates.g2.labelEn}
                    labelRu={p.gates.g2.labelRu}
                    state={p.gates.g2.state}
                    compact
                  />
                </div>
              </div>
              <DiscoveryGateActions
                projectId={p.projectId}
                canApproveG1={p.canApproveG1}
                canApproveG2={p.canApproveG2}
                compact
                onSuccess={(updated) =>
                  setProjects((prev) => {
                    const next = prev.map((row) =>
                      row.projectId === updated.projectId ? updated : row,
                    );
                    return next.filter((row) => row.canApproveG1 || row.canApproveG2);
                  })
                }
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
