import "server-only";
import { env, hasKey } from "@/lib/env";
import { driverFromParams, savePublicFile } from "@/lib/storage";
import type { AIProvider, GenerationRequest } from "./types";
import {
  aspectRatioSize,
  ProviderNotConfiguredError,
  ProviderRequestError,
  SYNC_JOB_ID,
} from "./types";

/**
 * Real provider adapters.
 *
 * The request/response shapes below are best-effort implementations of each
 * vendor's API. Every key is a placeholder in `.env` during development, so
 * these only run when real credentials are supplied AND `AI_MOCK_MODE=false`.
 * Adjust paths/fields to match the exact contract you are provisioned with.
 */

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
  // Provider responses are vendor-specific; each adapter narrows what it needs.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): Promise<any> {
  const res = await fetch(url, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const retryAfter = res.headers.get("retry-after");
    const retryAfterSeconds =
      retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined;
    throw new ProviderRequestError(
      `${label} request failed (${res.status}): ${text.slice(0, 400)}`,
      { status: res.status, retryAfterSeconds },
    );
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

async function saveBase64(
  id: string,
  base64: string,
  mime = "image/png",
  driver?: ReturnType<typeof driverFromParams>,
): Promise<string> {
  const ext = mime.includes("jpeg") ? "jpg" : mime.includes("webp") ? "webp" : "png";
  return savePublicFile("generated", `${id}.${ext}`, Buffer.from(base64, "base64"), {
    driver,
    contentType: mime,
  });
}

/* -------------------------------------------------------------------------- */
/*  ByteDance / Volcengine Ark — SeeDance (video) & Seedream (image)          */
/* -------------------------------------------------------------------------- */

export const volcengineVideo: AIProvider = {
  async submit(req) {
    assertKey(env.seedance.apiKey, "VOLCENGINE_API_KEY");
    const content: Record<string, unknown>[] = [{ type: "text", text: req.prompt }];
    for (const url of req.referenceImages ?? []) {
      content.push({ type: "image_url", image_url: { url } });
    }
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
          content,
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
    return { providerJobId: SYNC_JOB_ID };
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
          ...(req.referenceImages?.length ? { image: req.referenceImages } : {}),
        }),
      },
      "Seedream",
    );
    const item = data.data?.[0] ?? data.images?.[0] ?? {};
    const url = item.b64_json
      ? await saveBase64(req.id, item.b64_json, "image/png", driverFromParams(req.params))
      : (item.url ?? data.url);
    if (!url) return { status: "failed", error: "Seedream returned no image" };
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
          ...(req.referenceImages?.length ? { images: req.referenceImages } : {}),
          ...(req.referenceVideos?.length ? { video_url: req.referenceVideos[0] } : {}),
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
          ...(req.referenceImages?.length ? { first_frame_image: req.referenceImages[0] } : {}),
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
    return { providerJobId: SYNC_JOB_ID };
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
          contents: [
            {
              parts: [
                { text: req.prompt },
                ...(req.referenceImages ?? []).map((url) => ({ fileData: { fileUri: url } })),
              ],
            },
          ],
          generationConfig: { responseModalities: ["IMAGE"] },
        }),
      },
      "NanoBanana",
    );
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const inline = parts.find(
      (p: { inlineData?: { data?: string; mimeType?: string } }) => p.inlineData?.data,
    );
    if (!inline?.inlineData?.data) {
      return { status: "failed", error: "NanoBanana returned no image" };
    }
    const mime = inline.inlineData.mimeType ?? "image/png";
    const url = await saveBase64(req.id, inline.inlineData.data, mime, driverFromParams(req.params));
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
    return { providerJobId: SYNC_JOB_ID };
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
    const url = item.b64_json
      ? await saveBase64(req.id, item.b64_json, "image/png", driverFromParams(req.params))
      : item.url;
    if (!url) return { status: "failed", error: "GPT Image returned no image" };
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

