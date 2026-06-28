import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

export async function GET() {
  const checks = {
    database: false,
    redis: false,
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = true;
  } catch {
    checks.database = false;
  }

  try {
    const pong = await redis.ping();
    checks.redis = pong === "PONG";
  } catch {
    checks.redis = false;
  }

  const healthy = checks.database && checks.redis;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks,
      app: process.env.APP_NAME ?? "Cognis Visual Cogitator",
      phase: "mvp-complete",
    },
    { status: healthy ? 200 : 503 },
  );
}
