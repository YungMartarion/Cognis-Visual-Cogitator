import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleTelegramUpdate } from "@/lib/telegram/bot";

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const header = request.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const update = await request.json();
  await handleTelegramUpdate(update);
  return NextResponse.json({ ok: true });
}

export async function GET() {
  const configured = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  const interactions = await prisma.telegramInteraction.count();
  return NextResponse.json({
    configured,
    webhookPath: "/api/telegram/webhook",
    interactionCount: interactions,
  });
}
