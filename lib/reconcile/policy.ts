import "server-only";
import type { ModelKind } from "@/lib/models";
import {
  ProviderConfigError,
  ProviderNotConfiguredError,
  ProviderRequestError,
  SYNC_JOB_ID,
} from "@/lib/providers/types";

export const RECONCILE_TOPIC = "generation-reconcile";
export const RECONCILE_MAX_DELIVERIES = 20;
export const RECONCILE_SYNC_LEASE_SECONDS = 240;
/** How long a queue consumer waits for `submit` to persist a job id. */
export const SUBMIT_GRACE_SECONDS = 5 * 60;

interface KindPolicy {
  /** Delay before the first queue delivery (gives browser polling a head start). */
  initialDelaySeconds: number;
  baseDelaySeconds: number;
  maxDelaySeconds: number;
  maxAgeSeconds: number;
}

export const RECONCILE_POLICY: Record<ModelKind, KindPolicy> = {
  image: {
    initialDelaySeconds: 30,
    baseDelaySeconds: 15,
    maxDelaySeconds: 300,
    maxAgeSeconds: 30 * 60,
  },
  video: {
    initialDelaySeconds: 60,
    baseDelaySeconds: 60,
    maxDelaySeconds: 900,
    maxAgeSeconds: 2 * 60 * 60,
  },
};

function jitter(seconds: number): number {
  const factor = 0.85 + Math.random() * 0.3;
  return Math.round(seconds * factor);
}

export function initialDelaySeconds(kind: ModelKind): number {
  return RECONCILE_POLICY[kind]?.initialDelaySeconds ?? RECONCILE_POLICY.video.initialDelaySeconds;
}

export function maxAgeSeconds(kind: ModelKind): number {
  return RECONCILE_POLICY[kind]?.maxAgeSeconds ?? RECONCILE_POLICY.video.maxAgeSeconds;
}

/** Exponential backoff for a still-processing generation. */
export function nextPollDelaySeconds(kind: ModelKind, attempt: number): number {
  const policy = RECONCILE_POLICY[kind] ?? RECONCILE_POLICY.video;
  const n = Number.isFinite(attempt) && attempt > 0 ? Math.floor(attempt) : 1;
  const base = Math.min(policy.maxDelaySeconds, policy.baseDelaySeconds * 2 ** Math.min(n - 1, 10));
  return Math.max(1, jitter(base));
}

/** Backoff for unexpected/transient consumer errors (not provider state). */
export function transientRetryDelaySeconds(attempt: number): number {
  const n = Number.isFinite(attempt) && attempt > 0 ? Math.floor(attempt) : 1;
  return Math.max(1, Math.min(900, jitter(30 * 2 ** Math.min(n - 1, 10))));
}

/** Never schedule past the generation deadline. */
export function deadlineDelaySeconds(
  kind: ModelKind,
  attempt: number,
  remainingSeconds: number,
): number {
  const remaining = Math.max(0, Math.floor(remainingSeconds));
  return Math.max(1, Math.min(nextPollDelaySeconds(kind, attempt), remaining));
}

export function isSyncJob(providerJobId: string | null | undefined): boolean {
  return providerJobId === SYNC_JOB_ID;
}

/**
 * Permanent errors cannot be fixed by retrying. Everything else (429, 5xx,
 * timeouts, network errors) is retryable, bounded by the deadline.
 */
export function isPermanentProviderError(error: unknown): boolean {
  if (error instanceof ProviderNotConfiguredError || error instanceof ProviderConfigError) {
    return true;
  }
  if (error instanceof ProviderRequestError) {
    const status = error.status;
    if (status === undefined) return false; // network / timeout
    if (status === 408 || status === 429) return false;
    return status >= 400 && status < 500;
  }
  return false;
}

export function providerRetryAfterSeconds(error: unknown): number | undefined {
  return error instanceof ProviderRequestError ? error.retryAfterSeconds : undefined;
}
