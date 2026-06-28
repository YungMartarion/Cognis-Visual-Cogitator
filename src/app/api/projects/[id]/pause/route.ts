import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { emitSystemEvent } from "@/lib/events/emitter";
import { ProjectStatus } from "@/generated/prisma/client";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await prisma.project.update({
    where: { id },
    data: { status: ProjectStatus.PAUSED },
  });

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: id,
    eventType: "ProjectPaused",
    payload: { projectId: id },
    correlationId: id,
  });

  return NextResponse.json({ project: { id, status: ProjectStatus.PAUSED } });
}
