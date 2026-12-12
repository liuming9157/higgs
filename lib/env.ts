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

function choice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const value = str(key).toLowerCase();
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Comma-separated list, e.g. `AI_VIDEO_NATIVE_MODELS="seedance-2.5,minimax-h3"`. */
function list(key: string): string[] {
  return str(key)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const appName = str("NEXT_PUBLIC_APP_NAME", "Higgs Studio");

export const env = {
  appName,
  appUrl: str("NEXT_PUBLIC_APP_URL", "http://localhost:3000"),

  databaseUrl: str("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/higgs"),

  betterAuthSecret: str("BETTER_AUTH_SECRET", "dev-only-insecure-secret-change-me"),
  betterAuthUrl: str("BETTER_AUTH_URL", "http://localhost:3000"),

  googleClientId: str("GOOGLE_CLIENT_ID"),
  googleClientSecret: str("GOOGLE_CLIENT_SECRET"),

  resendApiKey: str("RESEND_API_KEY"),
  emailFrom: str("EMAIL_FROM", `${appName} <onboarding@resend.dev>`),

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
  agnes: {
    apiKey: str("AGNES_API_KEY"),
    baseUrl: str("AGNES_BASE_URL", "https://api.agnes-ai.cn/v1"),
    imageModelId: str("AGNES_IMAGE_MODEL_ID", "agnes-image-2.5-flash"),
    videoModelId: str("AGNES_VIDEO_MODEL_ID", "agnes-video-2.5-flash"),
  },
  // Alibaba Cloud DashScope (Model Studio) — Wan (通义万相) image + video.
  // `HAPPYWAN_*` takes precedence; `DASHSCOPE_*` is accepted as a fallback so a
  // standard DashScope key/base URL works without extra configuration.
  happywan: {
    apiKey: str("HAPPYWAN_API_KEY", str("DASHSCOPE_API_KEY")),
    baseUrl: str(
      "HAPPYWAN_BASE_URL",
      str("DASHSCOPE_BASE_URL", "https://dashscope.aliyuncs.com/api/v1"),
    ),
    imageModelId: str("HAPPYWAN_IMAGE_MODEL_ID", "wanx2.1-t2i-turbo"),
    videoModelId: str("HAPPYWAN_VIDEO_MODEL_ID", "wan2.2-t2v-plus"),
  },
  // Metaso (秘塔) unified video gateway — MiniMax-H3, HappyWan and Seedance.
  metaso: {
    apiKey: str("METASO_API_KEY"),
    baseUrl: str("METASO_BASE_URL", "https://metaso.cn"),
  },

  /**
   * Storage backends for user uploads and generated media.
   * STORAGE_DRIVER picks the default backend; an individual upload/generation
   * can override it (see lib/storage.ts).
   */
  storage: {
    driver: str("STORAGE_DRIVER", "local"),
    /** Mirror remote provider results into the configured backend. */
    mirrorGenerated: bool("STORAGE_MIRROR_GENERATED", false),
    publicBaseUrl: str("STORAGE_PUBLIC_BASE_URL"),
    s3: {
      region: str("S3_REGION", str("AWS_REGION", "us-east-1")),
      bucket: str("S3_BUCKET", str("AWS_S3_BUCKET")),
      accessKeyId: str("S3_ACCESS_KEY_ID", str("AWS_ACCESS_KEY_ID")),
      secretAccessKey: str("S3_SECRET_ACCESS_KEY", str("AWS_SECRET_ACCESS_KEY")),
      endpoint: str("S3_ENDPOINT"),
      forcePathStyle: bool("S3_FORCE_PATH_STYLE", false),
      publicBaseUrl: str("S3_PUBLIC_BASE_URL"),
    },
    oss: {
      region: str("OSS_REGION", str("ALIYUN_OSS_REGION", "oss-cn-hangzhou")),
      bucket: str("OSS_BUCKET", str("ALIYUN_OSS_BUCKET")),
      accessKeyId: str("OSS_ACCESS_KEY_ID", str("ALIYUN_ACCESS_KEY_ID")),
      accessKeySecret: str("OSS_ACCESS_KEY_SECRET", str("ALIYUN_ACCESS_KEY_SECRET")),
      endpoint: str("OSS_ENDPOINT", str("ALIYUN_OSS_ENDPOINT")),
      publicBaseUrl: str("OSS_PUBLIC_BASE_URL"),
    },
    vercel: {
      token: str("BLOB_READ_WRITE_TOKEN", str("VERCEL_BLOB_TOKEN")),
      publicBaseUrl: str("VERCEL_BLOB_PUBLIC_BASE_URL"),
    },
  },

  aiMockMode: bool("AI_MOCK_MODE", true),

  /**
   * Video provider routing. `metaso` is the default gateway; `native` keeps
   * each model on its original vendor. The comma-separated lists override the
   * global switch per model id (native wins if both lists name the same model).
   */
  aiVideoProvider: choice("AI_VIDEO_PROVIDER", ["metaso", "native"] as const, "metaso"),
  aiVideoNativeModels: list("AI_VIDEO_NATIVE_MODELS"),
  aiVideoMetasoModels: list("AI_VIDEO_METASO_MODELS"),

  /**
   * Server-side compensation for generations whose browser polling stopped.
   * `none` disables the queue entirely (the browser route still reconciles).
   */
  reconcile: {
    driver: choice(
      "RECONCILE_QUEUE_DRIVER",
      ["none", "vercel", "cloudflare"] as const,
      "none",
    ),
    /** Shared secret for the internal Cloudflare-consumer callback. */
    secret: str("RECONCILE_SECRET"),
    cloudflare: {
      accountId: str("CLOUDFLARE_ACCOUNT_ID"),
      queueId: str("CLOUDFLARE_QUEUE_ID"),
      apiToken: str("CLOUDFLARE_API_TOKEN"),
    },
  },
} as const;

export function hasKey(value: string): boolean {
  return value.length > 0 && !/placeholder|replace_me/i.test(value);
}
