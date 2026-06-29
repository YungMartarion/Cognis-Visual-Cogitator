"use client";

import { useCallback, useEffect, useState } from "react";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { ProjectTaskDetailResponse } from "@/lib/api/types";

export function useProjectTaskDetail(projectId: string, taskId: string | null) {
  const [task, setTask] = useState<ProjectTaskDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!taskId) {
      setTask(null);
      setError(null);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const data = await fetchJson<{ task: ProjectTaskDetailResponse }>(
        `/api/projects/${projectId}/tasks/${taskId}`,
      );
      setTask(data.task);
    } catch (err) {
      setTask(null);
      setError(err instanceof Error ? err.message : "Failed to load task");
    } finally {
      setLoading(false);
    }
  }, [projectId, taskId]);

  useRealtimeRefresh(() => {
    if (taskId) void load();
  }, taskId ? `project:${projectId}` : undefined);

  useEffect(() => {
    void load();
  }, [load]);

  return { task, loading, error, reload: load };
}
