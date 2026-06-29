"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useProjectTaskGraph } from "@/hooks/use-project-task-graph";
import { ProjectLifecycleCounts } from "@/components/projects/project-lifecycle-counts";
import { ProjectEpicsList } from "@/components/projects/project-epics-list";
import { ProjectFloorCommsPanel } from "@/components/projects/project-floor-comms-panel";

interface ProjectObservabilitySectionProps {
  projectId: string;
  projectStatus: string;
  initialCounts: Record<string, number>;
  initialEdges: { from: string; to: string }[];
  epics: {
    id: string;
    title: string;
    tasks: {
      id: string;
      title: string;
      lifecycle: string;
      ownerAgent: { displayName: string } | null;
    }[];
  }[];
}

export function ProjectObservabilitySection({
  projectId,
  projectStatus,
  initialCounts,
  initialEdges,
  epics,
}: ProjectObservabilitySectionProps) {
  const router = useRouter();
  const prevCountsKey = useRef("");

  const graph = useProjectTaskGraph(projectId, {
    lifecycleCounts: initialCounts,
    projectStatus,
    totalTasks: Object.values(initialCounts).reduce((a, b) => a + b, 0),
    edges: initialEdges.map((e) => ({ ...e, blockingTitle: e.from })),
  });

  const refreshKey = JSON.stringify(graph.lifecycleCounts);

  const liveEpics = epics.map((epic) => ({
    ...epic,
    tasks: epic.tasks.map((task) => {
      const node = graph.nodes.find((n) => n.id === task.id);
      if (!node) return task;
      return {
        ...task,
        lifecycle: node.lifecycle,
        ownerAgent: node.owner
          ? { displayName: node.owner }
          : task.ownerAgent,
      };
    }),
  }));

  useEffect(() => {
    const key = JSON.stringify(graph.lifecycleCounts);
    if (prevCountsKey.current && key !== prevCountsKey.current) {
      router.refresh();
    }
    prevCountsKey.current = key;
  }, [graph.lifecycleCounts, router]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <ProjectLifecycleCounts
            lifecycleCounts={graph.lifecycleCounts}
            totalTasks={graph.totalTasks}
            projectStatus={graph.projectStatus}
            loading={graph.loading}
            error={graph.error}
          />
          {graph.edges.length > 0 ? (
            <div className="pixel-border rounded bg-panel/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
                  Dependency Graph
                </h3>
                <span className="font-mono text-[10px] text-muted">
                  {graph.loading ? "syncing…" : `${graph.edges.length} edges`}
                </span>
              </div>
              <ul className="mt-4 max-h-48 space-y-1 overflow-y-auto font-mono text-xs text-muted">
                {graph.edges.map((edge, i) => (
                  <li key={`${edge.from}-${edge.to}-${i}`}>
                    <span className="text-matrix-dim">{edge.blockingTitle}</span>
                    {" → "}
                    <span className="text-foreground">
                      {graph.nodes.find((n) => n.id === edge.to)?.title ?? edge.to}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <ProjectEpicsList epics={liveEpics} loading={graph.loading} />
      </div>

      <ProjectFloorCommsPanel projectId={projectId} refreshKey={refreshKey} />
    </div>
  );
}
