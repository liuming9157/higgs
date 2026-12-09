import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets } from "@/lib/db/schema";
import { json, notFound, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/assets/[id]">,
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { favorite?: boolean };

  if (typeof body.favorite !== "boolean") {
    return json({ error: "bad_request", message: "favorite must be boolean" }, 400);
  }

  const [updated] = await db
    .update(assets)
    .set({ favorite: body.favorite, updatedAt: new Date() })
    .where(and(eq(assets.id, id), eq(assets.userId, user.id)))
    .returning();

  if (!updated) return notFound("Asset not found");
  return json({ asset: updated });
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/assets/[id]">,
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;

  const [deleted] = await db
    .delete(assets)
    .where(and(eq(assets.id, id), eq(assets.userId, user.id)))
    .returning({ id: assets.id });

  if (!deleted) return notFound("Asset not found");
  return json({ ok: true });
}
