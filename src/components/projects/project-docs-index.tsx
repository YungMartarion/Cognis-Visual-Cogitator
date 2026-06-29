import Link from "next/link";
import { indexProjectArtifacts } from "@/lib/projects/artifact-index";

interface ProjectDocsIndexProps {
  projectId: string;
  projectName: string;
}

const KIND_LABEL: Record<string, string> = {
  spec: "Spec",
  adr: "ADR",
  plan: "Plan",
  other: "Doc",
};

export async function ProjectDocsIndex({
  projectId,
  projectName,
}: ProjectDocsIndexProps) {
  const { docsDir, docs, artifacts } = await indexProjectArtifacts(
    projectId,
    projectName,
  );

  if (docs.length === 0) return null;

  const artifactByTitle = new Map(
    artifacts.map((a) => [a.title.toLowerCase(), a.id]),
  );

  return (
    <section className="pixel-border rounded bg-panel/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono text-sm uppercase tracking-[0.15em] text-matrix">
          Project Docs · Документы проекта
        </h3>
        <span className="font-mono text-[9px] uppercase text-muted">
          {docs.length} on disk
        </span>
      </div>
      <p className="mt-1 font-mono text-[9px] text-muted">{docsDir}</p>

      <ul className="mt-4 space-y-2">
        {docs.map((doc) => {
          const artifactId =
            artifactByTitle.get(doc.title.toLowerCase()) ??
            artifactByTitle.get(doc.relativePath.split("/").pop()?.replace(/\.md$/i, "") ?? "");

          return (
            <li key={doc.relativePath} className="discovery-doc-row">
              <div className="discovery-doc-meta">
                <span className="discovery-doc-title">{doc.title}</span>
                <span className="font-mono text-[9px] text-muted">
                  {doc.relativePath}
                </span>
              </div>
              <div className="discovery-doc-actions">
                <span className="discovery-doc-badge discovery-doc-on-disk">
                  {KIND_LABEL[doc.kind] ?? "Doc"}
                </span>
                <span className="font-mono text-[9px] text-muted">
                  {(doc.bytes / 1024).toFixed(1)} KB
                </span>
                {artifactId ? (
                  <Link
                    href={`/artifacts/${artifactId}`}
                    className="discovery-doc-link"
                  >
                    Artifact
                  </Link>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
