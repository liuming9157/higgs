import "server-only";
import { mockProvider } from "./mock";
import { metasoVideo } from "./metaso";
import { metasoModelIdFor, resolveProvider, type ProviderRoute } from "./routing";
import {
  agnesImage,
  agnesVideo,
  gptImage,
  happywanImage,
  happywanVideo,
  magiVideo,
  minimaxVideo,
  nanobananaImage,
  seedreamImage,
  volcengineVideo,
} from "./real";
import type {
  AIProvider,
  GenerationRequest,
  ProviderPollResult,
  ProviderSubmitResult,
} from "./types";
import { ProviderConfigError } from "./types";

const REAL_PROVIDERS: Record<string, AIProvider> = {
  "seedance-2.5": volcengineVideo,
  seedream: seedreamImage,
  "magi-2": magiVideo,
  "minimax-h3": minimaxVideo,
  nanobanana: nanobananaImage,
  "gpt-image-2": gptImage,
  "agnes-video": agnesVideo,
  "agnes-image": agnesImage,
  "happywan-video": happywanVideo,
  "happywan-image": happywanImage,
};

export function getProvider(modelId: string, route?: ProviderRoute): AIProvider {
  // Explicit routes come from persisted generations; a new submission resolves
  // mock/native/metaso from the environment.
  const chosen = route ?? resolveProvider(modelId);

  if (chosen === "mock") return mockProvider;

  if (chosen === "metaso") {
    if (!metasoModelIdFor(modelId)) {
      throw new ProviderConfigError(
        `Metaso does not support model "${modelId}". Switch AI_VIDEO_PROVIDER or the per-model override to native.`,
      );
    }
    return metasoVideo;
  }

  const provider = REAL_PROVIDERS[modelId];
  if (!provider) {
    throw new ProviderConfigError(`No provider configured for model "${modelId}"`);
  }
  return provider;
}

export function submitGeneration(
  req: GenerationRequest,
  route?: ProviderRoute,
): Promise<ProviderSubmitResult> {
  return getProvider(req.model, route).submit(req);
}

export function pollGeneration(
  req: GenerationRequest,
  providerJobId: string,
  route?: ProviderRoute,
): Promise<ProviderPollResult> {
  return getProvider(req.model, route).poll(req, providerJobId);
}

export type { AIProvider, GenerationRequest, ProviderPollResult, ProviderSubmitResult, ProviderRoute };
export {
  ProviderConfigError,
  ProviderNotConfiguredError,
  ProviderRequestError,
  SYNC_JOB_ID,
} from "./types";
