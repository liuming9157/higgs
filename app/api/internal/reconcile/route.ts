import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { reconcileGenerationById } from "@/lib/reconcile/reconcile-generation";
import { badRequest, json, unauthorized } from "@/lib/api";

export const maxDuration = 300;

const bodySchema = z.object({
  v: z.number().optional(),
  generationId: z.string().min(8).max(64),
  attempt: z.number().int().min(1).max(1000).optional(),
});

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Internal callback for the Cloudflare Queues consumer. The browser route and
 * the Vercel consumer call the shared reconcile core directly.
 */
export async function POST(request: Request) {
  if (!env.reconcile.secret) {
    return json({ error: "reconcile_secret_not_configured" }, 503);
  }

  const provided = request.headers.get("x-reconcile-secret") ?? "";
  if (!safeEqual(provided, env.reconcile.secret)) return unauthorized();

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return badRequest("Invalid request body");
  }

  const outcome = await reconcileGenerationById(body.generationId, {
    attempt: body.attempt,
    source: "queue",
  });

  if (outcome.action === "retry") {
    return json({ action: "retry", delaySeconds: outcome.delaySeconds });
  }
  return json({ action: "ack", status: outcome.status });
}
