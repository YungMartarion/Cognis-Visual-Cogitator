import { NextResponse } from "next/server";
import { queueWave } from "@/lib/orchestration/wave";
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

    const result = await queueWave(id, {
      executionMode: parsed.data.executionMode,
      correlationId: id,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Launch failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
