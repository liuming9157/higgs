export type ModelKind = "video" | "image";

export type ProviderId =
  | "volcengine"
  | "magi"
  | "minimax"
  | "google"
  | "openai"
  | "agnes"
  | "happywan";

export interface ModelDef {
  id: string;
  kind: ModelKind;
  name: string;
  provider: ProviderId;
  /** Marketing copy shown in the model picker. */
  tagline: { en: string; zh: string };
  badge?: string;
  /** Credit cost per generation. */
  credits: number;
  aspectRatios: string[];
  durations?: number[];
  resolutions?: string[];
  maxPromptLength: number;
  supportsNegativePrompt?: boolean;
  /** Whether the model accepts reference images (image-to-image / multi-image). */
  supportsReferenceImages?: boolean;
  /** Whether the model accepts reference videos (video-to-video). */
  supportsReferenceVideos?: boolean;
}

/**
 * Model display names are configurable at build time via `NEXT_PUBLIC_*`
 * environment variables. Because Next.js only inlines statically referenced
 * `process.env.NEXT_PUBLIC_*` values into client bundles, each name is read
 * with an explicit key (never a dynamic `process.env[key]` lookup).
 */
function envName(value: string | undefined, fallback: string): string {
  return value && value.trim().length > 0 ? value.trim() : fallback;
}

const MODEL_NAMES = {
  seedance: envName(process.env.NEXT_PUBLIC_SEEDANCE_NAME, "SeeDance 2.5"),
  magi: envName(process.env.NEXT_PUBLIC_MAGI_NAME, "Magi-2"),
  minimax: envName(process.env.NEXT_PUBLIC_MINIMAX_NAME, "Minimax H3"),
  seedream: envName(process.env.NEXT_PUBLIC_SEEDREAM_NAME, "Seedream"),
  nanobanana: envName(process.env.NEXT_PUBLIC_NANOBANANA_NAME, "NanoBanana"),
  gptImage: envName(process.env.NEXT_PUBLIC_GPT_IMAGE_NAME, "GPT Image 2"),
  agnesVideo: envName(process.env.NEXT_PUBLIC_AGNES_VIDEO_NAME, "Agnes Video 2.5"),
  agnesImage: envName(process.env.NEXT_PUBLIC_AGNES_IMAGE_NAME, "Agnes Image 2.5"),
  happywanVideo: envName(process.env.NEXT_PUBLIC_HAPPYWAN_VIDEO_NAME, "HappyWan Video"),
  happywanImage: envName(process.env.NEXT_PUBLIC_HAPPYWAN_IMAGE_NAME, "HappyWan Image"),
};

