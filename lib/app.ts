/**
 * Central, deployment-configurable application identity.
 *
 * The product name lives in `NEXT_PUBLIC_APP_NAME` so it can be changed
 * without touching code. The `NEXT_PUBLIC_` prefix is required because the
 * name is rendered by Client Components too (logo, footer, i18n dictionaries)
 * and Next.js only inlines statically referenced `NEXT_PUBLIC_*` values into
 * the client bundle.
 *
 * Every value is read at module scope with an explicit key so inlining works;
 * never replace these with a dynamic `process.env[key]` lookup.
 */

function envString(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

export const APP_NAME = envString(process.env.NEXT_PUBLIC_APP_NAME, "Higgs Studio");

export const APP_URL = envString(process.env.NEXT_PUBLIC_APP_URL, "http://localhost:3000").replace(
  /\/+$/,
  "",
);

export const APP_DESCRIPTION =
  "Generate cinematic AI images and video with SeeDance, Magi, Minimax, Seedream, NanoBanana, GPT Image, Agnes and HappyWan — then compose everything on an infinite canvas.";

export const APP_TAGLINE = "AI image & video generation";

/** Split the display name into a highlighted first word and the remainder. */
export function splitAppName(name: string = APP_NAME): { first: string; rest: string } {
  const [first, ...rest] = name.split(/\s+/).filter(Boolean);
  return { first: first ?? name, rest: rest.join(" ") };
}
