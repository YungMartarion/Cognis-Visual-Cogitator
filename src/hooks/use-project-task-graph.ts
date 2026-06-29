"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type {
  ProjectDetailResponse,
  ProjectTaskGraphSnapshot,
} from "@/lib/api/types";

export type {
  TaskGraphEdge,
  TaskGraphNode,
  ProjectTaskGraphSnapshot,
} from "@/lib/api/types";

const POLL_MS = 2000;

const ACTIVE_STATUSES = new Set(["ACTIVE", "PAUSED", "AWAITING_APPROVAL", "PLANNING"]);

export function useProjectTaskGraph(
  projectId: string,
  initial?: Partial<ProjectTaskGraphSnapshot>,
) {
  const [snapshot, setSnapshot] = useState<ProjectTaskGraphSnapshot>(() => ({
    projectStatus: initial?.projectStatus ?? "DRAFT",
    lifecycleCounts: initial?.lifecycleCounts ?? {},
    nodes: initial?.nodes ?? [],
    edges: initial?.edges ?? [],
    totalTasks: initial?.totalTasks ?? 0,
  }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchJson<ProjectDetailResponse>(`/api/projects/${projectId}`);
      setSnapshot({
        projectStatus: data.project.status,
        lifecycleCounts: data.taskGraph.lifecycleCounts,
        nodes: data.taskGraph.nodes,
        edges: data.taskGraph.edges,
        totalTasks: data.project._count?.tasks ?? data.taskGraph.nodes.length,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load task graph");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useRealtimeRefresh(() => {
    void load();
  }, `project:${projectId}`);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }

    if (!ACTIVE_STATUSES.has(snapshot.projectStatus)) return;

    pollRef.current = setInterval(() => {
      void load();
    }, POLL_MS);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [snapshot.projectStatus, load]);

  return { ...snapshot, loading, error, reload: load };
}
