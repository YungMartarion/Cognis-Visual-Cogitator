import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  const artifact = await prisma.artifact.findUnique({
    where: { id },
    include: {
      agent: { select: { id: true, displayName: true, role: true } },
      task: { select: { id: true, title: true, projectId: true } },
      run: { select: { id: true, status: true, log: true } },
    },
  });

  if (!artifact) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ artifact });
}