/* -------------------------------------------------------------------------- */
/*  Agnes AI — Image & Video                                                  */
/*  Docs: https://platform.agnes-ai.cn                                        */
/*  POST /v1/images/generations -> { data: [{ url | b64_json }] }             */
/*  POST /v1/videos -> { video_id | task_id | id }                            */
/*  GET  /v1/videos/{id} -> { status, metadata: { url } }                     */
/* -------------------------------------------------------------------------- */

function agnesHeaders() {
  return {
    Authorization: `Bearer ${env.agnes.apiKey}`,
    "Content-Type": "application/json",
  };
}

/** Agnes image sizes: 1024x1024, 1024x768, 768x1024, 1280x720, 720x1280. */
function agnesImageSize(req: GenerationRequest): string {
  const ratio = String(req.params.aspectRatio ?? "1:1");
  const map: Record<string, string> = {
    "1:1": "1024x1024",
    "4:3": "1024x768",
    "3:4": "768x1024",
    "16:9": "1280x720",
    "9:16": "720x1280",
    "3:2": "1024x768",
    "2:3": "768x1024",
  };
  return map[ratio] ?? "1024x1024";
}

function agnesVideoSize(req: GenerationRequest): string {
  const raw = String(req.params.resolution ?? "720P").toUpperCase();
  return raw === "1080P" ? "1080P" : "720P";
}

export const agnesImage: AIProvider = {
  async submit() {
    assertKey(env.agnes.apiKey, "AGNES_API_KEY");
    return { providerJobId: SYNC_JOB_ID };
  },
  async poll(req) {
    assertKey(env.agnes.apiKey, "AGNES_API_KEY");
    const size = agnesImageSize(req);
    const extraBody: Record<string, unknown> = { response_format: "url" };
    if (req.referenceImages?.length) extraBody.image = req.referenceImages;

    const body: Record<string, unknown> = {
      model: env.agnes.imageModelId,
      prompt: req.prompt,
      size,
      n: 1,
      extra_body: extraBody,
    };
    if (req.negativePrompt) body.negative_prompt = req.negativePrompt;
    if (typeof req.params.seed === "number") body.seed = req.params.seed;

    const data = await requestJson(
      `${env.agnes.baseUrl}/images/generations`,
      { method: "POST", headers: agnesHeaders(), body: JSON.stringify(body) },
      "Agnes Image",
    );

    const item = data.data?.[0] ?? data.images?.[0] ?? {};
    let url: string | undefined = item.url ?? data.url;
    if (!url && item.b64_json) {
      url = await saveBase64(req.id, item.b64_json, "image/png", driverFromParams(req.params));
    }
    if (!url) return { status: "failed", error: "Agnes Image returned no image" };

    const [width, height] = size.split("x").map(Number);
    return {
      status: "succeeded",
      asset: {
        url,
        mimeType: "image/png",
        width,
        height,
        metadata: { provider: "agnes", model: env.agnes.imageModelId },
      },
    };
  },
};

