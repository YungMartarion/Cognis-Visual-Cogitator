import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";
import { ArtifactType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { projectDocsAbsoluteDir, projectDocsRelativeDir } from "@/lib/projects/slug";

export type ProjectDocKind = "spec" | "adr" | "plan" | "other";

export type ProjectDocArtifact = {
  path: string;
  relativePath: string;
  kind: ProjectDocKind;
  title: string;
  bytes: number;
  modifiedAt: string;
};

const KNOWN_DOCS: Record<string, ProjectDocKind> = {
  "requirements-brief.md": "spec",
  "requirements-intake.md": "spec",
  "architecture.md": "spec",
  "task-breakdown.md": "plan",
  "wave-plan.md": "plan",
  "research-memo.md": "spec",
  "backend-memo.md": "spec",
  "spike-report.md": "spec",
};

function inferDocKind(relativePath: string): ProjectDocKind {
  const base = relativePath.split("/").pop() ?? relativePath;
  if (relativePath.includes("/adrs/") || base.startsWith("adr")) return "adr";
  return KNOWN_DOCS[base] ?? "other";
}

function titleFromPath(relativePath: string): string {
  const base = relativePath.split("/").pop() ?? relativePath;
  return base.replace(/\.md$/i, "").replace(/-/g, " ");
}

function walkMarkdownFiles(dir: string, root: string): ProjectDocArtifact[] {
  if (!existsSync(dir)) return [];

  const entries = readdirSync(dir, { withFileTypes: true });
  const artifacts: ProjectDocArtifact[] = [];

  for (const entry of entries) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      artifacts.push(...walkMarkdownFiles(abs, root));
      continue;
    }
    if (!entry.name.endsWith(".md")) continue;

    const rel = relative(root, abs).replace(/\\/g, "/");
    const stat = statSync(abs);
    artifacts.push({
      path: abs,
      relativePath: rel,
      kind: inferDocKind(rel),
      title: titleFromPath(rel),
      bytes: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    });
  }

  return artifacts.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

export function indexProjectDocsFromDisk(
  projectName: string,
  cwd = process.cwd(),
): ProjectDocArtifact[] {
  const docsDir = projectDocsAbsoluteDir(projectName, cwd);
  const root = join(cwd, projectDocsRelativeDir(projectName));
  return walkMarkdownFiles(docsDir, root);
}

export async function indexProjectArtifacts(projectId: string, projectName: string) {
  const docsDir = projectDocsRelativeDir(projectName);
  const docs = indexProjectDocsFromDisk(projectName);

  const artifacts = await prisma.artifact.findMany({
    where: {
      projectId,
      type: { in: [ArtifactType.SPEC, ArtifactType.ADR, ArtifactType.PLAN] },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      title: true,
      createdAt: true,
      taskId: true,
    },
  });

  return { docsDir, docs, artifacts };
}

export function readProjectDocPreview(
  projectName: string,
  relativePath: string,
  maxBytes = 4000,
  cwd = process.cwd(),
): string | null {
  const abs = join(projectDocsAbsoluteDir(projectName, cwd), relativePath);
  if (!existsSync(abs)) return null;
  const content = readFileSync(abs, "utf-8");
  if (content.length <= maxBytes) return content;
  return `${content.slice(0, maxBytes)}\n…`;
}
