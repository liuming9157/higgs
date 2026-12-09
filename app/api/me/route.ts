import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets, canvases, generations, user as users } from "@/lib/db/schema";
import { json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return unauthorized();

  const [profile] = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1);

  const [assetCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(assets)
    .where(eq(assets.userId, sessionUser.id));

  const [generationCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(generations)
    .where(eq(generations.userId, sessionUser.id));

  const [canvasCount] = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(canvases)
    .where(eq(canvases.userId, sessionUser.id));

  return json({
    user: {
      id: sessionUser.id,
      name: sessionUser.name,
      email: sessionUser.email,
      image: sessionUser.image ?? null,
      credits: profile?.credits ?? 0,
      plan: profile?.plan ?? "free",
      createdAt: profile?.createdAt ?? null,
    },
    stats: {
      generations: generationCount?.value ?? 0,
      assets: assetCount?.value ?? 0,
      canvases: canvasCount?.value ?? 0,
    },
  });
}
