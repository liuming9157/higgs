"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Frame,
  Images,
  Link2,
  Maximize,
  Minus,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Type,
  Wand2,
  X,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/client-api";
import { refreshCredits } from "@/lib/credits-client";
import { useI18n } from "@/lib/i18n/provider";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { cn } from "@/lib/utils";
import { MODELS, getModel, type ModelKind } from "@/lib/models";
import {
  createAssetNode,
  createEdge,
  parseCanvasData,
  type CanvasData,
  type CanvasNode,
} from "@/lib/canvas";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { AssetItem, CanvasDetail, GenerationDetail } from "@/lib/types";

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;
const MIN_NODE_W = 120;
const MIN_NODE_H = 72;
const ASSET_DRAG_MIME = "application/x-higgs-asset";

type ResizeHandle = "e" | "s" | "se";

type DragState =
  | { mode: "pan"; startX: number; startY: number; startVX: number; startVY: number }
  | {
      mode: "node";
      nodeId: string;
      startX: number;
      startY: number;
      nodeStartX: number;
      nodeStartY: number;
    }
  | {
      mode: "resize";
      nodeId: string;
      startX: number;
      startY: number;
      startW: number;
      startH: number;
      handle: ResizeHandle;
    };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function edgePath(from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = Math.max(48, Math.abs(to.x - from.x) * 0.5);
  return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
}

