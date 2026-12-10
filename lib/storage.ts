import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import {
  normalizeStorageDriver,
  type StorageDriverName,
} from "@/lib/storage-config";

/**
 * Media persistence layer.
 *
 * `savePublicFile` writes bytes to the configured backend and returns a public
 * URL. Backends:
 *
 *  - `local`  — `public/<subdir>/<filename>` (default, zero-config)
 *  - `s3`     — AWS S3 (or any S3-compatible endpoint)
 *  - `oss`    — Alibaba Cloud OSS
 *  - `vercel` — Vercel Blob
 *
 * The backend is chosen by `STORAGE_DRIVER`, and an individual upload or
 * generation may override it per request. SDKs are imported lazily so local
 * development never pays for loading them.
 */

export interface StorageWriteOptions {
  /** Override the backend for this write. */
  driver?: StorageDriverName;
  contentType?: string;
  /** Optional public/CDN base URL overriding the configured one. */
  publicBaseUrl?: string;
}

export interface StorageRuntimeInfo {
  driver: StorageDriverName;
  configured: boolean;
}

function resolveDriver(driver?: StorageDriverName): StorageDriverName {
  return normalizeStorageDriver(driver ?? env.storage.driver, "local");
}

function asBuffer(data: Buffer | Uint8Array | string): Buffer {
  return typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
}

function trimSlashes(value: string): string {
  return value.replace(/\/+$/, "");
}

function joinUrl(base: string, key: string): string {
  return `${trimSlashes(base)}/${key.replace(/^\/+/, "")}`;
}

/** Build the object key used by remote backends. */
export function storageKey(subdir: string, filename: string): string {
  return `${subdir.replace(/^\/+|\/+$/g, "")}/${filename.replace(/^\/+/, "")}`;
}

/* -------------------------------------------------------------------------- */
/*  Local                                                                      */
/* -------------------------------------------------------------------------- */

async function saveLocal(
  subdir: string,
  filename: string,
  data: Buffer | Uint8Array | string,
): Promise<string> {
  const dir = path.join(process.cwd(), "public", subdir);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), data);
  return `/${subdir}/${filename}`;
}

/* -------------------------------------------------------------------------- */
/*  AWS S3                                                                     */
/* -------------------------------------------------------------------------- */

function s3PublicUrl(key: string, explicitBase?: string): string {
  const base = explicitBase || env.storage.s3.publicBaseUrl || env.storage.publicBaseUrl;
  if (base) return joinUrl(base, key);
  const bucket = env.storage.s3.bucket;
  if (env.storage.s3.endpoint) {
    return joinUrl(`${trimSlashes(env.storage.s3.endpoint)}/${bucket}`, key);
  }
  return `https://${bucket}.s3.${env.storage.s3.region}.amazonaws.com/${key}`;
}

async function saveS3(
  subdir: string,
  filename: string,
  data: Buffer | Uint8Array | string,
  options: StorageWriteOptions,
): Promise<string> {
  const { region, bucket, accessKeyId, secretAccessKey, endpoint, forcePathStyle } =
    env.storage.s3;
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "AWS S3 is not configured. Set S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY (or choose another STORAGE_DRIVER).",
    );
  }
  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region,
    credentials: { accessKeyId, secretAccessKey },
    ...(endpoint ? { endpoint, forcePathStyle } : {}),
  });
  const key = storageKey(subdir, filename);
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: asBuffer(data),
      ContentType: options.contentType,
    }),
  );
  return s3PublicUrl(key, options.publicBaseUrl);
}

/* -------------------------------------------------------------------------- */
/*  Alibaba Cloud OSS                                                          */
/* -------------------------------------------------------------------------- */

