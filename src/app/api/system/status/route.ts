import { NextResponse } from "next/server";
import { getSystemStatus } from "@/lib/orchestration/halt";

export async function GET() {
  try {
    const status = await getSystemStatus();
    return NextResponse.json({
      halted: status.halted,
      reason: status.reason,
      haltedAt: status.haltedAt,
      pausedProjects: status.pausedProjects,
      canceledRuns: status.canceledRuns,
      activeJobs: status.activeJobs,
      lastHalt: status.lastHalt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Status failed" },
      { status: 500 },
    );
  }
}
