import "server-only";
import { env, hasKey } from "@/lib/env";
import { savePublicFile } from "@/lib/storage";
import type {
  AIProvider,
  GenerationRequest,
  ProviderPollResult,
  ProviderSubmitResult,
} from "./types";
import { aspectRatioSize } from "./types";

/**
 * Real provider adapters.
 *
 * The request/response shapes below are best-effort implementations of each
 * vendor's API. Every key is a placeholder in `.env` during development, so
 * these only run when real credentials are supplied AND `AI_MOCK_MODE=false`.
 * Adjust paths/fields to match the exact contract you are provisioned with.
 */

export class ProviderNotConfiguredError extends Error {}

function assertKey(key: string, label: string) {
  if (!hasKey(key)) {
    throw new ProviderNotConfiguredError(
      `${label} is not configured. Set its API key in .env or keep AI_MOCK_MODE=true.`,
    );
  }
}

async function requestJson(
  url: string,
  init: RequestInit,
  label: string,
): Promise<any> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${label} request failed (${res.status}): ${text.slice(0, 400)}`);
  }
  return res.json();
}

function resolveSize(req: GenerationRequest) {
  const tier = String(req.params.resolution ?? "1K");
  return aspectRatioSize(
    String(req.params.aspectRatio ?? "1:1"),
    tier === "4K" ? "4K" : tier === "2K" ? "2K" : "1K",
  );
}

async function saveBase64(id: string, base64: string, mime = "image/png"): Promise<string> {
  const ext = mime.includes("jpeg") ? "jpg" : mime.includes("webp") ? "webp" : "png";
  return savePublicFile("generated", `${id}.${ext}`, Buffer.from(base64, "base64"));
}

/* -------------------------------------------------------------------------- */
/*  ByteDance / Volcengine Ark — SeeDance (video) & Seedream (image)          */
/* -------------------------------------------------------------------------- */

export const volcengineVideo: AIProvider = {
  async submit(req) {
    assertKey(env.seedance.apiKey, "VOLCENGINE_API_KEY");
    const data = await requestJson(
      `${env.seedance.baseUrl}/contents/generations/tasks`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.seedance.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.seedance.modelId,
          content: [{ type: "text", text: req.prompt }],
          parameters: {
            aspect_ratio: req.params.aspectRatio,
            duration: req.params.duration,
            resolution: req.params.resolution,
          },
        }),
      },
      "SeeDance",
    );
    return { providerJobId: String(data.id ?? data.task_id) };
  },
  async poll(_req, providerJobId) {
    const data = await requestJson(
      `${env.seedance.baseUrl}/contents/generations/tasks/${providerJobId}`,
      {
        headers: { Authorization: `Bearer ${env.seedance.apiKey}` },
      },
      "SeeDance",
    );
    const status = String(data.status ?? "").toLowerCase();
    if (["queued", "running", "processing", "pending"].includes(status)) {
      return { status: "processing" };
    }
    if (["failed", "error", "cancelled"].includes(status)) {
      return { status: "failed", error: data.error?.message ?? "Generation failed" };
    }
    const url = data.content?.video_url ?? data.result?.video_url ?? data.output?.url;
    if (!url) return { status: "processing" };
    return {
      status: "succeeded",
      asset: { url, mimeType: "video/mp4", metadata: { provider: "volcengine" } },
    };
  },
};

export const seedreamImage: AIProvider = {
  async submit() {
    assertKey(env.seedance.apiKey, "VOLCENGINE_API_KEY");
    return { providerJobId: "sync" };
  },
  async poll(req) {
    assertKey(env.seedance.apiKey, "VOLCENGINE_API_KEY");
    if (!hasKey(env.seedance.apiKey)) return { status: "processing" };
    const size = resolveSize(req);
    const data = await requestJson(
      `${env.seedance.baseUrl}/images/generations`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.seedance.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.seedance.imageModelId,
          prompt: req.prompt,
          size: `${size.width}x${size.height}`,
          response_format: "b64_json",
          watermark: false,
        }),
      },
      "Seedream",
    );
    const item = data.data?.[0] ?? data.images?.[0] ?? {};
    const url = item.b64_json
      ? await saveBase64(req.id, item.b64_json)
      : (item.url ?? data.url);
    if (!url) return { status: "processing" };
    return {
      status: "succeeded",
      asset: {
        url,
        mimeType: "image/png",
        width: size.width,
        height: size.height,
        metadata: { provider: "volcengine" },
      },
    };
  },
};

/* -------------------------------------------------------------------------- */
/*  Sand AI — Magi-2 (video)                                                  */
/* -------------------------------------------------------------------------- */

export const magiVideo: AIProvider = {
  async submit(req) {
    assertKey(env.magi.apiKey, "MAGI_API_KEY");
    const data = await requestJson(
      `${env.magi.baseUrl}/videos`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.magi.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.magi.modelId,
          prompt: req.prompt,
          negative_prompt: req.negativePrompt ?? undefined,
          aspect_ratio: req.params.aspectRatio,
          duration: req.params.duration,
        }),
      },
      "Magi",
    );
    return { providerJobId: String(data.id ?? data.task_id) };
  },
  async poll(_req, providerJobId) {
    const data = await requestJson(
      `${env.magi.baseUrl}/videos/${providerJobId}`,
      { headers: { Authorization: `Bearer ${env.magi.apiKey}` } },
      "Magi",
    );
    const status = String(data.status ?? "").toLowerCase();
    if (["queued", "running", "processing", "pending"].includes(status)) {
      return { status: "processing" };
    }
    if (["failed", "error"].includes(status)) {
      return { status: "failed", error: data.error ?? "Generation failed" };
    }
    const url = data.video_url ?? data.result?.url ?? data.output?.url;
    if (!url) return { status: "processing" };
    return {
      status: "succeeded",
      asset: { url, mimeType: "video/mp4", metadata: { provider: "magi" } },
    };
  },
};

/* -------------------------------------------------------------------------- */
/*  MiniMax — Hailuo H3 (video)                                               */
/* -------------------------------------------------------------------------- */

export const minimaxVideo: AIProvider = {
  async submit(req) {
    assertKey(env.minimax.apiKey, "MINIMAX_API_KEY");
    const data = await requestJson(
      `${env.minimax.baseUrl}/video_generation`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.minimax.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.minimax.modelId,
          prompt: req.prompt,
          duration: Number(req.params.duration ?? 6),
          resolution: req.params.resolution,
        }),
      },
      "Minimax",
    );
    const jobId = data.task_id ?? data.data?.task_id ?? data.id;
    return { providerJobId: String(jobId) };
  },
  async poll(_req, providerJobId) {
    const data = await requestJson(
      `${env.minimax.baseUrl}/query/video_generation?task_id=${encodeURIComponent(providerJobId)}`,
      { headers: { Authorization: `Bearer ${env.minimax.apiKey}` } },
      "Minimax",
    );
    const status = String(data.status ?? data.data?.status ?? "").toLowerCase();
    if (["queueing", "processing", "running", "pending", "preparing"].includes(status)) {
      return { status: "processing" };
    }
    if (["failed", "error"].includes(status)) {
      return { status: "failed", error: data.error ?? "Generation failed" };
    }
    const url = data.file_url ?? data.data?.file_url ?? data.video_url;
    if (!url) return { status: "processing" };
    return {
      status: "succeeded",
      asset: { url, mimeType: "video/mp4", metadata: { provider: "minimax" } },
    };
  },
};

/* -------------------------------------------------------------------------- */
/*  Google — NanoBanana (image)                                               */
/* -------------------------------------------------------------------------- */

export const nanobananaImage: AIProvider = {
  async submit() {
    assertKey(env.nanobanana.apiKey, "NANOBANANA_API_KEY");
    return { providerJobId: "sync" };
  },
  async poll(req) {
    assertKey(env.nanobanana.apiKey, "NANOBANANA_API_KEY");
    const size = resolveSize(req);
    const data = await requestJson(
      `${env.nanobanana.baseUrl}/models/${env.nanobanana.modelId}:generateContent?key=${env.nanobanana.apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: req.prompt }] }],
          generationConfig: { responseModalities: ["IMAGE"] },
        }),
      },
      "NanoBanana",
    );
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const inline = parts.find((p: any) => p.inlineData?.data);
    if (!inline) return { status: "processing" };
    const mime = inline.inlineData.mimeType ?? "image/png";
    const url = await saveBase64(req.id, inline.inlineData.data, mime);
    return {
      status: "succeeded",
      asset: {
        url,
        mimeType: mime,
        width: size.width,
        height: size.height,
        metadata: { provider: "google" },
      },
    };
  },
};

/* -------------------------------------------------------------------------- */
/*  OpenAI — GPT Image 2 (image)                                              */
/* -------------------------------------------------------------------------- */

export const gptImage: AIProvider = {
  async submit() {
    assertKey(env.openai.apiKey, "OPENAI_API_KEY");
    return { providerJobId: "sync" };
  },
  async poll(req) {
    assertKey(env.openai.apiKey, "OPENAI_API_KEY");
    const size = resolveSize(req);
    const normalized = `${size.width >= size.height ? "1536x1024" : "1024x1536"}`;
    const data = await requestJson(
      `${env.openai.baseUrl}/images/generations`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.openai.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.openai.modelId,
          prompt: req.prompt,
          size: req.params.aspectRatio === "1:1" ? "1024x1024" : normalized,
          n: 1,
        }),
      },
      "GPT Image",
    );
    const item = data.data?.[0] ?? {};
    const url = item.b64_json ? await saveBase64(req.id, item.b64_json) : item.url;
    if (!url) return { status: "processing" };
    return {
      status: "succeeded",
      asset: {
        url,
        mimeType: "image/png",
        width: size.width,
        height: size.height,
        metadata: { provider: "openai" },
      },
    };
  },
};
