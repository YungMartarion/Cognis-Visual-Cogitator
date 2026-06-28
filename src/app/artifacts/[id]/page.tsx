import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

type PageProps = { params: Promise<{ id: string }> };

export default async function ArtifactDetailPage({ params }: PageProps) {
  const { id } = await params;

  const artifact = await prisma.artifact.findUnique({
    where: { id },
    include: {
      agent: { select: { id: true, displayName: true, role: true } },
      task: { select: { id: true, title: true, projectId: true } },
      run: { select: { id: true, status: true, log: true, startedAt: true, endedAt: true } },
    },
  });

  if (!artifact) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/artifacts"
          className="font-mono text-xs text-matrix-dim hover:text-matrix"
        >
          ← Artifacts
        </Link>
        <h2 className="mt-2 text-2xl font-semibold text-matrix">{artifact.title}</h2>
        <p className="mt-1 font-mono text-xs uppercase text-muted">{artifact.type}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {artifact.agent ? (
          <div className="pixel-border rounded bg-panel/70 p-4">
            <p className="font-mono text-[10px] uppercase text-muted">Agent</p>
            <Link href={`/agents/${artifact.agent.id}`} className="mt-1 block hover:text-matrix">
              {artifact.agent.displayName}
            </Link>
          </div>
        ) : null}
        {artifact.task ? (
          <div className="pixel-border rounded bg-panel/70 p-4">
            <p className="font-mono text-[10px] uppercase text-muted">Task</p>
            <Link
              href={`/projects/${artifact.task.projectId}`}
              className="mt-1 block hover:text-matrix"
            >
              {artifact.task.title}
            </Link>
          </div>
        ) : null}
      </div>

      {artifact.content ? (
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Content
          </h3>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap font-mono text-xs text-foreground/90">
            {artifact.content}
          </pre>
        </div>
      ) : null}

      {artifact.uri ? (
        <div className="pixel-border rounded bg-panel/70 p-4">
          <p className="font-mono text-[10px] uppercase text-muted">URI</p>
          <a href={artifact.uri} className="mt-1 text-sm text-matrix hover:underline">
            {artifact.uri}
          </a>
        </div>
      ) : null}

      {artifact.run?.log ? (
        <div className="pixel-border rounded bg-panel/70 p-4">
          <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
            Run Log
          </h3>
          <pre className="mt-3 font-mono text-xs text-muted">{artifact.run.log}</pre>
        </div>
      ) : null}
    </div>
  );
}
