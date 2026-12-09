export interface UserProfile {
  id: string;
  name: string;
  email: string;
  image: string | null;
  credits: number;
  plan: string;
  createdAt?: string | null;
}

export interface MeResponse {
  user: UserProfile;
  stats: { generations: number; assets: number; canvases: number };
}

export type GenerationStatus = "queued" | "processing" | "succeeded" | "failed";

export interface GenerationListItem {
  id: string;
  kind: "image" | "video";
  model: string;
  prompt: string;
  status: GenerationStatus;
  costCredits: number;
  error: string | null;
  createdAt: string;
  assetId?: string | null;
  assetUrl?: string | null;
  assetPoster?: string | null;
}

export interface GenerationDetail {
  id: string;
  kind: "image" | "video";
  model: string;
  prompt: string;
  status: GenerationStatus;
  costCredits: number;
  error: string | null;
  resultAssetId: string | null;
  createdAt: string;
}

export interface AssetItem {
  id: string;
  userId: string;
  kind: "image" | "video";
  url: string;
  posterUrl: string | null;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  sizeBytes: number | null;
  prompt: string | null;
  model: string | null;
  generationId: string | null;
  favorite: boolean;
  source: "generation" | "upload";
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface CanvasListItem {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CanvasDetail extends CanvasListItem {
  data: import("./canvas").CanvasData;
}
