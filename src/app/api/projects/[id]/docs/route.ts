import { NextResponse } from "next/server";
import { indexProjectArtifacts } from "@/lib/projects/artifact-index";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const project = await prisma.project.findUnique({
    where: { id },
    select: { id: true, name: true },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const { docsDir, docs, artifacts } = await indexProjectArtifacts(id, project.name);

  return NextResponse.json({
    project,
    docsDir,
    docs,
    artifacts,
    docCount: docs.length,
  });
}