export function CanvasEditor({ canvasId }: { canvasId: string }) {
  const { dict } = useI18n();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const linkRef = useRef<{ fromId: string } | null>(null);
  const loadedRef = useRef(false);
  const skipSaveRef = useRef(true);
  const pollsRef = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());
  // Generation results map 1:1 to an asset; track them so a racing poll can
  // never add the same result node twice.
  const addedAssetsRef = useRef<Set<string>>(new Set());

  const [data, setData] = useState<CanvasData>({
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  });
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  const [assetsOpen, setAssetsOpen] = useState(false);
  const [assets, setAssets] = useState<AssetItem[] | null>(null);
  const [selectedAssets, setSelectedAssets] = useState<string[]>([]);

  const [link, setLink] = useState<{ fromId: string; x: number; y: number } | null>(null);
  const [nodeGen, setNodeGen] = useState<Record<string, "processing" | "error">>({});
  const [nodeGenError, setNodeGenError] = useState<Record<string, string>>({});

  const defaultModelId = MODELS.find((m) => m.kind === "image")?.id ?? MODELS[0].id;

  /* ----------------------------- Load ---------------------------------- */
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { canvas } = await apiGet<{ canvas: CanvasDetail }>(`/api/canvases/${canvasId}`);
        if (!active) return;
        setTitle(canvas.title);
        setData(parseCanvasData(canvas.data));
        loadedRef.current = true;
      } catch {
        setError(dict.errors.generic);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasId]);

  /* --------------------------- Auto save -------------------------------- */
  useEffect(() => {
    if (!loadedRef.current) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    setSaveState("saving");
    const timer = setTimeout(async () => {
      try {
        await apiSend(`/api/canvases/${canvasId}`, "PUT", { title, data });
        setSaveState("saved");
        setTimeout(() => setSaveState("idle"), 1800);
      } catch {
        setSaveState("idle");
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [data, title, canvasId]);

  /* ---------------------- Clear polling on unmount ---------------------- */
  useEffect(() => {
    const polls = pollsRef.current;
    return () => {
      polls.forEach((timer) => clearInterval(timer));
      polls.clear();
    };
  }, []);

  const clientToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const viewport = dataRef.current.viewport;
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - viewport.x) / viewport.zoom,
      y: (clientY - rect.top - viewport.y) / viewport.zoom,
    };
  }, []);

  const zoomBy = useCallback((factor: number, originX?: number, originY?: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const mx = originX ?? (rect ? rect.width / 2 : 0);
    const my = originY ?? (rect ? rect.height / 2 : 0);
    setData((prev) => {
      const { x, y, zoom } = prev.viewport;
      const nextZoom = clamp(zoom * factor, MIN_ZOOM, MAX_ZOOM);
      const wx = (mx - x) / zoom;
      const wy = (my - y) / zoom;
      return {
        ...prev,
        viewport: { x: mx - wx * nextZoom, y: my - wy * nextZoom, zoom: nextZoom },
      };
    });
  }, []);

  /* --------------------------- Wheel zoom ------------------------------- */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      zoomBy(factor, event.clientX - rect.left, event.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  /* ------------------------- Pointer handling --------------------------- */
  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (
      target.closest("[data-node]") ||
      target.closest("[data-edge]") ||
      target.closest("[data-ui]")
    ) {
      return;
    }
    const viewport = dataRef.current.viewport;
    dragRef.current = {
      mode: "pan",
      startX: event.clientX,
      startY: event.clientY,
      startVX: viewport.x,
      startVY: viewport.y,
    };
    setSelectedId(null);
    setSelectedEdgeId(null);
    containerRef.current?.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (linkRef.current) {
      const world = clientToWorld(event.clientX, event.clientY);
      setLink({ fromId: linkRef.current.fromId, x: world.x, y: world.y });
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (drag.mode === "pan") {
      setData((prev) => ({
        ...prev,
        viewport: { ...prev.viewport, x: drag.startVX + dx, y: drag.startVY + dy },
      }));
      return;
    }

    setData((prev) => {
      const zoom = prev.viewport.zoom || 1;
      if (drag.mode === "node") {
        return {
          ...prev,
          nodes: prev.nodes.map((node) =>
            node.id === drag.nodeId
              ? {
                  ...node,
                  x: Math.round(drag.nodeStartX + dx / zoom),
                  y: Math.round(drag.nodeStartY + dy / zoom),
                }
              : node,
          ),
        };
      }
      // resize
      return {
        ...prev,
        nodes: prev.nodes.map((node) => {
          if (node.id !== drag.nodeId) return node;
          const next = { ...node };
          if (drag.handle === "e" || drag.handle === "se") {
            next.width = Math.max(MIN_NODE_W, Math.round(drag.startW + dx / zoom));
          }
          if (drag.handle === "s" || drag.handle === "se") {
            next.height = Math.max(MIN_NODE_H, Math.round(drag.startH + dy / zoom));
          }
          return next;
        }),
      };
    });
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (linkRef.current) {
      const { fromId } = linkRef.current;
      const el = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
      const targetNode = el?.closest("[data-node]") as HTMLElement | null;
      const toId = targetNode?.getAttribute("data-node-id");
      if (toId && toId !== fromId) {
        setData((prev) =>
          prev.edges.some((edge) => edge.from === fromId && edge.to === toId)
            ? prev
            : { ...prev, edges: [...prev.edges, createEdge(fromId, toId)] },
        );
      }
      linkRef.current = null;
      setLink(null);
    }
    dragRef.current = null;
    try {
      containerRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  }

  function onNodePointerDown(event: ReactPointerEvent<HTMLDivElement>, node: CanvasNode) {
    if (event.button !== 0) return;
    event.stopPropagation();
    setSelectedId(node.id);
    setSelectedEdgeId(null);
    setData((prev) => ({
      ...prev,
      nodes: prev.nodes.map((item) =>
        item.id === node.id ? { ...item, z: Date.now() } : item,
      ),
    }));
    dragRef.current = {
      mode: "node",
      nodeId: node.id,
      startX: event.clientX,
      startY: event.clientY,
      nodeStartX: node.x,
      nodeStartY: node.y,
    };
    containerRef.current?.setPointerCapture(event.pointerId);
  }

  function onResizeStart(
    event: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode,
    handle: ResizeHandle,
  ) {
    if (event.button !== 0) return;
    event.stopPropagation();
    setSelectedId(node.id);
    dragRef.current = {
      mode: "resize",
      nodeId: node.id,
      startX: event.clientX,
      startY: event.clientY,
      startW: node.width,
      startH: node.height,
      handle,
    };
    containerRef.current?.setPointerCapture(event.pointerId);
  }

  function onConnectorDown(event: ReactPointerEvent<HTMLElement>, node: CanvasNode) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const world = clientToWorld(event.clientX, event.clientY);
    linkRef.current = { fromId: node.id };
    setLink({ fromId: node.id, x: world.x, y: world.y });
    containerRef.current?.setPointerCapture(event.pointerId);
  }

  /* --------------------------- Keyboard -------------------------------- */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable;
      if (typing) return;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d" && selectedId) {
        event.preventDefault();
        duplicateNode(selectedId);
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        if (selectedId) {
          event.preventDefault();
          deleteNode(selectedId);
        } else if (selectedEdgeId) {
          event.preventDefault();
          deleteEdge(selectedEdgeId);
        }
      }
      if (event.key === "Escape") {
        setSelectedId(null);
        setSelectedEdgeId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, selectedEdgeId]);

  /* ---------------------------- Node ops ------------------------------- */
  function centerWorld() {
    const rect = containerRef.current?.getBoundingClientRect();
    const viewport = dataRef.current.viewport;
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (rect.width / 2 - viewport.x) / viewport.zoom,
      y: (rect.height / 2 - viewport.y) / viewport.zoom,
    };
  }

  function addNode(partial: Partial<CanvasNode> & { type: CanvasNode["type"] }) {
    const center = centerWorld();
    const width = partial.width ?? (partial.type === "text" ? 260 : partial.type === "prompt" ? 300 : 300);
    const height =
      partial.height ?? (partial.type === "text" ? 150 : partial.type === "prompt" ? 230 : 220);
    const node: CanvasNode = {
      id: `n_${Math.random().toString(36).slice(2, 10)}`,
      x: Math.round(center.x - width / 2),
      y: Math.round(center.y - height / 2),
      width,
      height,
      z: Date.now(),
      ...partial,
    };
    setData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
    setSelectedId(node.id);
  }

  function deleteNode(id: string) {
    setData((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((node) => node.id !== id),
      edges: prev.edges.filter((edge) => edge.from !== id && edge.to !== id),
    }));
    setSelectedId((current) => (current === id ? null : current));
    const timer = pollsRef.current.get(id);
    if (timer) {
      clearInterval(timer);
      pollsRef.current.delete(id);
    }
  }

  function duplicateNode(id: string) {
    const source = dataRef.current.nodes.find((node) => node.id === id);
    if (!source) return;
    const clone: CanvasNode = {
      ...source,
      id: `n_${Math.random().toString(36).slice(2, 10)}`,
      x: source.x + 32,
      y: source.y + 32,
      z: Date.now(),
    };
    setData((prev) => ({ ...prev, nodes: [...prev.nodes, clone] }));
    setSelectedId(clone.id);
  }

  function deleteEdge(id: string) {
    setData((prev) => ({ ...prev, edges: prev.edges.filter((edge) => edge.id !== id) }));
    setSelectedEdgeId((current) => (current === id ? null : current));
  }

  function updateNode(id: string, patch: Partial<CanvasNode>) {
    setData((prev) => ({
      ...prev,
      nodes: prev.nodes.map((node) => (node.id === id ? { ...node, ...patch } : node)),
    }));
  }

  function resetView() {
    setData((prev) => ({ ...prev, viewport: { x: 0, y: 0, zoom: 1 } }));
  }

  function fitView() {
    const rect = containerRef.current?.getBoundingClientRect();
    const nodes = dataRef.current.nodes;
    if (!rect || nodes.length === 0) {
      resetView();
      return;
    }
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const xe = nodes.map((n) => n.x + n.width);
    const ye = nodes.map((n) => n.y + n.height);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xe);
    const maxY = Math.max(...ye);
    const pad = 100;
    const zoom = clamp(
      Math.min(rect.width / (maxX - minX + pad), rect.height / (maxY - minY + pad)),
      MIN_ZOOM,
      1.4,
    );
    setData((prev) => ({
      ...prev,
      viewport: {
        zoom,
        x: rect.width / 2 - ((minX + maxX) / 2) * zoom,
        y: rect.height / 2 - ((minY + maxY) / 2) * zoom,
      },
    }));
  }

  /* --------------------------- Assets panel ---------------------------- */
  async function toggleAssetsPanel() {
    setAssetsOpen((open) => !open);
    if (assets) return;
    try {
      const result = await apiGet<{ assets: AssetItem[] }>("/api/assets");
      setAssets(result.assets);
    } catch {
      setAssets([]);
    }
  }

  function addAssetNode(asset: AssetItem, position?: { x: number; y: number }) {
    const node = createAssetNode(
      { id: asset.id, kind: asset.kind, url: asset.url, posterUrl: asset.posterUrl },
      position,
    );
    setData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
    setSelectedId(node.id);
  }

  function addAssetsBulk(list: AssetItem[]) {
    if (list.length === 0) return;
    const center = centerWorld();
    const newNodes: CanvasNode[] = list.map((asset, index) => {
      const width = asset.kind === "video" ? 340 : 280;
      const height = asset.kind === "video" ? 200 : 280;
      return {
        ...createAssetNode(
          { id: asset.id, kind: asset.kind, url: asset.url, posterUrl: asset.posterUrl },
          {
            x: Math.round(center.x - width / 2 + (index % 3) * 48),
            y: Math.round(center.y - height / 2 + Math.floor(index / 3) * 48),
          },
        ),
        width,
        height,
      };
    });
    setData((prev) => ({ ...prev, nodes: [...prev.nodes, ...newNodes] }));
    setSelectedId(newNodes[newNodes.length - 1].id);
    setSelectedAssets([]);
  }

  function toggleAssetSelection(id: string) {
    setSelectedAssets((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function onAssetDrop(event: ReactDragEvent<HTMLDivElement>) {
    event.preventDefault();
    const id = event.dataTransfer.getData(ASSET_DRAG_MIME);
    if (!id || !assets) return;
    const asset = assets.find((item) => item.id === id);
    if (!asset) return;
    const world = clientToWorld(event.clientX, event.clientY);
    const width = asset.kind === "video" ? 340 : 300;
    const height = asset.kind === "video" ? 200 : 300;
    addAssetNode(asset, {
      x: Math.round(world.x - width / 2),
      y: Math.round(world.y - height / 2),
    });
  }

  /* ----------------------- Generate from prompt node ------------------- */
  async function generateFromNode(node: CanvasNode) {
    const prompt = (node.text ?? "").trim();
    if (!prompt) {
      setError(dict.canvas.promptEmpty);
      return;
    }
    const model = getModel(node.model ?? defaultModelId) ?? MODELS[0];
    setError(null);
    setNodeGen((prev) => ({ ...prev, [node.id]: "processing" }));
    setNodeGenError((prev) => {
      const next = { ...prev };
      delete next[node.id];
      return next;
    });

    // Nodes connected into this prompt become reference media.
    const incoming = dataRef.current.edges
      .filter((edge) => edge.to === node.id)
      .map((edge) => dataRef.current.nodes.find((item) => item.id === edge.from))
      .filter((item): item is CanvasNode => Boolean(item));
    const referenceImages = incoming
      .filter((item) => item.type === "image" && item.url)
      .map((item) => item.url as string)
      .slice(0, 8);
    const referenceVideos =
      model.kind === "video"
        ? incoming
            .filter((item) => item.type === "video" && item.url)
            .map((item) => item.url as string)
            .slice(0, 4)
        : [];

    try {
      const result = await apiSend<{ generation: GenerationDetail; credits: number }>(
        "/api/generate",
        "POST",
        {
          kind: model.kind,
          model: model.id,
          prompt,
          aspectRatio: model.aspectRatios[0],
          resolution: model.resolutions?.[0],
          duration: model.durations?.[0],
          referenceImages,
          referenceVideos,
        },
      );
      refreshCredits({ credits: result.credits });
      pollNodeGeneration(node.id, result.generation.id, model.kind);
    } catch (err) {
      setNodeGen((prev) => ({ ...prev, [node.id]: "error" }));
      setNodeGenError((prev) => ({
        ...prev,
        [node.id]: err instanceof Error ? err.message : dict.canvas.generationFailed,
      }));
    }
  }

  function pollNodeGeneration(nodeId: string, generationId: string, kind: ModelKind) {
    // Guards against overlapping ticks (slow requests) finalising twice.
    let finished = false;
    const stop = () => {
      const timer = pollsRef.current.get(nodeId);
      if (timer) clearInterval(timer);
      pollsRef.current.delete(nodeId);
    };

    const tick = async () => {
      if (finished) return;
      try {
        const dataRes = await apiGet<{ generation: GenerationDetail; asset: AssetItem | null }>(
          `/api/generations/${generationId}`,
        );
        if (finished) return;
        if (dataRes.generation.status === "succeeded" && dataRes.asset) {
          finished = true;
          stop();
          setNodeGen((prev) => {
            const next = { ...prev };
            delete next[nodeId];
            return next;
          });
          addGeneratedNode(nodeId, dataRes.asset, kind);
        } else if (dataRes.generation.status === "succeeded") {
          finished = true;
          stop();
          setNodeGen((prev) => ({ ...prev, [nodeId]: "error" }));
          setNodeGenError((prev) => ({
            ...prev,
            [nodeId]: dict.canvas.generationFailed,
          }));
        } else if (dataRes.generation.status === "failed") {
          finished = true;
          stop();
          setNodeGen((prev) => ({ ...prev, [nodeId]: "error" }));
          setNodeGenError((prev) => ({
            ...prev,
            [nodeId]: dataRes.generation.error ?? dict.canvas.generationFailed,
          }));
        }
      } catch {
        /* keep polling */
      }
    };

    const existing = pollsRef.current.get(nodeId);
    if (existing) clearInterval(existing);
    void tick();
    const timer = setInterval(tick, 2500);
    pollsRef.current.set(nodeId, timer);
  }

  function addGeneratedNode(sourceNodeId: string, asset: AssetItem, kind: ModelKind) {
    if (addedAssetsRef.current.has(asset.id)) return;
    addedAssetsRef.current.add(asset.id);

    const source = dataRef.current.nodes.find((node) => node.id === sourceNodeId);
    const width = kind === "video" ? 360 : 320;
    const height = kind === "video" ? 220 : 320;
    const node: CanvasNode = {
      id: `n_gen_${Math.random().toString(36).slice(2, 9)}`,
      type: kind,
      x: Math.round((source?.x ?? 200) + (source?.width ?? 300) + 70),
      y: Math.round(source?.y ?? 200),
      width,
      height,
      assetId: asset.id,
      url: asset.url,
      posterUrl: asset.posterUrl ?? undefined,
      z: Date.now(),
    };
    setData((prev) => {
      if (prev.nodes.some((item) => item.assetId === asset.id)) return prev;
      const exists = prev.edges.some((edge) => edge.from === sourceNodeId && edge.to === node.id);
      return {
        ...prev,
        nodes: [...prev.nodes, node],
        edges: exists ? prev.edges : [...prev.edges, createEdge(sourceNodeId, node.id)],
      };
    });
    setSelectedId(node.id);
  }

  const { nodes, edges, viewport } = data;
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const linkSource = link ? nodeMap.get(link.fromId) : undefined;

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
        <Spinner className="h-6 w-6 text-violet-400" />
      </div>
    );
  }

  if (error && nodes.length === 0) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] flex-col items-center justify-center gap-3">
        <p className="text-sm text-zinc-400">{error}</p>
        <Button variant="secondary" onClick={() => router.push("/canvas")}>
          {dict.canvas.backToCanvases}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#0b0b12] px-3 py-2">
        <Link
          href="/canvas"
          className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-zinc-400 transition hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">{dict.canvas.backToCanvases}</span>
        </Link>

        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={dict.canvas.namePlaceholder}
          className="w-40 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-white outline-none transition hover:border-white/10 focus:border-violet-400/50 focus:bg-white/5 sm:w-56"
        />

        <span className="text-[11px] text-zinc-500">
          {saveState === "saving" ? dict.canvas.saving : saveState === "saved" ? dict.canvas.savedAt : ""}
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button
            variant={assetsOpen ? "primary" : "secondary"}
            size="sm"
            onClick={toggleAssetsPanel}
          >
            <Images className="h-3.5 w-3.5" />
            {dict.canvas.assetsPanel}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => addNode({ type: "text", text: "", width: 260, height: 150 })}
          >
            <Type className="h-3.5 w-3.5" />
            {dict.canvas.addText}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => addNode({ type: "prompt", text: "", width: 300, height: 230 })}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {dict.canvas.addPrompt}
          </Button>

          <div className="ml-2 flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-1">
            <button
              onClick={() => zoomBy(0.85)}
              className="rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              aria-label={dict.canvas.zoomOut}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[42px] text-center text-[11px] text-zinc-400">
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button
              onClick={() => zoomBy(1.18)}
              className="rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              aria-label={dict.canvas.zoomIn}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={fitView}
              className="rounded p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              aria-label={dict.canvas.fitView}
            >
              <Maximize className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Canvas */}
      <div className="relative flex-1 overflow-hidden">
        {/* Assets side panel */}
        {assetsOpen && (
          <div
            data-ui
            className="absolute left-3 top-3 bottom-3 z-20 flex w-60 flex-col rounded-2xl border border-white/10 bg-[#0d0d15]/95 p-3 shadow-2xl shadow-black/50 backdrop-blur"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Images className="h-3.5 w-3.5 text-violet-300" />
                {dict.canvas.assetsPanel}
              </span>
              <button
                onClick={() => setAssetsOpen(false)}
                className="rounded p-1 text-zinc-500 hover:bg-white/10 hover:text-white"
                aria-label={dict.common.close}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mb-2 text-[10px] leading-relaxed text-zinc-500">
              {dict.canvas.dragAssetsHint}
            </p>

            {!assets ? (
              <div className="flex flex-1 items-center justify-center">
                <Spinner className="h-5 w-5 text-violet-400" />
              </div>
            ) : assets.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">{dict.canvas.noAssets}</p>
            ) : (
              <>
                <div className="mb-2 flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      setSelectedAssets(
                        selectedAssets.length === assets.length ? [] : assets.map((a) => a.id),
                      )
                    }
                    className="rounded-md px-1.5 py-1 text-[10px] text-zinc-400 hover:bg-white/10 hover:text-white"
                  >
                    {selectedAssets.length === assets.length
                      ? dict.canvas.clearSelection
                      : dict.canvas.selectAll}
                  </button>
                  <button
                    onClick={() => addAssetsBulk(assets)}
                    className="rounded-md px-1.5 py-1 text-[10px] text-zinc-400 hover:bg-white/10 hover:text-white"
                  >
                    {dict.canvas.addAllAssets}
                  </button>
                  {selectedAssets.length > 0 && (
                    <button
                      onClick={() =>
                        addAssetsBulk(assets.filter((a) => selectedAssets.includes(a.id)))
                      }
                      className="ml-auto rounded-md bg-violet-500/20 px-2 py-1 text-[10px] font-medium text-violet-200 hover:bg-violet-500/30"
                    >
                      {dict.canvas.addSelected} ({selectedAssets.length})
                    </button>
                  )}
                </div>

                <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto pr-1">
                  {assets.map((asset) => {
                    const checked = selectedAssets.includes(asset.id);
                    return (
                      <div
                        key={asset.id}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData(ASSET_DRAG_MIME, asset.id);
                          event.dataTransfer.effectAllowed = "copy";
                        }}
                        onClick={() => addAssetNode(asset)}
                        className={cn(
                          "group relative aspect-square cursor-grab overflow-hidden rounded-lg border bg-[#0d0d15] transition active:cursor-grabbing",
                          checked
                            ? "border-violet-400 ring-2 ring-violet-500/30"
                            : "border-white/10 hover:border-violet-400/50",
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={asset.kind === "video" ? asset.posterUrl ?? asset.url : asset.url}
                          alt={asset.prompt ?? "asset"}
                          draggable={false}
                          className="h-full w-full object-cover"
                        />
                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleAssetSelection(asset.id);
                          }}
                          className={cn(
                            "absolute left-1 top-1 flex h-4 w-4 items-center justify-center rounded border transition",
                            checked
                              ? "border-violet-400 bg-violet-500 text-white"
                              : "border-white/40 bg-black/40 text-transparent hover:border-white",
                          )}
                          aria-label={checked ? dict.canvas.clearSelection : dict.canvas.selectAll}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1.5 py-0.5 text-[9px] text-white/80">
                          {asset.kind}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        <div
          ref={containerRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
          }}
          onDrop={onAssetDrop}
          className="absolute inset-0 touch-none bg-[#080810]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.055) 1px, transparent 1px)",
            backgroundSize: `${40 * viewport.zoom}px ${40 * viewport.zoom}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            cursor: dragRef.current?.mode === "pan" ? "grabbing" : "grab",
          }}
        >
          {/* Connections overlay (screen-space so lines stay crisp and unclipped) */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            <defs>
              <marker
                id="canvas-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="rgba(167,139,250,0.85)" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const from = nodeMap.get(edge.from);
              const to = nodeMap.get(edge.to);
              if (!from || !to) return null;
              const s = {
                x: (from.x + from.width) * viewport.zoom + viewport.x,
                y: (from.y + from.height / 2) * viewport.zoom + viewport.y,
              };
              const t = {
                x: to.x * viewport.zoom + viewport.x,
                y: (to.y + to.height / 2) * viewport.zoom + viewport.y,
              };
              const d = edgePath(s, t);
              const isSelected = selectedEdgeId === edge.id;
              return (
                <g key={edge.id}>
                  <path
                    data-edge
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    style={{ pointerEvents: "stroke" }}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      setSelectedEdgeId(edge.id);
                      setSelectedId(null);
                    }}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={isSelected ? "#c4b5fd" : "rgba(167,139,250,0.55)"}
                    strokeWidth={isSelected ? 2.6 : 1.8}
                    markerEnd="url(#canvas-arrow)"
                  />
                </g>
              );
            })}
            {link && linkSource && (
              <path
                d={edgePath(
                  {
                    x: (linkSource.x + linkSource.width) * viewport.zoom + viewport.x,
                    y: (linkSource.y + linkSource.height / 2) * viewport.zoom + viewport.y,
                  },
                  {
                    x: link.x * viewport.zoom + viewport.x,
                    y: link.y * viewport.zoom + viewport.y,
                  },
                )}
                fill="none"
                stroke="rgba(196,181,253,0.9)"
                strokeWidth={2}
                strokeDasharray="6 5"
                markerEnd="url(#canvas-arrow)"
              />
            )}
          </svg>

          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
              transformOrigin: "0 0",
            }}
          >
            {nodes.map((node) => (
              <CanvasNodeView
                key={node.id}
                node={node}
                selected={selectedId === node.id}
                dict={dict}
                modelOptions={MODELS}
                defaultModelId={defaultModelId}
                genStatus={nodeGen[node.id]}
                genError={nodeGenError[node.id]}
                onPointerDown={(event) => onNodePointerDown(event, node)}
                onResizeStart={(event, handle) => onResizeStart(event, node, handle)}
                onStartLink={(event) => onConnectorDown(event, node)}
                onDelete={() => deleteNode(node.id)}
                onDuplicate={() => duplicateNode(node.id)}
                onChangeText={(text) => updateNode(node.id, { text })}
                onModelChange={(model) => updateNode(node.id, { model })}
                onGenerate={() => generateFromNode(node)}
              />
            ))}
          </div>

          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5">
                <Frame className="h-6 w-6 text-zinc-600" />
              </div>
              <p className="text-sm text-zinc-500">{dict.canvas.emptyCanvasHint}</p>
              <p className="text-[11px] text-zinc-600">{dict.canvas.help}</p>
            </div>
          )}
        </div>

        {selectedEdgeId && (
          <div
            data-ui
            className="absolute bottom-12 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-1.5 text-xs text-zinc-300 backdrop-blur"
          >
            <Link2 className="h-3.5 w-3.5 text-violet-300" />
            <button
              onClick={() => deleteEdge(selectedEdgeId)}
              className="flex items-center gap-1 font-medium text-red-300 hover:text-red-200"
            >
              <Trash2 className="h-3 w-3" />
              {dict.canvas.deleteEdge}
            </button>
          </div>
        )}

        {error && nodes.length > 0 && (
          <div
            data-ui
            className="absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-red-500/25 bg-red-950/80 px-3 py-1.5 text-xs text-red-200 backdrop-blur"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
            <button
              onClick={() => setError(null)}
              className="rounded p-0.5 text-red-300 hover:bg-white/10 hover:text-white"
              aria-label={dict.common.close}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-black/50 px-3 py-1 text-[11px] text-zinc-500 backdrop-blur">
          {dict.canvas.help} · {dict.canvas.connectorHint}
        </div>
      </div>
    </div>
  );
}

function CanvasNodeView({
  node,
  selected,
  dict,
  modelOptions,
  defaultModelId,
  genStatus,
  genError,
  onPointerDown,
  onResizeStart,
  onStartLink,
  onDelete,
  onDuplicate,
  onChangeText,
  onModelChange,
  onGenerate,
}: {
  node: CanvasNode;
  selected: boolean;
  dict: Dictionary;
  modelOptions: typeof MODELS;
  defaultModelId: string;
  genStatus?: "processing" | "error";
  genError?: string;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onResizeStart: (event: ReactPointerEvent<HTMLDivElement>, handle: ResizeHandle) => void;
  onStartLink: (event: ReactPointerEvent<HTMLElement>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onChangeText: (text: string) => void;
  onModelChange: (model: string) => void;
  onGenerate: () => void;
}) {
  const isText = node.type === "text" || node.type === "prompt";
  const isPrompt = node.type === "prompt";
  const isVideo = node.type === "video";
  const generating = genStatus === "processing";

  return (
    <div
      data-node
      data-node-id={node.id}
      onPointerDown={isText ? undefined : onPointerDown}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
        zIndex: node.z ?? 1,
      }}
      className={cn(
        "group absolute select-none rounded-xl border bg-[#0d0d15] shadow-2xl shadow-black/40 overflow-visible",
        selected ? "border-violet-400 ring-2 ring-violet-500/30" : "border-white/10",
      )}
    >
      {isText ? (
        <div className="flex h-full flex-col overflow-hidden rounded-xl">
          <div
            onPointerDown={onPointerDown}
            className="flex h-7 shrink-0 cursor-move items-center gap-1 border-b border-white/10 bg-white/[0.04] px-2"
          >
            <span className="flex items-center gap-1 text-[9px] font-medium uppercase tracking-wide text-zinc-400">
              {isPrompt ? <Sparkles className="h-2.5 w-2.5" /> : <Type className="h-2.5 w-2.5" />}
              {node.type}
            </span>
            <div className="ml-auto flex items-center gap-0.5">
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onDuplicate();
                }}
                onPointerDown={(event) => event.stopPropagation()}
                title={dict.canvas.duplicate}
                className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:text-white group-hover:opacity-100"
              >
                <Copy className="h-3 w-3" />
              </button>
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete();
                }}
                onPointerDown={(event) => event.stopPropagation()}
                title={dict.canvas.deleteNode}
                className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:text-red-300 group-hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          <textarea
            value={node.text ?? ""}
            onChange={(event) => onChangeText(event.target.value)}
            onPointerDown={(event) => event.stopPropagation()}
            placeholder={isPrompt ? dict.studio.promptPlaceholder : dict.canvas.textPlaceholder}
            className={cn(
              "min-h-0 flex-1 resize-none bg-transparent p-2.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600",
              isPrompt && "bg-gradient-to-br from-violet-500/10 to-fuchsia-500/5",
            )}
          />

          {isPrompt && (
            <div
              onPointerDown={(event) => event.stopPropagation()}
              className="flex shrink-0 items-center gap-1.5 border-t border-white/10 bg-white/[0.03] px-2 py-1.5"
            >
              <select
                value={node.model ?? defaultModelId}
                onChange={(event) => onModelChange(event.target.value)}
                className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#14141c] px-1.5 py-1 text-[10px] text-zinc-200 outline-none"
                aria-label={dict.studio.model}
              >
                {modelOptions.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
              <button
                onClick={onGenerate}
                disabled={generating}
                className="flex items-center gap-1 rounded-md bg-gradient-to-r from-violet-500 to-fuchsia-500 px-2 py-1 text-[10px] font-medium text-white transition hover:from-violet-400 hover:to-fuchsia-400 disabled:opacity-60"
              >
                {generating ? <Spinner className="h-3 w-3" /> : <Wand2 className="h-3 w-3" />}
                {generating ? dict.canvas.generatingNode : dict.canvas.generate}
              </button>
            </div>
          )}

          {genStatus === "error" && (
            <div className="flex items-center gap-1 border-t border-red-500/20 bg-red-500/10 px-2 py-1 text-[9px] text-red-300">
              <AlertCircle className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{genError ?? dict.canvas.generationFailed}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="absolute inset-0 overflow-hidden rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={isVideo ? node.posterUrl ?? node.url : node.url}
            alt={node.assetId ?? node.type}
            draggable={false}
            className="pointer-events-none h-full w-full object-cover"
          />
          {isVideo && (
            <span className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 rounded-md bg-black/50 px-1.5 py-0.5 text-[9px] text-white backdrop-blur">
              <Play className="h-2.5 w-2.5 fill-white" />
              VIDEO
            </span>
          )}
          {selected && (
            <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onDuplicate();
                }}
                onPointerDown={(event) => event.stopPropagation()}
                title={dict.canvas.duplicate}
                className="rounded-lg bg-black/60 p-1.5 text-white backdrop-blur transition hover:bg-violet-500/80"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete();
                }}
                onPointerDown={(event) => event.stopPropagation()}
                title={dict.canvas.deleteNode}
                className="rounded-lg bg-black/60 p-1.5 text-white backdrop-blur transition hover:bg-red-500/80"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {generating && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 text-[10px] text-violet-200 backdrop-blur-sm">
          <Spinner className="h-4 w-4" />
          {dict.canvas.generatingNode}
        </div>
      )}

      {/* Output connector */}
      <button
        type="button"
        title={dict.canvas.connect}
        onPointerDown={onStartLink}
        className={cn(
          "absolute top-1/2 h-3 w-3 -translate-y-1/2 translate-x-1/2 rounded-full border-2 border-violet-300 bg-[#0d0d15] transition",
          selected
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100",
        )}
        style={{ right: 0 }}
        aria-label={dict.canvas.connect}
      />
      {/* Input connector (visual anchor) */}
      <span
        className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-violet-300/60 bg-[#0d0d15]"
        style={{ left: 0 }}
      />

      {/* Resize handles */}
      {selected && (
        <>
          <div
            onPointerDown={(event) => onResizeStart(event, "e")}
            className="absolute -right-1 top-1/2 h-6 w-2 -translate-y-1/2 cursor-ew-resize rounded bg-violet-400/80"
          />
          <div
            onPointerDown={(event) => onResizeStart(event, "s")}
            className="absolute -bottom-1 left-1/2 h-2 w-6 -translate-x-1/2 cursor-ns-resize rounded bg-violet-400/80"
          />
          <div
            onPointerDown={(event) => onResizeStart(event, "se")}
            className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize rounded-sm bg-violet-400"
          />
        </>
      )}
    </div>
  );
}
