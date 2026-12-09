export type ModelKind = "video" | "image";

export type ProviderId =
  | "volcengine"
  | "magi"
  | "minimax"
  | "google"
  | "openai";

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
}

export const MODELS: ModelDef[] = [
  {
    id: "seedance-2.5",
    kind: "video",
    name: "SeeDance 2.5",
    provider: "volcengine",
    tagline: {
      en: "Cinematic motion with crisp subject control.",
      zh: "电影级运镜，精准主体控制。",
    },
    badge: "New",
    credits: 30,
    aspectRatios: ["16:9", "9:16", "1:1", "21:9"],
    durations: [5, 8, 10],
    resolutions: ["720p", "1080p"],
    maxPromptLength: 2000,
    supportsNegativePrompt: true,
  },
  {
    id: "magi-2",
    kind: "video",
    name: "Magi-2",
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
  },
  {
    id: "minimax-h3",
    kind: "video",
    name: "Minimax H3",
    provider: "minimax",
    tagline: {
      en: "Fast, vivid clips with strong prompt adherence.",
      zh: "快速生成，画面鲜活，提示词还原度高。",
    },
    credits: 18,
    aspectRatios: ["16:9", "9:16", "1:1"],
    durations: [4, 6, 10],
    resolutions: ["720p", "1080p"],
    maxPromptLength: 1500,
  },
  {
    id: "seedream",
    kind: "image",
    name: "Seedream",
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
  },
  {
    id: "nanobanana",
    kind: "image",
    name: "NanoBanana",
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
  },
  {
    id: "gpt-image-2",
    kind: "image",
    name: "GPT Image 2",
    provider: "openai",
    tagline: {
      en: "Instruction-following generation with text rendering.",
      zh: "强指令理解，支持文字排版渲染。",
    },
    credits: 10,
    aspectRatios: ["1:1", "3:2", "2:3", "16:9"],
    resolutions: ["1K", "2K"],
    maxPromptLength: 4000,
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
