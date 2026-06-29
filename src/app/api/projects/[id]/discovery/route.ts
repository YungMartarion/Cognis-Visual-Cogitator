import { NextResponse } from "next/server";
import { z } from "zod";
import {
  approveDiscoveryGate,
  getProjectDiscoveryStatus,
  type DiscoveryGateId,
} from "@/lib/projects/discovery";

type RouteContext = { params: Promise<{ id: string }> };

const postSchema = z.object({
  gate: z.enum(["g1", "g2"]),
  queueWave: z.boolean().optional(),
});

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const discovery = await getProjectDiscoveryStatus(id);

  if (!discovery) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({ discovery });
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;

  const body = await request.json().catch(() => ({}));
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const gate = parsed.data.gate as DiscoveryGateId;
  const result = await approveDiscoveryGate(id, gate, {
    source: "api",
    queueWaveAfter: parsed.data.queueWave ?? gate === "g2",
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    discovery: result.status,
    wave: result.wave ?? null,
    waveError: result.waveError ?? null,
  });
}
