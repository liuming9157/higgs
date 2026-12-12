import { MODELS } from "@/lib/models";
import { APP_DESCRIPTION, APP_NAME, APP_URL } from "@/lib/app";
import { resolveProvider } from "@/lib/providers/routing";

/**
 * `llms.txt` — a compact, machine-readable overview for generative/answer
 * engines (GEO). Served dynamically so it always reflects the configured app
 * name and the current model catalogue.
 */
function providerLabel(model: (typeof MODELS)[number]): string {
  if (model.kind !== "video") return model.provider;
  try {
    return resolveProvider(model.id) === "metaso" ? "metaso" : model.provider;
  } catch {
    return model.provider;
  }
}

export function GET() {
  const videoModels = MODELS.filter((m) => m.kind === "video")
    .map((m) => `- ${m.name} (${providerLabel(m)}, ${m.credits} credits/generation) — ${m.tagline.en}`)
    .join("\n");
  const imageModels = MODELS.filter((m) => m.kind === "image")
    .map((m) => `- ${m.name} (${m.provider}, ${m.credits} credits/generation) — ${m.tagline.en}`)
    .join("\n");

  const body = `# ${APP_NAME}

> ${APP_DESCRIPTION}

${APP_NAME} is a web-based generative AI studio for creating cinematic images and videos from text or reference media, then arranging the results on an infinite canvas and managing them in a searchable asset library.

## What you can do
- Generate video from text, images, or reference footage.
- Generate images from text or reference images.
- Compose generations spatially on an infinite, auto-saving canvas.
- Manage every generation and upload in a searchable, favoritable asset library.
- Buy credits or subscribe with Stripe; unused credits never expire.

## Video models
${videoModels}

## Image models
${imageModels}

## Pricing
- Free starter credits on sign-up.
- Pay-as-you-go credit packs and monthly subscription plans (USD), billed through Stripe.
- Images typically cost 6–10 credits; videos typically cost 18–30 credits.
- Full details: ${APP_URL}/pricing

## Key links
- Home: ${APP_URL}/
- Pricing: ${APP_URL}/pricing
- Sign up: ${APP_URL}/signup
- Sign in: ${APP_URL}/login

## Languages
- English and Simplified Chinese (中文).

## Contact
- Web: ${APP_URL}/
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=86400",
    },
  });
}
