import { NextResponse } from "next/server";
import { listAchievementCatalog } from "@/lib/achievements/queries";

export async function GET() {
  try {
    const catalog = await listAchievementCatalog();
    return NextResponse.json({ catalog });
  } catch {
    return NextResponse.json(
      { error: "Failed to load achievement catalog" },
      { status: 500 },
    );
  }
}
