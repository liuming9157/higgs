import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { canvases } from "@/lib/db/schema";
import { parseCanvasData } from "@/lib/canvas";
import { json, notFound, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/canvases/[id]">,
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  const [canvas] = await db
    .select()
    .from(canvases)
    .where(and(eq(canvases.id, id), eq(canvases.userId, user.id)))
    .limit(1);

  if (!canvas) return notFound("Canvas not found");
  return json({ canvas: { ...canvas, data: parseCanvasData(canvas.data) } });
}

export async function PUT(
  request: Request,
  ctx: RouteContext<"/api/canvases/[id]">,
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    data?: unknown;
    thumbnailUrl?: string;
  };

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof body.title === "string") patch.title = body.title.slice(0, 120);
  if (body.data !== undefined) patch.data = body.data;
  if (typeof body.thumbnailUrl === "string") patch.thumbnailUrl = body.thumbnailUrl;

  const [canvas] = await db
    .update(canvases)
    .set(patch)
    .where(and(eq(canvases.id, id), eq(canvases.userId, user.id)))
    .returning();

  if (!canvas) return notFound("Canvas not found");
  return json({ canvas });
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/canvases/[id]">,
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  const [deleted] = await db
    .delete(canvases)
    .where(and(eq(canvases.id, id), eq(canvases.userId, user.id)))
    .returning({ id: canvases.id });

  if (!deleted) return notFound("Canvas not found");
  return json({ ok: true });
}
