import { handleCallback } from "@vercel/queue";
import { reconcileGenerationById } from "@/lib/reconcile/reconcile-generation";
import {
  RECONCILE_MAX_DELIVERIES,
  transientRetryDelaySeconds,
} from "@/lib/reconcile/policy";
import { RetryLaterError } from "@/lib/reconcile/retry-error";

export const maxDuration = 300;

/**
 * Vercel Queues push consumer. It is invoked by Vercel's queue infrastructure
 * and has no public URL.
 */
export const POST = handleCallback(
  async (raw, metadata) => {
    const message = raw as { generationId?: unknown } | null;
    const generationId =
      message && typeof message.generationId === "string"
        ? message.generationId
        : null;

    // Poison message: acknowledge instead of retrying forever.
    if (!generationId) return;

    const outcome = await reconcileGenerationById(generationId, {
      attempt: metadata.deliveryCount,
      source: "queue",
    });

    if (outcome.action === "retry") {
      throw new RetryLaterError(outcome.delaySeconds, outcome.reason);
    }
  },
  {
    visibilityTimeoutSeconds: 600,
    retry: (error, metadata) => {
      if (error instanceof RetryLaterError) {
        return { afterSeconds: error.delaySeconds };
      }
      if (metadata.deliveryCount >= RECONCILE_MAX_DELIVERIES) {
        return { acknowledge: true };
      }
      return { afterSeconds: transientRetryDelaySeconds(metadata.deliveryCount) };
    },
  },
);