export const agnesVideo: AIProvider = {
  async submit(req) {
    assertKey(env.agnes.apiKey, "AGNES_API_KEY");
    const mode =
      req.referenceVideos?.length || req.referenceImages?.length ? "reference" : "text";

    const body: Record<string, unknown> = {
      model: env.agnes.videoModelId,
      prompt: req.prompt,
      mode,
      seconds: String(req.params.duration ?? 5),
      size: agnesVideoSize(req),
      aspect_ratio: req.params.aspectRatio,
    };
    if (req.referenceImages?.length) body.images = req.referenceImages;
    if (req.referenceVideos?.length) body.video_url = req.referenceVideos[0];
    if (req.negativePrompt) body.negative_prompt = req.negativePrompt;
    if (typeof req.params.seed === "number") body.seed = req.params.seed;

    const data = await requestJson(
      `${env.agnes.baseUrl}/videos`,
      { method: "POST", headers: agnesHeaders(), body: JSON.stringify(body) },
      "Agnes Video",
    );
    const id = data.video_id ?? data.task_id ?? data.id;
    if (!id) throw new Error("Agnes video submit did not return a task id");
    return { providerJobId: String(id) };
  },
  async poll(req, providerJobId) {
    assertKey(env.agnes.apiKey, "AGNES_API_KEY");
    const data = await requestJson(
      `${env.agnes.baseUrl}/videos/${encodeURIComponent(providerJobId)}`,
      { headers: agnesHeaders() },
      "Agnes Video",
    );
    const status = String(data.status ?? "").toLowerCase();
    if (["queued", "running", "processing", "pending", "in_progress", "preparing"].includes(status)) {
      return { status: "processing" };
    }
    if (["failed", "error", "cancelled"].includes(status)) {
      const detail = typeof data.error === "string" ? data.error : data.error?.message;
      return { status: "failed", error: detail ?? "Generation failed" };
    }
    const url = data.metadata?.url ?? data.url ?? data.video_url ?? data.data?.url;
    if (!url) return { status: "processing" };

    const size = resolveSize(req);
    const duration = Number(req.params.duration ?? 5) || 5;
    return {
      status: "succeeded",
      asset: {
        url,
        mimeType: "video/mp4",
        width: size.width,
        height: size.height,
        durationSec: duration,
        metadata: { provider: "agnes", model: env.agnes.videoModelId },
      },
    };
  },
};

/* -------------------------------------------------------------------------- */
/*  Alibaba Cloud DashScope (Model Studio) — HappyWan image & video           */
/*  Docs: https://help.aliyun.com/zh/model-studio/                             */
/*  Both surfaces use DashScope's asynchronous task API:                      */
/*    POST /services/aigc/text2image/image-synthesis  (X-DashScope-Async)     */
/*    POST /services/aigc/video-generation/video-synthesis                    */
/*    GET  /tasks/{task_id}  ->  { output: { task_status, results|video_url }} */
/* -------------------------------------------------------------------------- */

function dashscopeAuthHeaders(): Record<string, string> {
  return { Authorization: `Bearer ${env.happywan.apiKey}` };
}

function dashscopeSubmitHeaders(): Record<string, string> {
  return {
    ...dashscopeAuthHeaders(),
    "Content-Type": "application/json",
    // DashScope async generation requires this header to return a task id.
    "X-DashScope-Async": "enable",
  };
}

/** DashScope image sizes use a `width*height` string. */
function dashscopeImageSize(req: GenerationRequest): string {
  const ratio = String(req.params.aspectRatio ?? "1:1");
  const map: Record<string, string> = {
    "1:1": "1024*1024",
    "4:3": "1152*864",
    "3:4": "864*1152",
    "16:9": "1280*720",
    "9:16": "720*1280",
    "3:2": "1248*832",
    "2:3": "832*1248",
  };
  return map[ratio] ?? "1024*1024";
}

function dashscopeVideoResolution(req: GenerationRequest): "720P" | "1080P" {
  return String(req.params.resolution ?? "720P").toUpperCase() === "1080P" ? "1080P" : "720P";
}

type DashscopeTask = {
  output?: {
    task_id?: string;
    task_status?: string;
    message?: string;
    results?: Array<{ url?: string }>;
    video_url?: string;
    result?: { url?: string; video_url?: string };
  };
  task_id?: string;
  task_status?: string;
};

function dashscopeTaskStatus(data: DashscopeTask): string {
  return String(data.output?.task_status ?? data.task_status ?? "").toUpperCase();
}

