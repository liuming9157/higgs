import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Persist a binary/string file under /public and return its public URL.
 *
 * This keeps the starter self-contained: swap it for S3 / R2 / Supabase
 * Storage in production. The returned URL is relative so it works behind any
 * host.
 */
export async function savePublicFile(
  subdir: string,
  filename: string,
  data: Buffer | Uint8Array | string,
): Promise<string> {
  const dir = path.join(process.cwd(), "public", subdir);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), data);
  return `/${subdir}/${filename}`;
}

export function extensionForMime(mime: string): string {
  const map: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/svg+xml": "svg",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
  };
  return map[mime] ?? "bin";
}
