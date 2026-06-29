import { NextResponse } from "next/server";
import { listProjectsWithDiscovery } from "@/lib/projects/discovery";

export async function GET() {
  try {
    const projects = await listProjectsWithDiscovery(5);
    return NextResponse.json({ projects });
  } catch {
    return NextResponse.json({ error: "Failed to load discovery overview" }, { status: 500 });
  }
}