async function saveOss(
  subdir: string,
  filename: string,
  data: Buffer | Uint8Array | string,
  options: StorageWriteOptions,
): Promise<string> {
  const { region, bucket, accessKeyId, accessKeySecret, endpoint } = env.storage.oss;
  if (!bucket || !accessKeyId || !accessKeySecret) {
    throw new Error(
      "Alibaba Cloud OSS is not configured. Set OSS_BUCKET, OSS_ACCESS_KEY_ID and OSS_ACCESS_KEY_SECRET (or choose another STORAGE_DRIVER).",
    );
  }
  const OSS = (await import("ali-oss")).default;
  const client = new OSS({
    region,
    bucket,
    accessKeyId,
    accessKeySecret,
    secure: true,
    ...(endpoint ? { endpoint } : {}),
  });
  const key = storageKey(subdir, filename);
  const result = await client.put(key, asBuffer(data), {
    ...(options.contentType ? { mime: options.contentType } : {}),
  });
  const base = options.publicBaseUrl || env.storage.oss.publicBaseUrl || env.storage.publicBaseUrl;
  return base ? joinUrl(base, key) : result.url;
}

/* -------------------------------------------------------------------------- */
/*  Vercel Blob                                                                */
/* -------------------------------------------------------------------------- */

async function saveVercel(
  subdir: string,
  filename: string,
  data: Buffer | Uint8Array | string,
  options: StorageWriteOptions,
): Promise<string> {
  const token = env.storage.vercel.token;
  if (!token) {
    throw new Error(
      "Vercel Blob is not configured. Set BLOB_READ_WRITE_TOKEN (or choose another STORAGE_DRIVER).",
    );
  }
  const { put } = await import("@vercel/blob");
  const key = storageKey(subdir, filename);
  const result = await put(key, asBuffer(data), {
    access: "public",
    token,
    addRandomSuffix: false,
    ...(options.contentType ? { contentType: options.contentType } : {}),
  });
  const base = options.publicBaseUrl || env.storage.vercel.publicBaseUrl;
  return base ? joinUrl(base, key) : result.url;
}

/* -------------------------------------------------------------------------- */
/*  Public API                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Persist a binary/string file to the configured storage backend and return
 * its public URL.
 */
export async function savePublicFile(
  subdir: string,
  filename: string,
  data: Buffer | Uint8Array | string,
  options: StorageWriteOptions = {},
): Promise<string> {
  const driver = resolveDriver(options.driver);
  switch (driver) {
    case "s3":
      return saveS3(subdir, filename, data, options);
    case "oss":
      return saveOss(subdir, filename, data, options);
    case "vercel":
      return saveVercel(subdir, filename, data, options);
    case "local":
    default:
      return saveLocal(subdir, filename, data);
  }
}

/** The default backend resolved from the environment. */
export function configuredStorageDriver(): StorageDriverName {
  return resolveDriver();
}

/** Whether the given backend has the credentials it needs. */
export function isStorageConfigured(driver: StorageDriverName = configuredStorageDriver()): boolean {
  switch (driver) {
    case "local":
      return true;
    case "s3":
      return Boolean(env.storage.s3.bucket && env.storage.s3.accessKeyId && env.storage.s3.secretAccessKey);
    case "oss":
      return Boolean(env.storage.oss.bucket && env.storage.oss.accessKeyId && env.storage.oss.accessKeySecret);
    case "vercel":
      return Boolean(env.storage.vercel.token);
    default:
      return false;
  }
}

/** Storage backends that are currently configured and usable. */
export function availableStorageDrivers(): StorageDriverName[] {
  return (["local", "s3", "oss", "vercel"] as StorageDriverName[]).filter((driver) =>
    isStorageConfigured(driver),
  );
}

/**
 * Copy a remote provider asset into the configured backend. Returns the
 * original URL unchanged when the backend is `local` and mirroring is off, so
 * development keeps using the provider's CDN without downloading huge files.
 */
export async function mirrorRemoteAsset(
  url: string,
  subdir: string,
  filename: string,
  options: StorageWriteOptions = {},
): Promise<string> {
  const driver = resolveDriver(options.driver);
  if (driver === "local" && !env.storage.mirrorGenerated) return url;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download asset (${response.status})`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const contentType = options.contentType || response.headers.get("content-type") || undefined;
  return savePublicFile(subdir, filename, buffer, { ...options, contentType });
}

/** Pick the storage override stored in a generation's params, if any. */
export function driverFromParams(params: Record<string, unknown>): StorageDriverName | undefined {
  const raw = params?.storageDriver;
  return normalizeStorageDriver(raw, configuredStorageDriver());
}

export function extensionForMime(mime: string): string {
  const map: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/svg+xml": "svg",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
  };
  return map[mime.toLowerCase()] ?? "bin";
}
