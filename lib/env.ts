/**
 * Small typed wrapper around process.env so the rest of the app never reads
 * `process.env.X!` (which throws at build time when a key is missing).
 *
 * Third-party keys are intentionally placeholders in `.env` during
 * development. When `AI_MOCK_MODE=true` the AI providers short-circuit to a
 * deterministic mock so the app is fully usable without real keys.
 */

function str(key: string, fallback = ""): string {
  const value = process.env[key];
  return value && value.length > 0 ? value : fallback;
}

function bool(key: string, fallback = false): boolean {
  const value = process.env[key];
  if (value === undefined) return fallback;
  return value === "true" || value === "1";
}

export const env = {
  appUrl: str("NEXT_PUBLIC_APP_URL", "http://localhost:3000"),

  databaseUrl: str("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/higgs"),

  betterAuthSecret: str("BETTER_AUTH_SECRET", "dev-only-insecure-secret-change-me"),
  betterAuthUrl: str("BETTER_AUTH_URL", "http://localhost:3000"),

  googleClientId: str("GOOGLE_CLIENT_ID"),
  googleClientSecret: str("GOOGLE_CLIENT_SECRET"),

  resendApiKey: str("RESEND_API_KEY"),
  emailFrom: str("EMAIL_FROM", "Higgs Studio <onboarding@resend.dev>"),

  stripeSecretKey: str("STRIPE_SECRET_KEY"),
  stripeWebhookSecret: str("STRIPE_WEBHOOK_SECRET"),
  stripePublishableKey: str("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"),

  seedance: {
    apiKey: str("VOLCENGINE_API_KEY"),
    baseUrl: str("VOLCENGINE_BASE_URL", "https://ark.cn-beijing.volces.com/api/v3"),
    modelId: str("SEEDANCE_MODEL_ID", "seedance-2-5"),
    imageModelId: str("SEEDREAM_MODEL_ID", "seedream"),
  },
  magi: {
    apiKey: str("MAGI_API_KEY"),
    baseUrl: str("MAGI_BASE_URL", "https://api.sand.ai/v1"),
    modelId: str("MAGI_MODEL_ID", "magi-2"),
  },
  minimax: {
    apiKey: str("MINIMAX_API_KEY"),
    baseUrl: str("MINIMAX_BASE_URL", "https://api.minimax.chat/v1"),
    modelId: str("MINIMAX_MODEL_ID", "minimax-h3"),
  },
  nanobanana: {
    apiKey: str("NANOBANANA_API_KEY"),
    baseUrl: str("NANOBANANA_BASE_URL", "https://generativelanguage.googleapis.com/v1beta"),
    modelId: str("NANOBANANA_MODEL_ID", "nanobanana"),
  },
  openai: {
    apiKey: str("OPENAI_API_KEY"),
    baseUrl: str("OPENAI_BASE_URL", "https://api.openai.com/v1"),
    modelId: str("GPT_IMAGE_MODEL_ID", "gpt-image-2"),
  },

  aiMockMode: bool("AI_MOCK_MODE", true),
} as const;

export function hasKey(value: string): boolean {
  return value.length > 0 && !/placeholder|replace_me/i.test(value);
}
