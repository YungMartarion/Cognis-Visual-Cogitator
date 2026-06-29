import type { GateState } from "@/lib/projects/discovery";

const GATE_TONE: Record<
  GateState,
  { className: string; labelEn: string; labelRu: string }
> = {
  pending: {
    className: "discovery-gate-pending",
    labelEn: "Pending",
    labelRu: "Ожидание",
  },
  ready: {
    className: "discovery-gate-ready",
    labelEn: "Ready",
    labelRu: "Готово",
  },
  approved: {
    className: "discovery-gate-approved",
    labelEn: "Approved",
    labelRu: "Одобрено",
  },
};

interface DiscoveryGateBadgeProps {
  gateId: "g1" | "g2";
  labelEn: string;
  labelRu: string;
  state: GateState;
  compact?: boolean;
}

export function DiscoveryGateBadge({
  gateId,
  labelEn,
  labelRu,
  state,
  compact = false,
}: DiscoveryGateBadgeProps) {
  const tone = GATE_TONE[state];

  return (
    <span
      className={`discovery-gate-badge ${tone.className}`}
      title={`${labelEn} · ${labelRu}`}
    >
      <span className="discovery-gate-id">{gateId.toUpperCase()}</span>
      {!compact ? (
        <span className="discovery-gate-label">
          {labelEn} · {labelRu}
        </span>
      ) : null}
      <span className="discovery-gate-state">{tone.labelEn}</span>
    </span>
  );
}

export function gateStateHint(state: GateState, gateId: "g1" | "g2"): string {
  if (gateId === "g1") {
    if (state === "pending") {
      return "PM is drafting the requirements brief. / PM готовит brief.";
    }
    if (state === "ready") {
      return "Review requirements-brief.md then approve G1. / Проверьте brief и одобрите G1.";
    }
    return "Requirements approved — Architect can proceed. / Требования одобрены.";
  }

  if (state === "pending") {
    return "Waiting for G1 approval before architecture review. / Ждём одобрения G1.";
  }
  if (state === "ready") {
    return "Review architecture.md + ADRs then approve G2. / Проверьте архитектуру и одобрите G2.";
  }
  return "Architecture approved — implementation wave can run. / Архитектура одобрена.";
}
