import { NextResponse } from "next/server";
import { z } from "zod";
import { listAgentMessages } from "@/lib/agents/chat-queries";
import { getProjectOrchestratorActivity } from "@/lib/orchestration/activity-queries";
import {
  getProjectOrchestrator,
  handleOrchestratorChat,
} from "@/lib/orchestration/orchestrator-chat";

type RouteContext = { params: Promise<{ id: string }> };

const postSchema = z.object({
  content: z.string().min(1).max(4000),
});

export async function GET(_request: Request, context: RouteContext) {
  const { id: projectId } = await context.params;

  const resolved = await getProjectOrchestrator(projectId);
  if (!resolved) {
    return NextResponse.json({ error: "Project or orchestrator not found" }, { status: 404 });
  }

  const [messages, activity] = await Promise.all([
    listAgentMessages(resolved.orchestrator.id),
    getProjectOrchestratorActivity(projectId),
  ]);

  return NextResponse.json({
    project: resolved.project,
    orchestrator: {
      id: resolved.orchestrator.id,
      displayName: resolved.orchestrator.displayName,
      role: resolved.orchestrator.role,
      status: resolved.orchestrator.status,
    },
    messages,
    activity,
  });
}

export async function POST(request: Request, context: RouteContext) {
  const { id: projectId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const resolved = await getProjectOrchestrator(projectId);
  if (!resolved) {
    return NextResponse.json({ error: "Project or orchestrator not found" }, { status: 404 });
  }

  try {
    const result = await handleOrchestratorChat({
      projectId: resolved.project.id,
      projectName: resolved.project.name,
      orchestratorAgentId: resolved.orchestrator.id,
      message: parsed.data.content,
      channel: "app",
    });

    const activity = await getProjectOrchestratorActivity(projectId);

    return NextResponse.json(
      {
        ...result.chat,
        bridge: result.bridge,
        bridgeSummary: result.bridgeSummary,
        orchestrationBlock: result.orchestrationBlock,
        activity,
      },
      { status: 201 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send message";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
