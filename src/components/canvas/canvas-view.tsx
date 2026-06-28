"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";

interface ProjectOption {
  id: string;
  name: string;
}

interface CanvasTask {
  id: string;
  title: string;
  lifecycle: string;
  ownerAgent: { displayName: string; role: string } | null;
}

interface CanvasDep {
  id: string;
  dependentTaskId: string;
  blockingTaskId: string;
}

interface CanvasNote {
  id: string;
  content: string;
  updatedAt: string;
}

interface CanvasData {
  projectId: string;
  tasks: CanvasTask[];
  dependencies: CanvasDep[];
  whiteboardNotes: CanvasNote[];
}

interface CanvasViewProps {
  projects: ProjectOption[];
  initialData: CanvasData | null;
}

export function CanvasView({ projects, initialData }: CanvasViewProps) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(initialData?.projectId ?? "");
  const [tasks, setTasks] = useState<CanvasTask[]>(initialData?.tasks ?? []);
  const [deps, setDeps] = useState<CanvasDep[]>(initialData?.dependencies ?? []);
  const [notes, setNotes] = useState<CanvasNote[]>(initialData?.whiteboardNotes ?? []);
  const [noteText, setNoteText] = useState("");
  const [mode, setMode] = useState<"graph" | "arch" | "notes">("graph");

  const loadCanvas = async (pid: string) => {
    const res = await fetch(`/api/projects/${pid}/canvas`);
    const data = await res.json();
    setTasks(data.tasks ?? []);
    setDeps(data.dependencies ?? []);
    setNotes(data.whiteboardNotes ?? []);
  };

  const addNote = async () => {
    if (!projectId || !noteText.trim()) return;
    await fetch(`/api/projects/${projectId}/canvas`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: noteText }),
    });
    setNoteText("");
    await loadCanvas(projectId);
    router.refresh();
  };

  const taskMap = Object.fromEntries(tasks.map((t) => [t.id, t]));

  return (
    <div className="space-y-6">
      <RealtimeRefresh room={projectId ? `project:${projectId}` : undefined} />
      <section>
        <h2 className="text-2xl font-semibold text-matrix">Canvas</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Dependency graph, architecture map stub, and whiteboard notes per project.
        </p>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={projectId}
          onChange={(e) => {
            const pid = e.target.value;
            setProjectId(pid);
            void loadCanvas(pid);
          }}
          className="rounded border border-border bg-surface px-3 py-2 text-sm"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="flex gap-1">
          {(["graph", "arch", "notes"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded border px-3 py-1.5 font-mono text-xs uppercase ${
                mode === m
                  ? "border-matrix text-matrix"
                  : "border-border text-muted hover:text-matrix"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        {projectId ? (
          <Link
            href={`/projects/${projectId}`}
            className="text-xs text-matrix-dim hover:text-matrix"
          >
            Project detail →
          </Link>
        ) : null}
      </div>

      {mode === "graph" ? (
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Dependency Graph
          </h3>
          {tasks.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Plan a project to see the task graph.</p>
          ) : (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <ul className="space-y-2">
                {tasks.map((t) => (
                  <li
                    key={t.id}
                    className="rounded border border-border bg-surface/50 px-3 py-2 text-sm"
                  >
                    <span className="text-matrix">{t.title}</span>
                    <span className="ml-2 font-mono text-[10px] uppercase text-muted">
                      {t.lifecycle}
                    </span>
                    {t.ownerAgent ? (
                      <p className="text-xs text-muted">{t.ownerAgent.displayName}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div>
                <p className="font-mono text-[10px] uppercase text-muted">Edges</p>
                <ul className="mt-2 space-y-1 font-mono text-xs">
                  {deps.map((d) => (
                    <li key={d.id} className="text-muted">
                      <span className="text-matrix-dim">
                        {taskMap[d.blockingTaskId]?.title ?? d.blockingTaskId.slice(0, 8)}
                      </span>
                      {" → "}
                      <span>{taskMap[d.dependentTaskId]?.title ?? d.dependentTaskId.slice(0, 8)}</span>
                    </li>
                  ))}
                </ul>
                <svg
                  viewBox="0 0 400 300"
                  className="mt-4 w-full max-w-md rounded border border-border bg-surface/30"
                  aria-hidden
                >
                  {deps.slice(0, 12).map((d, i) => {
                    const y1 = 40 + (tasks.findIndex((t) => t.id === d.blockingTaskId) % 8) * 32;
                    const y2 = 40 + (tasks.findIndex((t) => t.id === d.dependentTaskId) % 8) * 32;
                    return (
                      <line
                        key={d.id}
                        x1={80}
                        y1={y1}
                        x2={280}
                        y2={y2}
                        stroke="#00c934"
                        strokeWidth={1}
                        opacity={0.5 + (i % 3) * 0.15}
                      />
                    );
                  })}
                  {tasks.slice(0, 8).map((t, i) => (
                    <g key={t.id}>
                      <rect
                        x={20}
                        y={24 + i * 32}
                        width={120}
                        height={22}
                        fill="#071a0c"
                        stroke="#0f3d1a"
                      />
                      <text x={28} y={39 + i * 32} fill="#00ff41" fontSize={8}>
                        {t.title.slice(0, 16)}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {mode === "arch" ? (
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Architecture Map
          </h3>
          <div className="mt-4 grid grid-cols-3 gap-3 font-mono text-xs">
            {["Orchestrator", "API Layer", "UI Layer", "Queue", "Event Store", "Projections"].map(
              (node) => (
                <div
                  key={node}
                  className="rounded border border-matrix/30 bg-surface/60 px-3 py-4 text-center text-matrix"
                >
                  {node}
                </div>
              ),
            )}
          </div>
          <p className="mt-4 text-sm text-muted">
            Stub layout — connect to ADR artifacts and workspace memory in a future iteration.
          </p>
        </div>
      ) : null}

      {mode === "notes" ? (
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Whiteboard Notes
          </h3>
          <div className="mt-3 flex gap-2">
            <input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Add a note…"
              className="flex-1 rounded border border-border bg-surface px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => void addNote()}
              className="rounded border border-border px-4 py-2 font-mono text-xs text-matrix hover:border-matrix"
            >
              Add
            </button>
          </div>
          <ul className="mt-4 space-y-2">
            {notes.map((n) => (
              <li
                key={n.id}
                className="rounded border border-border bg-surface/50 px-3 py-2 text-sm"
              >
                {n.content}
                <p className="mt-1 font-mono text-[10px] text-muted">
                  {new Date(n.updatedAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
