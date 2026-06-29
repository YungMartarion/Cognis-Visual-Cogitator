import { NextResponse } from "next/server";
import { z } from "zod";
import { listAgentMessages } from "@/lib/agents/chat-queries";
import { sendOperatorMessage } from "@/lib/agents/chat-service";

type RouteContext = { params: Promise<{ id: string }> };

const postSchema = z.object({
  content: z.string().min(1).max(4000),
});

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    const messages = await listAgentMessages(id);
    return NextResponse.json({ messages });
  } catch {
    return NextResponse.json({ error: "Failed to load messages" }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;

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

  try {
    const result = await sendOperatorMessage(id, parsed.data.content);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send message";
    const status = message === "Agent not found" ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
