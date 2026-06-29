import { NextResponse } from "next/server";
import { getAgentAchievements } from "@/lib/achievements/queries";
import { evaluateAndUnlockAchievements } from "@/lib/achievements/service";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;

    const agent = await prisma.agent.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!agent) {
      return NextResponse.json({ error: "Agent not found" }, { status: 404 });
    }

    // Retroactive: evaluate existing history on first fetch
    await evaluateAndUnlockAchievements(id);

    const achievements = await getAgentAchievements(id);
    return NextResponse.json(achievements);
  } catch {
    return NextResponse.json(
      { error: "Failed to load achievements" },
      { status: 500 },
    );
  }
}
