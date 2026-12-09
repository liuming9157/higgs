export type CanvasNodeType = "image" | "video" | "text" | "prompt";

export interface CanvasNode {
  id: string;
  type: CanvasNodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Reference to an asset in the library (image/video nodes). */
  assetId?: string;
  url?: string;
  posterUrl?: string;
  text?: string;
  title?: string;
  z?: number;
}

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasData {
  nodes: CanvasNode[];
  viewport: CanvasViewport;
}

export const EMPTY_CANVAS: CanvasData = {
  nodes: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};

export function parseCanvasData(value: unknown): CanvasData {
  if (!value || typeof value !== "object") return { ...EMPTY_CANVAS };
  const data = value as Partial<CanvasData>;
  return {
    nodes: Array.isArray(data.nodes) ? data.nodes : [],
    viewport: {
      x: Number(data.viewport?.x ?? 0),
      y: Number(data.viewport?.y ?? 0),
      zoom: Number(data.viewport?.zoom ?? 1) || 1,
    },
  };
}

/** Create a canvas node pointing at a library asset. */
export function createAssetNode(
  asset: { id: string; kind: "image" | "video"; url: string; posterUrl?: string | null },
  position?: { x: number; y: number },
): CanvasNode {
  return {
    id: `n_${asset.id}_${Math.random().toString(36).slice(2, 8)}`,
    type: asset.kind,
    x: position?.x ?? 120,
    y: position?.y ?? 120,
    width: asset.kind === "video" ? 340 : 300,
    height: asset.kind === "video" ? 200 : 300,
    assetId: asset.id,
    url: asset.url,
    posterUrl: asset.posterUrl ?? undefined,
    z: Date.now(),
  };
}

