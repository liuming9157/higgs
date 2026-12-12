import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { assets, generations } from "@/lib/db/schema";
import { addCreditsTx } from "@/lib/credits";
import type { ModelKind } from "@/lib/models";
import { pollGeneration } from "@/lib/providers";
import { routeForStoredGeneration } from "@/lib/providers/routing";
import {
  referencesFromParams,
  ProviderRequestError,
  type GenerationRequest,
} from "@/lib/providers/types";
import { driverFromParams, extensionForMime, mirrorRemoteAsset } from "@/lib/storage";
import {
  deadlineDelaySeconds,
  isPermanentProviderError,
  isSyncJob,
  maxAgeSeconds,
  nextPollDelaySeconds,
  providerRetryAfterSeconds,
  RECONCILE_SYNC_LEASE_SECONDS,
  SUBMIT_GRACE_SECONDS,
} from "./policy";

export type GenerationRow = typeof generations.$inferSelect;
export type AssetRow = typeof assets.$inferSelect;

export type ReconcileOutcome =
  | {
      action: "ack";
      status: "succeeded" | "failed" | "skipped" | "not_found";
      generation?: GenerationRow;
      asset?: AssetRow | null;
    }
  | { action: "retry"; delaySeconds: number; reason: string };

export interface ReconcileOptions {
  /** 1-based delivery attempt; drives exponential backoff. */
  attempt?: number;
  /** The browser route should return immediately when another worker is polling. */
  source?: "client" | "queue";
}

interface SuccessFinalize {
  kind: "done";
  generation: GenerationRow;
  asset: AssetRow | null;
}
interface RetryFinalize {
  kind: "retry";
  outcome: ReconcileOutcome;
}

/**
 * Idempotently advance a generation: poll the provider, mirror the result,
 * insert the asset and update the row. Safe to call from the browser route and
 * from queue consumers concurrently.
 */
export async function reconcileGenerationById(
  id: string,
  options: ReconcileOptions = {},
): Promise<ReconcileOutcome> {
  const [row] = await db
    .select()
    .from(generations)
    .where(eq(generations.id, id))
    .limit(1);
  if (!row) return { action: "ack", status: "not_found" };
  return reconcileGeneration(row, options);
}

export async function reconcileGeneration(
  row: GenerationRow,
  options: ReconcileOptions = {},
): Promise<ReconcileOutcome> {
  const attempt =
    options.attempt && Number.isFinite(options.attempt) && options.attempt > 0
      ? Math.floor(options.attempt)
      : 1;
  const source = options.source ?? "queue";

  if (row.status !== "processing") {
    return {
      action: "ack",
      status: row.status === "succeeded" || row.status === "failed" ? row.status : "skipped",
      generation: row,
      asset: await loadAsset(row),
    };
  }

  const kind = row.kind as ModelKind;
  const ageSeconds = (Date.now() - row.createdAt.getTime()) / 1000;
  const maxAge = maxAgeSeconds(kind);

  if (ageSeconds > maxAge) {
    // A synchronous provider may be finishing an in-flight request. Let the
    // lease holder commit first; only fail once the lease is gone.
    if (isSyncJob(row.providerJobId)) {
      const leaseRemaining = await readSyncLeaseRemaining(row.id);
      if (leaseRemaining > 0) {
        return {
          action: "retry",
          delaySeconds: Math.max(15, leaseRemaining + 5),
          reason: "deadline_waiting_for_lease",
        };
      }
    }
    const failed = await failGeneration(
      row.id,
      `Generation timed out after ${Math.round(maxAge / 60)} minutes`,
    );
    return { action: "ack", status: "failed", generation: failed ?? row };
  }

  if (!row.providerJobId) {
    if (ageSeconds > SUBMIT_GRACE_SECONDS) {
      const failed = await failGeneration(row.id, "Generation was not submitted");
      return { action: "ack", status: "failed", generation: failed ?? row };
    }
    return {
      action: "retry",
      delaySeconds: deadlineDelaySeconds(kind, attempt, maxAge - ageSeconds),
      reason: "waiting_for_submit",
    };
  }

  let leaseToken: string | null = null;
  if (isSyncJob(row.providerJobId)) {
    const lease = await acquireSyncLease(row.id);
    if (!lease.acquired) {
      if (lease.terminal) {
        return { action: "ack", status: "skipped", generation: row };
      }
      if (source === "client") {
        // The browser will keep polling; another worker is already generating.
        return { action: "ack", status: "skipped", generation: row };
      }
      return {
        action: "retry",
        delaySeconds: Math.max(15, Math.ceil(lease.remainingSeconds) + 5),
        reason: "sync_busy",
      };
    }
    leaseToken = lease.token;
  }

  try {
    const params = (row.params as Record<string, unknown>) ?? {};
    const refs = referencesFromParams(params);
    const route = routeForStoredGeneration(params.provider, row.providerJobId);
    const request: GenerationRequest = {
      id: row.id,
      kind,
      model: row.model,
      prompt: row.prompt,
      negativePrompt: row.negativePrompt,
      params,
      referenceImages: refs.referenceImages,
      referenceVideos: refs.referenceVideos,
    };

    let result;
    try {
      result = await pollGeneration(request, row.providerJobId, route);
    } catch (error) {
      return await handlePollError(row, kind, attempt, maxAge, error);
    }

    if (result.status === "succeeded") {
      const finalized = await finalizeSuccess(row, params, result.asset, attempt);
      if (finalized.kind === "retry") return finalized.outcome;
      return {
        action: "ack",
        status: finalized.generation.status === "failed" ? "failed" : "succeeded",
        generation: finalized.generation,
        asset: finalized.asset,
      };
    }

    if (result.status === "failed") {
      const failed = await failGeneration(row.id, result.error);
      return { action: "ack", status: "failed", generation: failed ?? row };
    }

    const remaining = maxAge - (Date.now() - row.createdAt.getTime()) / 1000;
    if (remaining <= 0) {
      const failed = await failGeneration(row.id, "Generation timed out");
      return { action: "ack", status: "failed", generation: failed ?? row };
    }
    return {
      action: "retry",
      delaySeconds: deadlineDelaySeconds(kind, attempt, remaining),
      reason: "processing",
    };
  } finally {
    if (leaseToken) {
      await releaseSyncLease(row.id, leaseToken).catch((error) => {
        console.error("[reconcile] failed to release sync lease", error);
      });
    }
  }
}

