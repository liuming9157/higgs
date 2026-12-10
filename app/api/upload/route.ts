import { nanoid } from "nanoid";
import { db } from "@/lib/db";
import { assets } from "@/lib/db/schema";
import { badRequest, json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";
import { extensionForMime, savePublicFile } from "@/lib/storage";
import { isStorageDriver, normalizeStorageDriver } from "@/lib/storage-config";

const MAX_BYTES = 50 * 1024 * 1024; // 50MB

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");

  if (!(file instanceof File)) {
    return badRequest("No file provided", "no_file");
  }
  if (file.size > MAX_BYTES) {
    return badRequest("File is too large (max 50MB)", "file_too_large");
  }

  const mime = file.type || "application/octet-stream";
  const isImage = mime.startsWith("image/");
  const isVideo = mime.startsWith("video/");
  if (!isImage && !isVideo) {
    return badRequest("Unsupported file type", "unsupported_type");
  }

  // Optional per-upload storage backend override (local | s3 | oss | vercel).
  const rawStorage = form?.get("storage");
  if (rawStorage !== null && rawStorage !== undefined && !isStorageDriver(rawStorage)) {
    return badRequest("Unknown storage backend", "unknown_storage");
  }
  const storage = rawStorage === undefined ? undefined : normalizeStorageDriver(rawStorage);

  const ext = extensionForMime(mime);
  const filename = `${nanoid()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const url = await savePublicFile("uploads", filename, buffer, {
    driver: storage,
    contentType: mime,
  });

  const prompt = form?.get("prompt");

  const [asset] = await db
    .insert(assets)
    .values({
      id: nanoid(),
      userId: user.id,
      kind: isVideo ? "video" : "image",
      url,
      mimeType: mime,
      sizeBytes: file.size,
      prompt: typeof prompt === "string" && prompt.length > 0 ? prompt : null,
      source: "upload",
      metadata: { originalName: file.name, storage: storage ?? null },
    })
    .returning();

  return json({ asset });
}
