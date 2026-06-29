"use client";

import Link from "next/link";
import { useFloorComms } from "@/hooks/use-floor-comms";
import { roleShort, type SimCommsMessage } from "@/lib/office/simulation";

interface ProjectFloorCommsPanelProps {
  projectId: string;
  refreshKey?: string;
}

function formatTime(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function CommsLine({ msg }: { msg: SimCommsMessage }) {
  return (
    <li className="rounded border border-border/60 bg-surface/40 px-2 py-1.5">
      <p className="font-mono text-[9px] uppercase text-muted">
        {formatTime(msg.at)} · {msg.kind}
      </p>
      <p className="font-mono text-[10px] text-matrix-dim">
        {roleShort(msg.fromRole)} → {roleShort(msg.toRole)}
      </p>
      <p className="mt-0.5 text-xs text-muted">{msg.body}</p>
    </li>
  );
}

export function ProjectFloorCommsPanel({
  projectId,
  refreshKey,
}: ProjectFloorCommsPanelProps) {
  const { messages, loading } = useFloorComms(projectId, refreshKey);
  const recent = messages.slice(-5);

  return (
    <section className="pixel-border rounded bg-panel/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Floor Comms
          </h3>
          <p className="mt-1 text-xs text-muted">
            Live orchestration feed via{" "}
            <code className="font-mono text-matrix-dim">
              GET /api/office/comms
            </code>
          </p>
        </div>
        <Link
          href={`/office?projectId=${projectId}`}
          className="font-mono text-[10px] uppercase text-matrix-dim hover:text-matrix"
        >
          Agent Floor →
        </Link>
      </div>

      {loading && recent.length === 0 ? (
        <p className="mt-3 font-mono text-[10px] text-muted">
          Loading orchestration events…
        </p>
      ) : recent.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          Events appear when agents are assigned or complete tasks.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {recent.map((msg) => (
            <CommsLine key={msg.id} msg={msg} />
          ))}
        </ul>
      )}
    </section>
  );
}
