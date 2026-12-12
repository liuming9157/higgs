import "server-only";
import { env } from "@/lib/env";
import { mockProvider } from "./mock";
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

export function getProvider(modelId: string): AIProvider {
  // Mock mode keeps the whole product functional with placeholder keys.
  if (env.aiMockMode) return mockProvider;
  const provider = REAL_PROVIDERS[modelId];
  if (!provider) {
    throw new Error(`No provider configured for model "${modelId}"`);
  }
  return provider;
}

export function submitGeneration(req: GenerationRequest): Promise<ProviderSubmitResult> {
  return getProvider(req.model).submit(req);
}

export function pollGeneration(
  req: GenerationRequest,
  providerJobId: string,
): Promise<ProviderPollResult> {
  return getProvider(req.model).poll(req, providerJobId);
}

export type { AIProvider, GenerationRequest, ProviderPollResult, ProviderSubmitResult };
export { ProviderNotConfiguredError } from "./real";
