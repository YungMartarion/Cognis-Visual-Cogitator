import { queryFloorComms } from "@/lib/office/comms-events";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  if (!projectId) {
    return NextResponse.json({ error: "projectId is required" }, { status: 400 });
  }

  const limit = Math.min(Number(searchParams.get("limit") ?? "100"), 100);
  const afterRaw = searchParams.get("after");
  const after =
    afterRaw && !Number.isNaN(Date.parse(afterRaw)) ? new Date(afterRaw) : undefined;

  const messages = await queryFloorComms(projectId, { limit, after });

  return NextResponse.json({ messages });
}
