import { NextResponse } from "next/server";
import { z } from "zod";
import { LocalPathError, upsertProjectLocalPath } from "@/lib/projects/service";

type RouteContext = { params: Promise<{ id: string }> };

const patchRepoSchema = z.object({
  localPath: z.string().min(1).max(512),
});

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const body = await request.json();
  const parsed = patchRepoSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const result = await upsertProjectLocalPath(id, parsed.data.localPath);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof LocalPathError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    const message = err instanceof Error ? err.message : "Update failed";
    const status = message === "Project not found" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
