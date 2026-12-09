import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets, generations } from "@/lib/db/schema";
import type { ModelKind } from "@/lib/models";
import { addCredits } from "@/lib/credits";
import { pollGeneration } from "@/lib/providers";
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
      const result = await pollGeneration(
        {
          id: row.id,
          kind: row.kind as ModelKind,
          model: row.model,
          prompt: row.prompt,
          negativePrompt: row.negativePrompt,
          params: (row.params as Record<string, unknown>) ?? {},
        },
        row.providerJobId,
      );

      if (result.status === "succeeded") {
        const assetId = `gen_${row.id}`;
        const asset = result.asset;
        await db
          .insert(assets)
          .values({
            id: assetId,
            userId: user.id,
            kind: row.kind,
            url: asset.url,
            posterUrl: asset.posterUrl ?? null,
            mimeType: asset.mimeType ?? null,
            width: asset.width ?? null,
            height: asset.height ?? null,
            durationSec: asset.durationSec ?? null,
            prompt: row.prompt,
            model: row.model,
            generationId: row.id,
            source: "generation",
            metadata: asset.metadata ?? {},
          })
          .onConflictDoNothing();

        await db
          .update(generations)
          .set({ status: "succeeded", resultAssetId: assetId, updatedAt: new Date() })
          .where(eq(generations.id, row.id));

        updated = { ...row, status: "succeeded", resultAssetId: assetId };
      } else if (result.status === "failed") {
        await addCredits(user.id, row.costCredits);
        await db
          .update(generations)
          .set({ status: "failed", error: result.error, updatedAt: new Date() })
          .where(eq(generations.id, row.id));
        updated = { ...row, status: "failed", error: result.error };
      }
    } catch (error) {
      console.error("[generations/:id] poll failed", error);
    }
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
