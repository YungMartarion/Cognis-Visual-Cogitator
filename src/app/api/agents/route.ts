import { NextResponse } from "next/server";
import { listAgents } from "@/lib/agents/queries";
import type { AgentStatus } from "@/generated/prisma/client";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId") ?? undefined;
  const status = searchParams.get("status") as AgentStatus | undefined;

  const agents = await listAgents({ projectId, status });
  return NextResponse.json({ agents });
}
