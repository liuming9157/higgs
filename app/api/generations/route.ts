import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets, generations } from "@/lib/db/schema";
import { json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const rows = await db
    .select({
      id: generations.id,
      kind: generations.kind,
      model: generations.model,
      prompt: generations.prompt,
      status: generations.status,
      costCredits: generations.costCredits,
      error: generations.error,
      createdAt: generations.createdAt,
      assetId: assets.id,
      assetUrl: assets.url,
      assetPoster: assets.posterUrl,
    })
    .from(generations)
    .leftJoin(assets, eq(generations.resultAssetId, assets.id))
    .where(eq(generations.userId, user.id))
    .orderBy(desc(generations.createdAt))
    .limit(60);

  return json({ generations: rows });
}
