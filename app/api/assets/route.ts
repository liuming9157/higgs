import { and, desc, eq, ilike, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets } from "@/lib/db/schema";
import { json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const favorite = url.searchParams.get("favorite");
  const q = url.searchParams.get("q");

  const filters: SQL[] = [eq(assets.userId, user.id)];
  if (kind === "image" || kind === "video") filters.push(eq(assets.kind, kind));
  if (favorite === "true") filters.push(eq(assets.favorite, true));
  if (q && q.trim().length > 0) filters.push(ilike(assets.prompt, `%${q.trim()}%`));

  const rows = await db
    .select()
    .from(assets)
    .where(and(...filters))
    .orderBy(desc(assets.createdAt))
    .limit(120);

  return json({ assets: rows });
}
