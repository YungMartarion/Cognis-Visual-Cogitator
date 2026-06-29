import { NextResponse } from "next/server";
import { z } from "zod";
import { requestSystemHalt } from "@/lib/orchestration/halt";

const bodySchema = z.object({
  reason: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json().catch(() => ({}));
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }

    const result = await requestSystemHalt(
      parsed.data.reason ?? "Operator requested system halt",
    );

    return NextResponse.json({
      ok: true,
      alreadyHalted: result.alreadyHalted,
      pausedProjects: result.pausedProjects,
      canceledRuns: result.canceledRuns,
      drainedJobs: result.drainedJobs,
      pausedAgents: result.pausedAgents,
      canceledTasks: result.canceledTasks,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Halt failed" },
      { status: 500 },
    );
  }
}
