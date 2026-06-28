import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ArtifactsFilter } from "@/components/artifacts/artifacts-filter";
import { RealtimeRefresh } from "@/components/realtime/realtime-refresh";
import type { ArtifactType } from "@/generated/prisma/client";

type PageProps = {
  searchParams: Promise<{ q?: string; type?: string }>;
};

export default async function ArtifactsPage({ searchParams }: PageProps) {
  const { q, type } = await searchParams;
  const artifactType = type as ArtifactType | undefined;

  const artifacts = await prisma.artifact.findMany({
    where: {
      type: artifactType ?? undefined,
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { content: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      agent: { select: { id: true, displayName: true } },
      task: { select: { id: true, title: true } },
    },
  });

  return (
    <div className="space-y-6">
      <RealtimeRefresh />
      <section>
        <h2 className="text-2xl font-semibold text-matrix">Artifacts</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Searchable library of specs, code patches, PR refs, logs, and reviews.
        </p>
      </section>

      <ArtifactsFilter initialQ={q ?? ""} initialType={type ?? ""} />

      {artifacts.length === 0 ? (
        <div className="pixel-border rounded bg-panel/70 p-6 text-sm text-muted">
          No artifacts found. Run orchestration to produce outputs.
        </div>
      ) : (
        <ul className="space-y-2">
          {artifacts.map((a) => (
            <li key={a.id}>
              <Link
                href={`/artifacts/${a.id}`}
                className="pixel-border flex flex-wrap items-center justify-between gap-2 rounded bg-panel/60 px-4 py-3 transition hover:border-matrix/40"
              >
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="mt-1 text-xs text-muted">
                    {a.agent?.displayName ?? "—"}
                    {a.task ? ` · ${a.task.title}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono text-[10px] uppercase text-matrix">
                    {a.type}
                  </span>
                  <p className="mt-1 font-mono text-[10px] text-muted">
                    {a.createdAt.toLocaleString()}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