export const MODELS: ModelDef[] = [
  {
    id: "seedance-2.5",
    kind: "video",
    name: MODEL_NAMES.seedance,
    provider: "volcengine",
    tagline: {
      en: "Cinematic motion with crisp subject control.",
      zh: "电影级运镜，精准主体控制。",
    },
    badge: "New",
    credits: 30,
    aspectRatios: ["16:9", "9:16", "1:1", "21:9"],
    durations: [5, 8, 10],
    resolutions: ["480p", "720p", "1080p"],
    maxPromptLength: 2000,
    supportsNegativePrompt: true,
    supportsReferenceImages: true,
    supportsReferenceVideos: true,
  },
  {
    id: "magi-2",
    kind: "video",
    name: MODEL_NAMES.magi,
    provider: "magi",
    tagline: {
      en: "Expressive characters and fluid camera moves.",
      zh: "生动角色与流畅镜头语言。",
    },
    credits: 24,
    aspectRatios: ["16:9", "9:16", "1:1"],
    durations: [4, 6, 8],
    resolutions: ["720p"],
    maxPromptLength: 1500,
    supportsNegativePrompt: true,
    supportsReferenceImages: true,
    supportsReferenceVideos: true,
  },
  {
    id: "minimax-h3",
    kind: "video",
    name: MODEL_NAMES.minimax,
    provider: "minimax",
    tagline: {
      en: "Fast, vivid clips with strong prompt adherence.",
      zh: "快速生成，画面鲜活，提示词还原度高。",
    },
    credits: 18,
    aspectRatios: ["16:9", "9:16", "1:1"],
    durations: [4, 6, 10],
    resolutions: ["480p", "512p", "768P", "1080p"],
    maxPromptLength: 1500,
    supportsReferenceImages: true,
    supportsReferenceVideos: true,
  },
  {
    id: "seedream",
    kind: "image",
    name: MODEL_NAMES.seedream,
    provider: "volcengine",
    tagline: {
      en: "Photoreal detail with rich lighting and texture.",
      zh: "超写实细节，光影与质感出众。",
    },
    credits: 6,
    aspectRatios: ["1:1", "4:3", "3:4", "16:9", "9:16"],
    resolutions: ["1K", "2K", "4K"],
    maxPromptLength: 2000,
    supportsNegativePrompt: true,
    supportsReferenceImages: true,
    supportsReferenceVideos: false,
  },
  {
    id: "nanobanana",
    kind: "image",
    name: MODEL_NAMES.nanobanana,
    provider: "google",
    tagline: {
      en: "Editable, consistent scenes — perfect for products.",
      zh: "可编辑、场景一致，适合产品与分镜。",
    },
    badge: "Editor",
    credits: 8,
    aspectRatios: ["1:1", "3:4", "4:3", "16:9", "9:16"],
    resolutions: ["1K", "2K"],
    maxPromptLength: 2000,
    supportsReferenceImages: true,
    supportsReferenceVideos: false,
  },
  {
    id: "gpt-image-2",
    kind: "image",
    name: MODEL_NAMES.gptImage,
    provider: "openai",
    tagline: {
      en: "Instruction-following generation with text rendering.",
      zh: "强指令理解，支持文字排版渲染。",
    },
    credits: 10,
    aspectRatios: ["1:1", "3:2", "2:3", "16:9"],
    resolutions: ["1K", "2K"],
    maxPromptLength: 4000,
    supportsReferenceImages: true,
    supportsReferenceVideos: false,
  },
  {
    id: "agnes-video",
    kind: "video",
    name: MODEL_NAMES.agnesVideo,
    provider: "agnes",
    tagline: {
      en: "Agnes AI video — text, image and reference-video driven clips.",
      zh: "Agnes AI 视频——文生视频、图生视频与参考视频驱动。",
    },
    badge: "Agnes",
    credits: 20,
    aspectRatios: ["16:9", "9:16", "1:1"],
    durations: [5, 10],
    resolutions: ["720P", "1080P"],
    maxPromptLength: 2000,
    supportsReferenceImages: true,
    supportsReferenceVideos: true,
  },
  {
    id: "agnes-image",
    kind: "image",
    name: MODEL_NAMES.agnesImage,
    provider: "agnes",
    tagline: {
      en: "Agnes AI image — fast text-to-image and multi-image composition.",
      zh: "Agnes AI 图片——快速文生图与多图合成。",
    },
    badge: "Agnes",
    credits: 6,
    aspectRatios: ["1:1", "4:3", "3:4", "16:9", "9:16"],
    resolutions: ["1K", "2K"],
    maxPromptLength: 2000,
    supportsReferenceImages: true,
    supportsReferenceVideos: false,
  },
  {
    id: "happywan-video",
    kind: "video",
    name: MODEL_NAMES.happywanVideo,
    provider: "happywan",
    tagline: {
      en: "HappyWan on Alibaba Cloud DashScope — cinematic text and image-to-video.",
      zh: "阿里云 DashScope 上的 HappyWan——电影级文生视频与图生视频。",
    },
    badge: "DashScope",
    credits: 20,
    aspectRatios: ["16:9", "9:16", "1:1"],
    durations: [5, 10],
    resolutions: ["480p", "720p", "1080p"],
    maxPromptLength: 2000,
    supportsNegativePrompt: true,
    supportsReferenceImages: true,
    supportsReferenceVideos: false,
  },
  {
    id: "happywan-image",
    kind: "image",
    name: MODEL_NAMES.happywanImage,
    provider: "happywan",
    tagline: {
      en: "HappyWan on Alibaba Cloud DashScope — high-fidelity text-to-image.",
      zh: "阿里云 DashScope 上的 HappyWan——高保真文生图。",
    },
    badge: "DashScope",
    credits: 6,
    aspectRatios: ["1:1", "4:3", "3:4", "16:9", "9:16"],
    resolutions: ["1K", "2K"],
    maxPromptLength: 2000,
    supportsNegativePrompt: true,
    supportsReferenceImages: true,
    supportsReferenceVideos: false,
  },
];

export const VIDEO_MODELS = MODELS.filter((m) => m.kind === "video");
export const IMAGE_MODELS = MODELS.filter((m) => m.kind === "image");

export function getModel(id: string): ModelDef | undefined {
  return MODELS.find((m) => m.id === id);
}

export function modelsByKind(kind: ModelKind): ModelDef[] {
  return MODELS.filter((m) => m.kind === kind);
}
