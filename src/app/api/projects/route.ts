import { NextResponse } from "next/server";
import { z } from "zod";
import { emitSystemEvent } from "@/lib/events/emitter";
import { prisma } from "@/lib/prisma";
import {
  seedGlobalBoard,
  seedProjectAgentBoards,
  seedProjectAgents,
} from "@/lib/constants";
import { ProjectStatus } from "@/generated/prisma/client";

const createProjectSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  repoUrl: z.string().url().optional(),
});

export async function GET() {
  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { tasks: true, agents: true } },
      repos: { take: 1 },
    },
  });

  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = createProjectSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const project = await prisma.$transaction(async (tx) => {
    const created = await tx.project.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description,
        status: ProjectStatus.DRAFT,
      },
    });

    if (parsed.data.repoUrl) {
      await tx.repo.create({
        data: {
          projectId: created.id,
          name: new URL(parsed.data.repoUrl).pathname.split("/").pop() ?? "repo",
          url: parsed.data.repoUrl,
        },
      });
    }

    await seedProjectAgents(tx, created.id);
    await seedGlobalBoard(tx, created.id);
    await seedProjectAgentBoards(tx, created.id);

    return created;
  });

  await emitSystemEvent({
    aggregateType: "Project",
    aggregateId: project.id,
    eventType: "ProjectCreated",
    payload: {
      name: project.name,
      description: project.description,
    },
    correlationId: project.id,
  });

  return NextResponse.json({ project }, { status: 201 });
}
