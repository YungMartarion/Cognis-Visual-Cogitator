import { NextResponse } from "next/server";
import { z } from "zod";
import { createProject, LocalPathError } from "@/lib/projects/service";
import { prisma } from "@/lib/prisma";

const createProjectSchema = z
  .object({
    name: z.string().min(1).max(120),
    description: z.string().max(2000).optional(),
    repoUrl: z.string().url().optional(),
    localPath: z.string().min(1).max(512).optional(),
  })
  .refine((data) => !(data.repoUrl && data.localPath), {
    message: "Provide either repoUrl or localPath, not both",
    path: ["localPath"],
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

  try {
    const project = await createProject(parsed.data);
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    if (err instanceof LocalPathError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
