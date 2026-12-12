import "server-only";
import { env, hasKey } from "@/lib/env";
import type { AIProvider } from "./types";
import { ProviderNotConfiguredError, ProviderRequestError } from "./types";
import { metasoModelIdFor } from "./routing";

/**
 * Metaso (秘塔) unified video gateway.
 *
 * Docs: https://metaso.cn/minimax-h3/api-docs/llms.txt
 * One API key serves MiniMax-H3, HappyWan and Seedance 2.5 through the same
 * create/poll endpoints.
 */

const RESOLUTIONS: Record<string, string[]> = {
  "MiniMax-H3": ["480p", "512p", "768P", "1080p", "2K"],
  happywan: ["480p", "720p", "1080p"],
  "seedance-2.5": ["480p", "720p", "1080p"],
};

const DEFAULT_RESOLUTION: Record<string, string> = {
  "MiniMax-H3": "768P",
  happywan: "720p",
  "seedance-2.5": "720p",
};

const DURATION_RANGE: Record<string, [number, number]> = {
  "MiniMax-H3": [4, 30],
  happywan: [2, 45],
  "seedance-2.5": [4, 30],
};

const IMAGE_LIMIT: Record<string, number> = {
  "MiniMax-H3": 9,
  happywan: 50,
  "seedance-2.5": 30,
};

const VIDEO_LIMIT: Record<string, number> = {
  "MiniMax-H3": 3,
  happywan: 10,
  "seedance-2.5": 10,
};

interface MetasoTask {
  status?: unknown;
  content?: { url?: unknown };
  error?: { code?: unknown; message?: unknown };
  usage?: { output_seconds?: unknown };
}

function apiErrorMessage(data: unknown): string | undefined {
  if (!data || typeof data !== "object" || !("error" in data)) return undefined;
  const error = (data as { error?: unknown }).error;
  if (!error || typeof error !== "object" || !("message" in error)) return undefined;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && message.length > 0 ? message : undefined;
}

async function metasoFetch<T>(
  path: string,
  init: { method?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<T | null> {
  if (!hasKey(env.metaso.apiKey)) {
    throw new ProviderNotConfiguredError(
      "METASO_API_KEY is not configured. Set it in .env or switch AI_VIDEO_PROVIDER=native.",
    );
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${env.metaso.apiKey}`,
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...init.headers,
  };

  const response = await fetch(`${env.metaso.baseUrl}${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body,
    signal: AbortSignal.timeout(60_000),
  });

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON error body */
  }

  if (!response.ok) {
    const message =
      apiErrorMessage(data) || text.slice(0, 400) || response.statusText || "Unknown error";
    const retryAfter = response.headers.get("retry-after");
    const retryAfterSeconds =
      retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined;
    throw new ProviderRequestError(
      `Metaso request failed (${response.status}): ${message}`,
      { status: response.status, retryAfterSeconds },
    );
  }

  return data as T | null;
}

function absoluteUrl(url: string): string {
  if (/^https?:\/\//i.test(url) || url.startsWith("data:") || url.startsWith("mm_file://")) {
    return url;
  }
  if (url.startsWith("/")) return `${env.appUrl.replace(/\/$/, "")}${url}`;
  return url;
}

function normalizeResolution(model: string, value: unknown): string {
  const allowed = RESOLUTIONS[model] ?? [];
  const requested = typeof value === "string" ? value : "";
  const match = allowed.find((item) => item.toLowerCase() === requested.toLowerCase());
  return match ?? DEFAULT_RESOLUTION[model] ?? allowed[0];
}

function clampDuration(model: string, value: unknown): number {
  const [min, max] = DURATION_RANGE[model] ?? [1, 60];
  const seconds = Math.round(Number(value));
  if (!Number.isFinite(seconds)) return min;
  return Math.min(max, Math.max(min, seconds));
}

export const metasoVideo: AIProvider = {
  async submit(req) {
    const model = metasoModelIdFor(req.model);
    if (!model) {
      throw new Error(`Metaso does not support model "${req.model}"`);
    }

    const content: Record<string, unknown>[] = [{ type: "text", text: req.prompt }];

    for (const url of (req.referenceImages ?? []).slice(0, IMAGE_LIMIT[model] ?? 9)) {
      content.push({
        type: "image_url",
        image_url: { url: absoluteUrl(url) },
        role: "reference_image",
      });
    }
    for (const url of (req.referenceVideos ?? []).slice(0, VIDEO_LIMIT[model] ?? 3)) {
      content.push({
        type: "video_url",
        video_url: { url: absoluteUrl(url) },
        role: "reference_video",
      });
    }

    const body: Record<string, unknown> = {
      model,
      content,
      resolution: normalizeResolution(model, req.params.resolution),
      duration: clampDuration(model, req.params.duration),
      ratio: String(req.params.aspectRatio ?? "16:9"),
      aigc_watermark: false,
    };

    // HappyWan exposes a seed; H3 and Seedance do not accept one.
    if (model === "happywan" && typeof req.params.seed === "number") {
      body.model_parameters = { seed: req.params.seed };
    }

    const data = await metasoFetch<{ task_id?: unknown }>("/api/minimax/v2/video_generation", {
      method: "POST",
      headers: { "Idempotency-Key": req.id },
      body: JSON.stringify(body),
    });

    if (typeof data?.task_id !== "string" || data.task_id.length === 0) {
      throw new Error("Metaso video submit did not return a task_id");
    }
    return { providerJobId: data.task_id };
  },

  async poll(req, providerJobId) {
    const model = metasoModelIdFor(req.model) ?? req.model;

    let data: { task?: MetasoTask } | null;
    try {
      data = await metasoFetch<{ task?: MetasoTask }>(
        `/api/minimax/v2/query/video_generation/${encodeURIComponent(providerJobId)}`,
      );
    } catch (error) {
      // A missing task is terminal; do not leave the generation processing forever.
      if (error instanceof ProviderRequestError && error.status === 404) {
        return { status: "failed", error: "Metaso task not found or expired" };
      }
      throw error;
    }

    const task = data?.task ?? {};
    const status = typeof task.status === "string" ? task.status.toLowerCase() : "";

    if (["queued", "running", "processing", "pending"].includes(status)) {
      return { status: "processing" };
    }

    if (status === "succeeded") {
      const url = task.content?.url;
      if (typeof url !== "string" || url.length === 0) {
        return { status: "failed", error: "Metaso returned no video URL" };
      }
      const rawDuration = Number(task.usage?.output_seconds ?? req.params.duration);
      return {
        status: "succeeded",
        asset: {
          url,
          mimeType: "video/mp4",
          durationSec: Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : undefined,
          metadata: {
            provider: "metaso",
            remoteModel: model,
            taskId: providerJobId,
            // The URL is time-signed; mirror it into own storage for durability.
            ephemeralUrl: true,
          },
        },
      };
    }

    if (["failed", "cancelled", "canceled"].includes(status)) {
      const detail = [task.error?.code, task.error?.message]
        .filter((value): value is string => typeof value === "string" && value.length > 0)
        .join(": ");
      return {
        status: "failed",
        error: detail || (status === "failed" ? "Generation failed" : "Generation cancelled"),
      };
    }

    console.warn(`[metaso] unknown task status "${status}" for ${providerJobId}`);
    return { status: "processing" };
  },
};
