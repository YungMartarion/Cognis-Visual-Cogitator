import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { emitSystemEvent } from "@/lib/events/emitter";
import { queueWave } from "@/lib/orchestration/wave";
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
    data: { status: ProjectStatus.ACTIVE },
  });

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: id,
    eventType: "ProjectResumed",
    payload: { projectId: id },
    correlationId: id,
  });

  await queueWave(id, { correlationId: id }).catch(() => {});

  return NextResponse.json({ project: { id, status: ProjectStatus.ACTIVE } });
}
