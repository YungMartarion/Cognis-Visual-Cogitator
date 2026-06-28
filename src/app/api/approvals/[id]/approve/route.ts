import { NextResponse } from "next/server";
import { approveRequest } from "@/lib/approvals/service";
import { ExecutionMode } from "@/generated/prisma/client";
import { z } from "zod";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  executionMode: z.nativeEnum(ExecutionMode).optional(),
});

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const approval = await approveRequest(id, parsed.data);
    return NextResponse.json({ approval });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Approve failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
