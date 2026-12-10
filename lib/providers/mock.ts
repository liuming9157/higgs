import "server-only";
import { driverFromParams, savePublicFile } from "@/lib/storage";
import type {
  AIProvider,
  GenerationRequest,
  ProviderPollResult,
  ProviderSubmitResult,
} from "./types";
import { aspectRatioSize } from "./types";

/**
 * Mock provider used while `AI_MOCK_MODE=true`. It produces deterministic,
 * locally generated artwork (SVG) so the whole product — studio, polling,
 * asset library and infinite canvas — works without any third-party keys.
 *
 * The job id encodes the readiness timestamp + seed, so polling works even in
 * a stateless/serverless deployment.
 */

const SAMPLE_VIDEOS = [
  "https://storage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
  "https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
  "https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
  "https://storage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapLines(text: string, perLine: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if ((current + " " + word).trim().length > perLine) {
      if (current) lines.push(current.trim());
      current = word;
      if (lines.length === maxLines - 1) break;
    } else {
      current = `${current} ${word}`;
    }
  }
  if (current && lines.length < maxLines) lines.push(current.trim());
  return lines;
}

function buildSvg(seed: number, prompt: string, model: string, kind: string) {
  const hue = seed % 360;
  const hue2 = (hue + 50) % 360;
  const hue3 = (hue + 190) % 360;
  const lines = wrapLines(prompt || "Untitled concept", 34, 4);
  const label = escapeXml(model);
  const tag = kind === "video" ? "VIDEO" : "IMAGE";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue}, 80%, 22%)"/>
      <stop offset="55%" stop-color="hsl(${hue2}, 85%, 45%)"/>
      <stop offset="100%" stop-color="hsl(${hue3}, 85%, 30%)"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="35%" r="65%">
      <stop offset="0%" stop-color="hsl(${hue2}, 100%, 70%)" stop-opacity="0.75"/>
      <stop offset="100%" stop-color="hsl(${hue2}, 100%, 70%)" stop-opacity="0"/>
    </radialGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="42"/></filter>
  </defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
  <circle cx="${200 + (seed % 400)}" cy="${240 + (seed % 300)}" r="260" fill="url(#glow)" filter="url(#blur)"/>
  <g opacity="0.5" stroke="white" stroke-opacity="0.15" fill="none">
    <circle cx="512" cy="470" r="300"/>
    <circle cx="512" cy="470" r="220"/>
    <circle cx="512" cy="470" r="140"/>
  </g>
  <rect x="64" y="64" width="120" height="34" rx="17" fill="rgba(0,0,0,0.35)"/>
  <text x="124" y="87" font-family="ui-sans-serif,system-ui,sans-serif" font-size="15" font-weight="700" fill="white" text-anchor="middle" letter-spacing="2">${tag}</text>
  <g font-family="ui-sans-serif,system-ui,sans-serif" fill="white">
    ${lines
      .map(
        (line, i) =>
          `<text x="64" y="${700 + i * 46}" font-size="34" font-weight="600" fill-opacity="${1 - i * 0.12}">${escapeXml(line)}</text>`,
      )
      .join("\n    ")}
    <text x="64" y="930" font-size="20" fill="white" fill-opacity="0.7">${label}</text>
  </g>
</svg>`;
}

export const mockProvider: AIProvider = {
  async submit(req: GenerationRequest): Promise<ProviderSubmitResult> {
    const seed = hashString(req.id + req.prompt);
    const readyAt = Date.now() + 4500;
    return { providerJobId: `mock:${readyAt}:${seed}:${req.kind}` };
  },

  async poll(req: GenerationRequest, providerJobId: string): Promise<ProviderPollResult> {
    const [prefix, readyAtRaw, seedRaw, kindRaw] = providerJobId.split(":");
    if (prefix !== "mock") {
      return { status: "failed", error: "Invalid mock job id" };
    }
    const readyAt = Number(readyAtRaw);
    if (Number.isFinite(readyAt) && Date.now() < readyAt) {
      return { status: "processing" };
    }

    const seed = Number(seedRaw) || hashString(req.id);
    const kind = (kindRaw as "image" | "video") || req.kind;
    const tier = String(req.params.resolution ?? "1K") as "1K" | "2K" | "4K";
    const aspectRatio = String(req.params.aspectRatio ?? "1:1");
    const size = aspectRatioSize(aspectRatio, tier === "4K" ? "4K" : tier === "2K" ? "2K" : "1K");

    const svg = buildSvg(seed, req.prompt, req.model, kind);
    const posterUrl = await savePublicFile("generated", `${req.id}.svg`, svg, {
      driver: driverFromParams(req.params),
      contentType: "image/svg+xml",
    });

    if (kind === "video") {
      const duration = Number(req.params.duration ?? 5) || 5;
      const url = SAMPLE_VIDEOS[seed % SAMPLE_VIDEOS.length];
      return {
        status: "succeeded",
        asset: {
          url,
          posterUrl,
          mimeType: "video/mp4",
          width: size.width,
          height: size.height,
          durationSec: duration,
          metadata: { mock: true, aspectRatio, resolution: tier },
        },
      };
    }

    return {
      status: "succeeded",
      asset: {
        url: posterUrl,
        mimeType: "image/svg+xml",
        width: size.width,
        height: size.height,
        metadata: { mock: true, aspectRatio, resolution: tier },
      },
    };
  },
};
