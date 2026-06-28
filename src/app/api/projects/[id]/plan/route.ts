import { NextResponse } from "next/server";
import { enqueuePlanProject, planProject } from "@/lib/orchestration/orchestrator";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    const body = await request.json().catch(() => ({}));
    const async = body?.async === true;

    if (async) {
      await enqueuePlanProject(id);
      return NextResponse.json({ queued: true, projectId: id });
    }

    const result = await planProject(id);
    return NextResponse.json({ projectId: id, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Plan failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
