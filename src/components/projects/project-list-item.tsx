"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRealtimeRefresh } from "@/hooks/use-realtime";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { fetchJson } from "@/lib/fetch-json";
import type { ProjectDetailResponse } from "@/lib/api/types";

interface ProjectListItemProps {
  project: {
    id: string;
    name: string;
    status: string;
    _count: {
      epics: number;
      tasks: number;
      agents: number;
    };
  };
  cursorConfigured: boolean;
}

const POLL_STATUSES = new Set(["ACTIVE", "PAUSED", "AWAITING_APPROVAL", "PLANNING"]);
const POLL_MS = 4000;

export function ProjectListItem({
  project,
  cursorConfigured,
}: ProjectListItemProps) {
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const [inFlight, setInFlight] = useState<number | null>(null);

  const syncCounts = async () => {
    if (!POLL_STATUSES.has(project.status)) {
      setDoneCount(null);
      setInFlight(null);
      return;
    }

    try {
      const data = await fetchJson<ProjectDetailResponse>(
        `/api/projects/${project.id}`,
      );
      const counts = data.taskGraph.lifecycleCounts;
      setDoneCount(counts.DONE ?? 0);
      setInFlight(
        (counts.IN_PROGRESS ?? 0) +
          (counts.IN_REVIEW ?? 0) +
          (counts.ASSIGNED ?? 0),
      );
    } catch {
      // keep prior values on transient errors
    }
  };

  useRealtimeRefresh(() => {
    void syncCounts();
  }, `project:${project.id}`);

  useEffect(() => {
    if (!POLL_STATUSES.has(project.status)) {
      setDoneCount(null);
      setInFlight(null);
      return;
    }

    let cancelled = false;

    async function poll() {
      if (cancelled) return;
      await syncCounts();
    }

    void poll();
    const id = setInterval(() => void poll(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [project.id, project.status]);

  return (
    <li className="rounded border border-border bg-surface/60 transition hover:border-matrix">
      <div className="flex items-start justify-between gap-2 px-3 py-3">
        <Link href={`/projects/${project.id}#board`} className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">{project.name}</span>
            <div className="flex items-center gap-2">
              {cursorConfigured ? (
                <span className="rounded border border-matrix/30 px-1.5 py-0.5 font-mono text-[9px] uppercase text-matrix">
                  Cursor
                </span>
              ) : null}
              {doneCount != null ? (
                <span className="rounded border border-matrix/30 px-1.5 py-0.5 font-mono text-[9px] text-matrix">
                  {doneCount}/{project._count.tasks} done
                </span>
              ) : null}
              {inFlight != null && inFlight > 0 ? (
                <span className="status-pulse rounded border border-matrix/20 px-1.5 py-0.5 font-mono text-[9px] text-matrix-dim">
                  {inFlight} active
                </span>
              ) : null}
              <span className="font-mono text-[10px] uppercase text-muted">
                {project.status}
              </span>
            </div>
          </div>
          <p className="mt-1 text-xs text-muted">
            {project._count.epics} epics · {project._count.tasks} tasks ·{" "}
            {project._count.agents} agents
          </p>
        </Link>
        <DeleteProjectButton
          projectId={project.id}
          projectName={project.name}
          compact
        />
      </div>
    </li>
  );
}
