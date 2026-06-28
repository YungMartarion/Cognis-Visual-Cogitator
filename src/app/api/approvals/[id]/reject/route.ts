import { NextResponse } from "next/server";
import { rejectRequest } from "@/lib/approvals/service";
import { z } from "zod";

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  reason: z.string().max(1000).optional(),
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

    const approval = await rejectRequest(id, parsed.data.reason);
    return NextResponse.json({ approval });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Reject failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
