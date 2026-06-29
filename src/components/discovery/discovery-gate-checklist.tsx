"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { ProjectDiscoveryStatus } from "@/lib/projects/discovery";
import { DiscoveryGateBadge, gateStateHint } from "@/components/discovery/discovery-gate-badge";
import { DiscoveryGateActions } from "@/components/discovery/discovery-gate-actions";
import {
  canShowQueueWave,
  DiscoveryQueueWave,
} from "@/components/discovery/discovery-queue-wave";

interface DiscoveryGateChecklistProps {
  projectId: string;
  agentRole: "PM" | "ARCHITECT";
  compact?: boolean;
}

export function DiscoveryGateChecklist({
  projectId,
  agentRole,
  compact = false,
}: DiscoveryGateChecklistProps) {
  const router = useRouter();
  const [status, setStatus] = useState<ProjectDiscoveryStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await fetchJson<{ discovery: ProjectDiscoveryStatus }>(
        `/api/projects/${projectId}/discovery`,
      );
      setStatus(data.discovery);
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useRealtimeRefresh(() => {
    router.refresh();
    void load();
  }, `project:${projectId}`);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="discovery-checklist discovery-checklist-compact">
        <p className="font-mono text-[9px] text-muted">Discovery gates… / Ворота…</p>
      </div>
    );
  }

  if (!status) return null;

  const focusGate = agentRole === "PM" ? status.gates.g1 : status.gates.g2;
  const otherGate = agentRole === "PM" ? status.gates.g2 : status.gates.g1;

  return (
    <div className={`discovery-checklist ${compact ? "discovery-checklist-compact" : ""}`}>
      <p className="discovery-checklist-title font-mono text-[10px] uppercase tracking-wider text-muted">
        Discovery gates · Ворота discovery
      </p>

      <div className="discovery-checklist-gates">
        <DiscoveryGateBadge
          gateId={focusGate.id}
          labelEn={focusGate.labelEn}
          labelRu={focusGate.labelRu}
          state={focusGate.state}
          compact={compact}
        />
        {!compact ? (
          <DiscoveryGateBadge
            gateId={otherGate.id}
            labelEn={otherGate.labelEn}
            labelRu={otherGate.labelRu}
            state={otherGate.state}
          />
        ) : null}
      </div>

      <p className="discovery-checklist-hint font-mono text-[9px] text-muted">
        {gateStateHint(focusGate.state, focusGate.id)}
      </p>

      {agentRole === "PM" && focusGate.state === "ready" ? (
        <ul className="discovery-checklist-items font-mono text-[9px] text-muted">
          <li>☐ Confirm §8 open questions or defer explicitly</li>
          <li>☐ Review requirements-brief.md checklist (§9)</li>
          <li>☐ Reply <code className="text-matrix-dim">approve requirements</code> or use button below</li>
        </ul>
      ) : null}

      {agentRole === "ARCHITECT" && focusGate.state === "ready" ? (
        <ul className="discovery-checklist-items font-mono text-[9px] text-muted">
          <li>☐ Review architecture.md + task-breakdown.md</li>
          <li>☐ Confirm ADRs in docs/projects/…/adrs/</li>
          <li>☐ Reply <code className="text-matrix-dim">approve architecture</code> or use button below</li>
        </ul>
      ) : null}

      <DiscoveryGateActions
        projectId={projectId}
        canApproveG1={status.canApproveG1}
        canApproveG2={status.canApproveG2}
        compact={compact}
        onSuccess={setStatus}
      />

      {canShowQueueWave(status.gates) &&
      !status.canApproveG1 &&
      !status.canApproveG2 ? (
        <DiscoveryQueueWave projectId={projectId} compact={compact} />
      ) : null}

      {!compact && status.docsRoot ? (
        <Link
          href={`/projects/${projectId}`}
          className="discovery-checklist-link font-mono text-[9px] text-matrix-dim hover:text-matrix"
        >
          Project docs · {status.docsRoot} →
        </Link>
      ) : null}
    </div>
  );
}
