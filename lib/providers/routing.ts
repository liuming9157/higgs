import "server-only";
import { env } from "@/lib/env";
import { getModel } from "@/lib/models";

export type ProviderRoute = "mock" | "native" | "metaso";

/**
 * Catalog model id → Metaso model id. Only these models can be served by the
 * Metaso gateway; everything else stays on its original vendor.
 */
export const METASO_VIDEO_MODEL_IDS: Record<string, string> = {
  "seedance-2.5": "seedance-2.5",
  "minimax-h3": "MiniMax-H3",
  "happywan-video": "happywan",
};

export function metasoModelIdFor(modelId: string): string | undefined {
  return METASO_VIDEO_MODEL_IDS[modelId];
}

/**
 * Resolve where a *new* generation should be submitted.
 *
 * Order: mock mode → per-model native override → per-model metaso override →
 * global switch → capability fallback.
 */
export function resolveProvider(modelId: string): ProviderRoute {
  if (env.aiMockMode) return "mock";

  if (getModel(modelId)?.kind !== "video") return "native";

  if (env.aiVideoNativeModels.includes(modelId)) return "native";

  if (env.aiVideoMetasoModels.includes(modelId)) {
    if (!metasoModelIdFor(modelId)) {
      throw new Error(
        `AI_VIDEO_METASO_MODELS lists "${modelId}", but Metaso does not support this model.`,
      );
    }
    return "metaso";
  }

  if (env.aiVideoProvider === "native") return "native";

  return metasoModelIdFor(modelId) ? "metaso" : "native";
}

/**
 * Route used when polling an existing generation. New rows persist their route
 * in `params.provider`; older rows predate the switch and were always mock or
 * native, so never fall back to the new default.
 */
export function routeForStoredGeneration(
  stored: unknown,
  providerJobId: string,
): ProviderRoute {
  if (stored === "mock" || stored === "native" || stored === "metaso") {
    return stored;
  }
  return providerJobId.startsWith("mock:") ? "mock" : "native";
}
