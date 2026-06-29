import { NextResponse } from "next/server";
import { resumeSystem } from "@/lib/orchestration/halt";

export async function POST() {
  try {
    const result = await resumeSystem();
    return NextResponse.json({ ok: true, resumed: result.resumed });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Resume failed" },
      { status: 500 },
    );
  }
}
