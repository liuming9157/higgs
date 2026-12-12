import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/lib/db";
import { generations } from "@/lib/db/schema";
import { getModel } from "@/lib/models";
import { addCredits, deductCredits } from "@/lib/credits";
import { submitGeneration } from "@/lib/providers";
import { resolveProvider, type ProviderRoute } from "@/lib/providers/routing";
import { enqueueGenerationReconcile } from "@/lib/reconcile/queue";
import { failGeneration } from "@/lib/reconcile/reconcile-generation";
import { getSessionUser } from "@/lib/session";
import { badRequest, json, serverError, unauthorized } from "@/lib/api";

const bodySchema = z.object({
  kind: z.enum(["image", "video"]),
  model: z.string().min(1),
  prompt: z.string().min(1),
  negativePrompt: z.string().optional(),
  aspectRatio: z.string().optional(),
  duration: z.number().optional(),
  resolution: z.string().optional(),
  seed: z.number().optional(),
  referenceImages: z.array(z.string().min(1)).max(8).optional(),
  referenceVideos: z.array(z.string().min(1)).max(4).optional(),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return badRequest("Invalid request body");
  }

  const model = getModel(body.model);
  if (!model) return badRequest("Unknown model", "unknown_model");
  if (model.kind !== body.kind) {
    return badRequest("Model does not match the requested kind", "kind_mismatch");
  }
  if (body.prompt.length > model.maxPromptLength) {
    return badRequest("Prompt is too long for this model", "prompt_too_long");
  }

  // Freeze the provider route on the generation so polling stays on the same
  // platform even if the environment changes mid-flight.
  let route: ProviderRoute;
  try {
    route = resolveProvider(model.id);
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Invalid provider configuration",
      "provider_config",
    );
  }

  const params: Record<string, unknown> = {
    aspectRatio: body.aspectRatio ?? model.aspectRatios[0],
    resolution: body.resolution ?? model.resolutions?.[0],
    duration: body.duration ?? model.durations?.[0],
    provider: route,
  };
  if (typeof body.seed === "number") params.seed = body.seed;

  // Reference media. Image generation never takes reference videos, so any
  // stray video URLs are ignored for image models.
  const referenceImages = (body.referenceImages ?? []).slice(0, 8);
  const referenceVideos = model.kind === "video" ? (body.referenceVideos ?? []).slice(0, 4) : [];
  if (referenceImages.length > 0) params.referenceImages = referenceImages;
  if (referenceVideos.length > 0) params.referenceVideos = referenceVideos;

  for (const key of Object.keys(params)) {
    if (params[key] === undefined) delete params[key];
  }

  const remaining = await deductCredits(user.id, model.credits);
  if (remaining === null) {
    return Response.json(
      { error: "insufficient_credits", message: "Not enough credits", required: model.credits },
      { status: 402 },
    );
  }

  const generationId = nanoid();
  let rowInserted = false;
  try {
    await db.insert(generations).values({
      id: generationId,
      userId: user.id,
      kind: model.kind,
      model: model.id,
      prompt: body.prompt,
      negativePrompt: body.negativePrompt ?? null,
      params,
      status: "processing",
      costCredits: model.credits,
    });
    rowInserted = true;

    // Enqueue before submit so a request interrupted between the two still
    // gets compensated. The consumer waits for the job id.
    try {
      await enqueueGenerationReconcile({
        generationId,
        kind: model.kind,
        route,
      });
    } catch (error) {
      console.error("[generate] reconcile enqueue failed (non-fatal)", error);
    }

    const submitted = await submitGeneration({
      id: generationId,
      kind: model.kind,
      model: model.id,
      prompt: body.prompt,
      negativePrompt: body.negativePrompt ?? null,
      params,
      referenceImages,
      referenceVideos,
    }, route);

    await db
      .update(generations)
      .set({ providerJobId: submitted.providerJobId, updatedAt: new Date() })
      .where(eq(generations.id, generationId));

    return json({
      generation: {
        id: generationId,
        kind: model.kind,
        model: model.id,
        prompt: body.prompt,
        status: "processing",
        costCredits: model.credits,
        params,
      },
      credits: remaining,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed";
    if (rowInserted) {
      // Conditional transition + refund: if the queue already finalized the
      // row, this is a no-op, so credits are never refunded twice.
      await failGeneration(generationId, message).catch((refundError) => {
        console.error("[generate] failed to fail/refund generation", refundError);
      });
    } else {
      await addCredits(user.id, model.credits).catch(() => undefined);
    }

    console.error("[generate] failed", error);
    return serverError(message);
  }
}
