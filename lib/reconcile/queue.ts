import "server-only";
import { env, hasKey } from "@/lib/env";
import type { ModelKind } from "@/lib/models";
import type { ProviderRoute } from "@/lib/providers/routing";
import { initialDelaySeconds, maxAgeSeconds, RECONCILE_TOPIC } from "./policy";

export interface ReconcileMessage {
  v: 1;
  generationId: string;
}

/**
 * Best-effort enqueue. Callers must catch/log; an enqueue failure must never
 * make a successfully submitted generation look failed.
 */
export async function enqueueGenerationReconcile(input: {
  generationId: string;
  kind: ModelKind;
  route: ProviderRoute;
}): Promise<void> {
  if (env.reconcile.driver === "none") return;
  // Mock jobs complete on the first poll and have no provider cost; skip them.
  if (input.route === "mock") return;

  const delaySeconds = initialDelaySeconds(input.kind);
  const retentionSeconds = maxAgeSeconds(input.kind) + 3600;
  const message: ReconcileMessage = { v: 1, generationId: input.generationId };

  if (env.reconcile.driver === "vercel") {
    const { send } = await import("@vercel/queue");
    await send(RECONCILE_TOPIC, message, { delaySeconds, retentionSeconds });
    return;
  }

  const { accountId, queueId, apiToken } = env.reconcile.cloudflare;
  if (!accountId || !queueId || !hasKey(apiToken)) {
    throw new Error(
      "Cloudflare Queues is not configured: set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_QUEUE_ID and CLOUDFLARE_API_TOKEN.",
    );
  }

  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/queues/${queueId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        body: message,
        content_type: "json",
        delay_seconds: delaySeconds,
      }),
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `Cloudflare Queues enqueue failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }
}
