import { NextResponse } from "next/server";
import { listApprovals } from "@/lib/approvals/service";
import { ApprovalStatus } from "@/generated/prisma/client";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status");

  const status =
    statusParam && statusParam in ApprovalStatus
      ? (statusParam as ApprovalStatus)
      : undefined;

  const approvals = await listApprovals(status);
  return NextResponse.json({ approvals });
}