export const happywanImage: AIProvider = {
  async submit(req) {
    assertKey(env.happywan.apiKey, "HAPPYWAN_API_KEY (or DASHSCOPE_API_KEY)");
    const input: Record<string, unknown> = { prompt: req.prompt };
    if (req.negativePrompt) input.negative_prompt = req.negativePrompt;
    if (req.referenceImages?.length) input.ref_img = req.referenceImages[0];

    const data = (await requestJson(
      `${env.happywan.baseUrl}/services/aigc/text2image/image-synthesis`,
      {
        method: "POST",
        headers: dashscopeSubmitHeaders(),
        body: JSON.stringify({
          model: env.happywan.imageModelId,
          input,
          parameters: { size: dashscopeImageSize(req), n: 1 },
        }),
      },
      "HappyWan Image",
    )) as DashscopeTask;

    const taskId = data.output?.task_id ?? data.task_id;
    if (!taskId) throw new Error("HappyWan image submit did not return a task id");
    return { providerJobId: String(taskId) };
  },
  async poll(req, providerJobId) {
    assertKey(env.happywan.apiKey, "HAPPYWAN_API_KEY (or DASHSCOPE_API_KEY)");
    const data = (await requestJson(
      `${env.happywan.baseUrl}/tasks/${encodeURIComponent(providerJobId)}`,
      { headers: dashscopeAuthHeaders() },
      "HappyWan Image",
    )) as DashscopeTask;

    const status = dashscopeTaskStatus(data);
    if (["PENDING", "RUNNING", "SUSPENDED", "QUEUED"].includes(status)) {
      return { status: "processing" };
    }
    if (["FAILED", "CANCELED", "CANCELLED", "UNKNOWN"].includes(status)) {
      return { status: "failed", error: data.output?.message ?? "Generation failed" };
    }

    const url = data.output?.results?.[0]?.url ?? data.output?.result?.url;
    if (!url) return { status: "processing" };

    const [width, height] = dashscopeImageSize(req).split("*").map(Number);
    return {
      status: "succeeded",
      asset: {
        url,
        mimeType: "image/png",
        width,
        height,
        metadata: { provider: "happywan", model: env.happywan.imageModelId },
      },
    };
  },
};

export const happywanVideo: AIProvider = {
  async submit(req) {
    assertKey(env.happywan.apiKey, "HAPPYWAN_API_KEY (or DASHSCOPE_API_KEY)");
    const input: Record<string, unknown> = { prompt: req.prompt };
    if (req.negativePrompt) input.negative_prompt = req.negativePrompt;
    // Wan image-to-video takes a single source frame.
    if (req.referenceImages?.length) input.img_url = req.referenceImages[0];

    const data = (await requestJson(
      `${env.happywan.baseUrl}/services/aigc/video-generation/video-synthesis`,
      {
        method: "POST",
        headers: dashscopeSubmitHeaders(),
        body: JSON.stringify({
          model: env.happywan.videoModelId,
          input,
          parameters: {
            resolution: dashscopeVideoResolution(req),
            duration: Number(req.params.duration ?? 5) || 5,
            prompt_extend: true,
          },
        }),
      },
      "HappyWan Video",
    )) as DashscopeTask;

    const taskId = data.output?.task_id ?? data.task_id;
    if (!taskId) throw new Error("HappyWan video submit did not return a task id");
    return { providerJobId: String(taskId) };
  },
  async poll(req, providerJobId) {
    assertKey(env.happywan.apiKey, "HAPPYWAN_API_KEY (or DASHSCOPE_API_KEY)");
    const data = (await requestJson(
      `${env.happywan.baseUrl}/tasks/${encodeURIComponent(providerJobId)}`,
      { headers: dashscopeAuthHeaders() },
      "HappyWan Video",
    )) as DashscopeTask;

    const status = dashscopeTaskStatus(data);
    if (["PENDING", "RUNNING", "SUSPENDED", "QUEUED"].includes(status)) {
      return { status: "processing" };
    }
    if (["FAILED", "CANCELED", "CANCELLED", "UNKNOWN"].includes(status)) {
      return { status: "failed", error: data.output?.message ?? "Generation failed" };
    }

    const url =
      data.output?.video_url ??
      data.output?.result?.video_url ??
      data.output?.results?.[0]?.url ??
      data.output?.result?.url;
    if (!url) return { status: "processing" };

    const duration = Number(req.params.duration ?? 5) || 5;
    return {
      status: "succeeded",
      asset: {
        url,
        mimeType: "video/mp4",
        durationSec: duration,
        metadata: { provider: "happywan", model: env.happywan.videoModelId },
      },
    };
  },
};
