/**
 * Cloudflare Queues consumer for generation reconciliation.
 *
 * It stays dependency-free: every message is forwarded to the application's
 * secret-protected internal endpoint, which owns all database/provider logic.
 */

interface Env {
  APP_URL: string;
  RECONCILE_SECRET: string;
  /** Optional: Vercel Deployment Protection bypass for protected hosts. */
  VERCEL_BYPASS_SECRET?: string;
}

interface ReconcileBody {
  generationId?: unknown;
}

interface QueueMessage {
  body: ReconcileBody;
  attempts: number;
  ack(): void;
  retry(options?: { delaySeconds?: number }): void;
}

interface MessageBatch {
  messages: QueueMessage[];
}

function backoffSeconds(attempt: number): number {
  const n = Number.isFinite(attempt) && attempt > 0 ? Math.floor(attempt) : 1;
  return Math.max(1, Math.min(900, 30 * 2 ** Math.min(n - 1, 10)));
}

async function callReconcile(
  env: Env,
  generationId: string,
  attempt: number,
): Promise<{ ok: true; action: unknown; delaySeconds: unknown } | { ok: false }> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-reconcile-secret": env.RECONCILE_SECRET,
  };
  if (env.VERCEL_BYPASS_SECRET) {
    headers["x-vercel-protection-bypass"] = env.VERCEL_BYPASS_SECRET;
  }

  const base = env.APP_URL.replace(/\/+$/, "");
  const response = await fetch(`${base}/api/internal/reconcile`, {
    method: "POST",
    headers,
    body: JSON.stringify({ v: 1, generationId, attempt }),
    signal: AbortSignal.timeout(240_000),
    redirect: "manual",
  });

  if (!response.ok) return { ok: false };

  const data = (await response.json().catch(() => null)) as
    | { action?: unknown; delaySeconds?: unknown }
    | null;
  if (!data) return { ok: false };

  return { ok: true, action: data.action, delaySeconds: data.delaySeconds };
}

const worker = {
  async queue(batch: MessageBatch, env: Env): Promise<void> {
    // Process sequentially and skip duplicates within the batch. Each endpoint
    // call can run a provider poll and a media mirror; parallelism only adds
    // upstream work and DB contention.
    const seen = new Set<string>();

    for (const message of batch.messages) {
      const generationId =
        typeof message.body?.generationId === "string"
          ? message.body.generationId
          : null;

      if (!generationId || seen.has(generationId)) {
        message.ack();
        continue;
      }
      seen.add(generationId);

      try {
        const result = await callReconcile(env, generationId, message.attempts);

        if (result.ok && result.action === "retry") {
          const delay =
            typeof result.delaySeconds === "number" && result.delaySeconds > 0
              ? Math.ceil(result.delaySeconds)
              : backoffSeconds(message.attempts);
          message.retry({ delaySeconds: Math.max(1, delay) });
        } else if (result.ok) {
          message.ack();
        } else {
          message.retry({ delaySeconds: backoffSeconds(message.attempts) });
        }
      } catch {
        message.retry({ delaySeconds: backoffSeconds(message.attempts) });
      }
    }
  },
};

export default worker;
