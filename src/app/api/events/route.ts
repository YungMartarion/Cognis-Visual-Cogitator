import { queryEvents } from "@/lib/events/store";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? "50");
  const cursor = searchParams.get("cursor") ?? undefined;
  const eventType = searchParams.get("eventType") ?? undefined;
  const aggregateType = searchParams.get("aggregateType") ?? undefined;
  const aggregateId = searchParams.get("aggregateId") ?? undefined;

  const result = await queryEvents({
    limit: Number.isFinite(limit) ? limit : 50,
    cursor,
    eventType,
    aggregateType,
    aggregateId,
  });

  return NextResponse.json(result);
}
