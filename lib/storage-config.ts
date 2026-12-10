/**
 * Client-safe storage backend metadata.
 *
 * Kept free of `server-only` imports and secrets so both the Studio UI and the
 * API routes can share the same driver ids and labels.
 */

export type StorageDriverName = "local" | "s3" | "oss" | "vercel";

export interface StorageDriverOption {
  id: StorageDriverName;
  label: string;
  labelZh: string;
  hint: string;
  hintZh: string;
}

export const STORAGE_DRIVERS: StorageDriverOption[] = [
  {
    id: "local",
    label: "Local",
    labelZh: "本地存储",
    hint: "Save to public/uploads & public/generated",
    hintZh: "保存到 public/uploads 与 public/generated",
  },
  {
    id: "s3",
    label: "AWS S3",
    labelZh: "AWS S3",
    hint: "Amazon S3 bucket",
    hintZh: "亚马逊 S3 存储桶",
  },
  {
    id: "oss",
    label: "Alibaba Cloud OSS",
    labelZh: "阿里云 OSS",
    hint: "Alibaba Cloud Object Storage Service",
    hintZh: "阿里云对象存储 OSS",
  },
  {
    id: "vercel",
    label: "Vercel Blob",
    labelZh: "Vercel Blob",
    hint: "Vercel Blob store",
    hintZh: "Vercel Blob 存储",
  },
];

const DRIVER_IDS = new Set<string>(STORAGE_DRIVERS.map((d) => d.id));

export function isStorageDriver(value: unknown): value is StorageDriverName {
  return typeof value === "string" && DRIVER_IDS.has(value);
}

export function normalizeStorageDriver(value: unknown, fallback: StorageDriverName = "local"): StorageDriverName {
  return isStorageDriver(value) ? value : fallback;
}

export function storageDriverLabel(id: StorageDriverName, locale: "en" | "zh" = "en"): string {
  const option = STORAGE_DRIVERS.find((d) => d.id === id);
  if (!option) return id;
  return locale === "zh" ? option.labelZh : option.label;
}