/** Conditional failure transition + transaction-aware refund (refunds once). */
export async function failGeneration(
  id: string,
  errorMessage: string,
): Promise<GenerationRow | null> {
  return db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(generations)
      .set({
        status: "failed",
        error: errorMessage.slice(0, 2000),
        updatedAt: new Date(),
      })
      .where(and(eq(generations.id, id), eq(generations.status, "processing")))
      .returning();

    if (!claimed) return null;
    if (claimed.costCredits > 0) {
      await addCreditsTx(tx, claimed.userId, claimed.costCredits);
    }
    return claimed;
  });
}

type LeaseResult =
  | { acquired: true; token: string }
  | { acquired: false; remainingSeconds: number; terminal: boolean };

/**
 * Compare-and-set lease stored in `params.reconcile`. Uses DB time so clock
 * skew between serverless instances cannot hand out two leases.
 */
async function acquireSyncLease(id: string): Promise<LeaseResult> {
  const token = randomUUID();
  const leaseMs = RECONCILE_SYNC_LEASE_SECONDS * 1000;

  const [claimed] = await db
    .update(generations)
    .set({
      params: sql`
        COALESCE(${generations.params}, '{}'::jsonb) ||
        jsonb_build_object('reconcile',
          COALESCE(${generations.params}->'reconcile', '{}'::jsonb) ||
          jsonb_build_object(
            'leaseUntil', (extract(epoch from now()) * 1000)::bigint + ${leaseMs}::bigint,
            'leaseToken', ${token}::text
          )
        )`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(generations.id, id),
        eq(generations.status, "processing"),
        sql`COALESCE((${generations.params}->'reconcile'->>'leaseUntil')::bigint, 0)
            < (extract(epoch from now()) * 1000)::bigint`,
      ),
    )
    .returning({ id: generations.id });

  if (claimed) return { acquired: true, token };

  const [current] = await db
    .select({
      status: generations.status,
      params: generations.params,
      nowMs: sql<number>`(extract(epoch from now()) * 1000)::bigint`,
    })
    .from(generations)
    .where(eq(generations.id, id))
    .limit(1);

  if (!current || current.status !== "processing") {
    return { acquired: false, remainingSeconds: 0, terminal: true };
  }

  const reconcile = (current.params as Record<string, unknown> | null)?.reconcile as
    | { leaseUntil?: unknown }
    | undefined;
  const until = typeof reconcile?.leaseUntil === "number" ? reconcile.leaseUntil : 0;
  const remainingSeconds = Math.max(0, Math.ceil((until - Number(current.nowMs)) / 1000));
  return { acquired: false, remainingSeconds, terminal: false };
}

async function readSyncLeaseRemaining(id: string): Promise<number> {
  const [current] = await db
    .select({
      params: generations.params,
      nowMs: sql<number>`(extract(epoch from now()) * 1000)::bigint`,
    })
    .from(generations)
    .where(eq(generations.id, id))
    .limit(1);

  if (!current) return 0;
  const reconcile = (current.params as Record<string, unknown> | null)?.reconcile as
    | { leaseUntil?: unknown }
    | undefined;
  const until = typeof reconcile?.leaseUntil === "number" ? reconcile.leaseUntil : 0;
  return Math.max(0, Math.ceil((until - Number(current.nowMs)) / 1000));
}

async function releaseSyncLease(id: string, token: string): Promise<void> {
  await db
    .update(generations)
    .set({
      params: sql`
        COALESCE(${generations.params}, '{}'::jsonb) ||
        jsonb_build_object('reconcile',
          (COALESCE(${generations.params}->'reconcile', '{}'::jsonb) - 'leaseUntil') - 'leaseToken'
        )`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(generations.id, id),
        eq(generations.status, "processing"),
        sql`${generations.params}->'reconcile'->>'leaseToken' = ${token}`,
      ),
    );
}

