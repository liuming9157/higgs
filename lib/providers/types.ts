import type { ModelKind } from "@/lib/models";

/** Job id used by adapters that perform the generation inside `poll()`. */
export const SYNC_JOB_ID = "sync";

export class ProviderNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderNotConfiguredError";
  }
}

/** A provider/model routing mistake. Retrying cannot fix it. */
export class ProviderConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderConfigError";
  }
}

/** A failed provider HTTP call, with enough context to classify retries. */
export class ProviderRequestError extends Error {
  status?: number;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    options: { status?: number; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = "ProviderRequestError";
    this.status = options.status;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export interface GenerationRequest {
  /** The generation row id (used to build deterministic mock assets). */
  id: string;
  kind: ModelKind;
  model: string;
  prompt: string;
  negativePrompt?: string | null;
  params: Record<string, unknown>;
  /** Public URLs of user-supplied reference images. */
  referenceImages?: string[];
  /** Public URLs of user-supplied reference videos (video models only). */
  referenceVideos?: string[];
}

/** Extract reference media URLs from a persisted generation's params blob. */
export function referencesFromParams(params: Record<string, unknown> | null | undefined): {
  referenceImages: string[];
  referenceVideos: string[];
} {
  const asStrings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length > 0) : [];
  return {
    referenceImages: asStrings(params?.referenceImages),
    referenceVideos: asStrings(params?.referenceVideos),
  };
}

export interface ProviderSubmitResult {
  providerJobId: string;
}

export interface ProviderAsset {
  url: string;
  posterUrl?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  durationSec?: number;
  metadata?: Record<string, unknown>;
}

export type ProviderPollResult =
  | { status: "processing" }
  | { status: "succeeded"; asset: ProviderAsset }
  | { status: "failed"; error: string };

export interface AIProvider {
  submit(req: GenerationRequest): Promise<ProviderSubmitResult>;
  poll(req: GenerationRequest, providerJobId: string): Promise<ProviderPollResult>;
}

export function aspectRatioSize(
  aspectRatio: string,
  tier: "1K" | "2K" | "4K" = "1K",
): { width: number; height: number } {
  const longEdge = tier === "4K" ? 4096 : tier === "2K" ? 2048 : 1024;
  const [w, h] = aspectRatio.split(":").map((n) => Number(n) || 1);
  if (w >= h) {
    return { width: longEdge, height: Math.round((longEdge * h) / w) };
  }
  return { width: Math.round((longEdge * w) / h), height: longEdge };
}
