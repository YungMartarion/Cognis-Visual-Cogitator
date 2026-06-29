import { NextResponse } from "next/server";
import { getAgentDetail } from "@/lib/agents/queries";
import { getLatestAgentMetrics } from "@/lib/metrics/compute";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const agent = await getAgentDetail(id);

    if (!agent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 });
    }

    const metrics = await getLatestAgentMetrics(id);

    return NextResponse.json({ agent, metrics });
  } catch {
    return NextResponse.json({ error: "Failed to load agent" }, { status: 500 });
  }
}
