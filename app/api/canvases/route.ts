import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/lib/db";
import { canvases } from "@/lib/db/schema";
import { EMPTY_CANVAS } from "@/lib/canvas";
import { json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const rows = await db
    .select({
      id: canvases.id,
      title: canvases.title,
      thumbnailUrl: canvases.thumbnailUrl,
      createdAt: canvases.createdAt,
      updatedAt: canvases.updatedAt,
    })
    .from(canvases)
    .where(eq(canvases.userId, user.id))
    .orderBy(desc(canvases.updatedAt));

  return json({ canvases: rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as { title?: string };

  const [canvas] = await db
    .insert(canvases)
    .values({
      id: nanoid(),
      userId: user.id,
      title: body.title?.trim() || "Untitled canvas",
      data: EMPTY_CANVAS as unknown as Record<string, unknown>,
    })
    .returning();

  return json({ canvas }, 201);
}
