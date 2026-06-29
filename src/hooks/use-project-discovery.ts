"use client";

import { useCallback, useEffect, useState } from "react";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { DiscoveryResponse, GateState, ProjectDiscoveryStatus } from "@/lib/api/types";

export function useProjectDiscovery(projectId?: string) {
  const [status, setStatus] = useState<ProjectDiscoveryStatus | null>(null);

  const load = useCallback(async () => {
    if (!projectId) {
      setStatus(null);
      return;
    }
    try {
      const data = await fetchJson<DiscoveryResponse>(
        `/api/projects/${projectId}/discovery`,
      );
      setStatus(data.discovery);
    } catch {
      setStatus(null);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtimeRefresh(() => {
    void load();
  }, projectId ? `project:${projectId}` : undefined);

  return { status, reload: load };
}

export function discoveryRackHint(
  role: "PM" | "ARCHITECT",
  status: ProjectDiscoveryStatus | null,
): { label: string; className: string } | null {
  if (!status) return null;

  const gate = role === "PM" ? status.gates.g1 : status.gates.g2;
  const className = gateClass(gate.state);

  if (gate.state === "approved") {
    return { label: role === "PM" ? "G1 ✓" : "G2 ✓", className };
  }
  if (gate.state === "ready") {
    return { label: role === "PM" ? "G1 ready" : "G2 ready", className };
  }
  if (role === "ARCHITECT" && status.gates.g1.state !== "approved") {
    return { label: "await G1", className: "discovery-rack-wait" };
  }
  return null;
}

function gateClass(state: GateState): string {
  switch (state) {
    case "approved":
      return "discovery-rack-approved";
    case "ready":
      return "discovery-rack-ready";
    default:
      return "discovery-rack-pending";
  }
}