async function handlePollError(
  row: GenerationRow,
  kind: ModelKind,
  attempt: number,
  maxAge: number,
  error: unknown,
): Promise<ReconcileOutcome> {
  const message = error instanceof Error ? error.message : "Provider poll failed";
  const rateLimited = error instanceof ProviderRequestError && error.status === 429;

  // A sync provider performs the generation inside poll(). After an ambiguous
  // failure (timeout/5xx) a retry could POST — and charge — a second time, so
  // fail and refund instead. Rate limiting means the request was rejected.
  if (isSyncJob(row.providerJobId) && !rateLimited) {
    const failed = await failGeneration(row.id, message);
    return { action: "ack", status: "failed", generation: failed ?? row };
  }

  if (isPermanentProviderError(error)) {
    const failed = await failGeneration(row.id, message);
    return { action: "ack", status: "failed", generation: failed ?? row };
  }

  const remaining = maxAge - (Date.now() - row.createdAt.getTime()) / 1000;
  if (remaining <= 0) {
    const failed = await failGeneration(row.id, "Generation timed out");
    return { action: "ack", status: "failed", generation: failed ?? row };
  }
  const desired = Math.max(
    nextPollDelaySeconds(kind, attempt),
    providerRetryAfterSeconds(error) ?? 0,
  );
  return {
    action: "retry",
    delaySeconds: Math.max(1, Math.min(desired, Math.floor(remaining))),
    reason: "provider_error",
  };
}

async function finalizeSuccess(
  row: GenerationRow,
  params: Record<string, unknown>,
  resultAsset: {
    url: string;
    posterUrl?: string;
    mimeType?: string;
    width?: number;
    height?: number;
    durationSec?: number;
    metadata?: Record<string, unknown>;
  },
  attempt: number,
): Promise<SuccessFinalize | RetryFinalize> {
  const assetId = `gen_${row.id}`;
  const driver = driverFromParams(params);
  let finalUrl = resultAsset.url;
  let metadata: Record<string, unknown> = { ...(resultAsset.metadata ?? {}) };

  if (/^https?:\/\//i.test(resultAsset.url)) {
    try {
      const ext = extensionForMime(resultAsset.mimeType ?? "") || "bin";
      const mirrored = await mirrorRemoteAsset(resultAsset.url, "generated", `${row.id}.${ext}`, {
        driver,
        contentType: resultAsset.mimeType,
      });
      if (mirrored !== resultAsset.url) {
        metadata = { ...metadata, sourceUrl: resultAsset.url, storage: driver };
      }
      finalUrl = mirrored;
    } catch (error) {
      if (metadata.ephemeralUrl === true) {
        console.error("[reconcile] failed to mirror ephemeral result", error);
        return {
          kind: "retry",
          outcome: {
            action: "retry",
            delaySeconds: nextPollDelaySeconds(row.kind as ModelKind, attempt),
            reason: "mirror_failed",
          },
        };
      }
      console.error("[reconcile] failed to mirror asset", error);
    }
  }

  // Time-signed provider URLs must be copied into durable storage before we
  // call the generation successful, otherwise the asset will expire.
  if (metadata.ephemeralUrl === true && finalUrl === resultAsset.url) {
    const failed = await failGeneration(
      row.id,
      "Provider result URL is temporary; configure STORAGE_MIRROR_GENERATED=true or a cloud storage driver",
    );
    return { kind: "done", generation: failed ?? row, asset: await loadAsset(failed ?? row) };
  }

  const claimed = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(generations)
      .set({ status: "succeeded", resultAssetId: assetId, updatedAt: new Date() })
      .where(and(eq(generations.id, row.id), eq(generations.status, "processing")))
      .returning();
    if (!updated) return null;

    await tx
      .insert(assets)
      .values({
        id: assetId,
        userId: row.userId,
        kind: row.kind,
        url: finalUrl,
        posterUrl: resultAsset.posterUrl ?? null,
        mimeType: resultAsset.mimeType ?? null,
        width: resultAsset.width ?? null,
        height: resultAsset.height ?? null,
        durationSec: resultAsset.durationSec ?? null,
        prompt: row.prompt,
        model: row.model,
        generationId: row.id,
        source: "generation",
        metadata,
      })
      .onConflictDoNothing();

    return updated;
  });

  if (!claimed) {
    const [fresh] = await db
      .select()
      .from(generations)
      .where(eq(generations.id, row.id))
      .limit(1);
    const current = fresh ?? row;
    return { kind: "done", generation: current, asset: await loadAsset(current) };
  }

  return { kind: "done", generation: claimed, asset: await loadAsset(claimed) };
}

async function loadAsset(row: GenerationRow): Promise<AssetRow | null> {
  if (!row.resultAssetId) return null;
  const [asset] = await db
    .select()
    .from(assets)
    .where(eq(assets.id, row.resultAssetId))
    .limit(1);
  return asset ?? null;
}
