import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/lib/db";
import { canvases } from "@/lib/db/schema";
import { EMPTY_CANVAS, parseCanvasData } from "@/lib/canvas";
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
      data: canvases.data,
      createdAt: canvases.createdAt,
      updatedAt: canvases.updatedAt,
    })
    .from(canvases)
    .where(eq(canvases.userId, user.id))
    .orderBy(desc(canvases.updatedAt));

  // Derive a real preview from the first image/video node when no stored
  // thumbnail exists, so the gallery reflects actual board content.
  const list = rows.map((row) => {
    let thumbnailUrl = row.thumbnailUrl ?? null;
    if (!thumbnailUrl) {
      const parsed = parseCanvasData(row.data);
      const firstMedia = parsed.nodes.find(
        (node) => node.type === "image" || node.type === "video",
      );
      thumbnailUrl = firstMedia?.posterUrl ?? firstMedia?.url ?? null;
    }
    return {
      id: row.id,
      title: row.title,
      thumbnailUrl,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  });

  return json({ canvases: list });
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
