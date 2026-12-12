import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets, generations } from "@/lib/db/schema";
import { reconcileGenerationById } from "@/lib/reconcile/reconcile-generation";
import { getSessionUser } from "@/lib/session";
import { json, notFound, unauthorized } from "@/lib/api";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/generations/[id]">,
) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const { id } = await ctx.params;

  const [row] = await db
    .select()
    .from(generations)
    .where(eq(generations.id, id))
    .limit(1);

  if (!row || row.userId !== user.id) return notFound("Generation not found");

  let updated = row;

  if (row.status === "processing" && row.providerJobId) {
    try {
      await reconcileGenerationById(row.id, { source: "client" });
    } catch (error) {
      // Leave the row processing; the queue or the next browser poll retries.
      console.error("[generations/:id] reconcile failed", error);
    }

    const [fresh] = await db
      .select()
      .from(generations)
      .where(eq(generations.id, id))
      .limit(1);
    updated = fresh ?? row;
  }

  let asset = null;
  if (updated.resultAssetId) {
    const [assetRow] = await db
      .select()
      .from(assets)
      .where(eq(assets.id, updated.resultAssetId))
      .limit(1);
    asset = assetRow ?? null;
  }

  return json({ generation: updated, asset });
}
