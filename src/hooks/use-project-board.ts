"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { fetchJson } from "@/lib/fetch-json";
import type { ProjectBoardResponse } from "@/lib/api/types";
import type { BoardColumnView } from "@/lib/projects/board-queries";

const POLL_MS = 2000;
const ACTIVE_STATUSES = new Set(["ACTIVE", "PAUSED", "AWAITING_APPROVAL", "PLANNING"]);

export function useProjectBoard(
  projectId: string,
  initialColumns: BoardColumnView[],
  projectStatus?: string,
) {
  const [columns, setColumns] = useState(initialColumns);
  const [taskCount, setTaskCount] = useState(() =>
    initialColumns.reduce((sum, col) => sum + col.tasks.length, 0),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const statusRef = useRef(projectStatus ?? "DRAFT");

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchJson<ProjectBoardResponse>(
        `/api/projects/${projectId}/board`,
      );
      setColumns(data.columns);
      setTaskCount(data.taskCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Board sync failed");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useRealtimeRefresh(() => {
    void reload();
  }, `project:${projectId}`);

  useEffect(() => {
    setColumns(initialColumns);
    setTaskCount(initialColumns.reduce((sum, col) => sum + col.tasks.length, 0));
  }, [initialColumns]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    statusRef.current = projectStatus ?? statusRef.current;
  }, [projectStatus]);

  useEffect(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }

    if (!projectStatus || !ACTIVE_STATUSES.has(projectStatus)) return;

    pollRef.current = setInterval(() => {
      void reload();
    }, POLL_MS);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [projectStatus, reload]);

  return { columns, taskCount, loading, error, reload };
}
