import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { ArtifactType } from "@/generated/prisma/client";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") as ArtifactType | null;
  const taskId = searchParams.get("taskId") ?? undefined;
  const agentId = searchParams.get("agentId") ?? undefined;
  const q = searchParams.get("q") ?? undefined;
  const limit = Math.min(Number(searchParams.get("limit") ?? 50), 200);

  const artifacts = await prisma.artifact.findMany({
    where: {
      type: type ?? undefined,
      taskId,
      agentId,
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
    take: limit,
    include: {
      agent: { select: { id: true, displayName: true, role: true } },
      task: { select: { id: true, title: true } },
    },
  });

  return NextResponse.json({ artifacts });
}
