"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Frame,
  ImageIcon,
  Maximize,
  Minus,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Type,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { parseCanvasData, type CanvasData, type CanvasNode } from "@/lib/canvas";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import type { AssetItem, CanvasDetail } from "@/lib/types";

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;

type DragState =
  | { mode: "pan"; startX: number; startY: number; startVX: number; startVY: number }
  | {
      mode: "node";
      nodeId: string;
      startX: number;
      startY: number;
      nodeStartX: number;
      nodeStartY: number;
    };

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function CanvasEditor({ canvasId }: { canvasId: string }) {
  const { dict } = useI18n();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const loadedRef = useRef(false);
  const skipSaveRef = useRef(true);

  const [data, setData] = useState<CanvasData>({ nodes: [], viewport: { x: 0, y: 0, zoom: 1 } });
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [assets, setAssets] = useState<AssetItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    if (target.closest("[data-node]")) return;
    dragRef.current = {
      mode: "pan",
      startX: event.clientX,
      startY: event.clientY,
      startVX: data.viewport.x,
      startVY: data.viewport.y,
    };
    setSelectedId(null);
    containerRef.current?.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (drag.mode === "pan") {
      setData((prev) => ({
        ...prev,
        viewport: { ...prev.viewport, x: drag.startVX + dx, y: drag.startVY + dy },
      }));
    } else {
      setData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((node) =>
          node.id === drag.nodeId
            ? {
                ...node,
                x: drag.nodeStartX + dx / prev.viewport.zoom,
                y: drag.nodeStartY + dy / prev.viewport.zoom,
              }
            : node,
        ),
      }));
    }
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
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

  /* --------------------------- Keyboard -------------------------------- */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;
      if (typing) return;
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        deleteNode(selectedId);
      }
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  /* ---------------------------- Node ops ------------------------------- */
  function centerWorld() {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (rect.width / 2 - data.viewport.x) / data.viewport.zoom,
      y: (rect.height / 2 - data.viewport.y) / data.viewport.zoom,
    };
  }

  function addNode(partial: Partial<CanvasNode> & { type: CanvasNode["type"] }) {
    const center = centerWorld();
    const width = partial.width ?? (partial.type === "text" ? 260 : 300);
    const height = partial.height ?? (partial.type === "text" ? 140 : 220);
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
    setPickerOpen(false);
  }

  function deleteNode(id: string) {
    setData((prev) => ({ ...prev, nodes: prev.nodes.filter((node) => node.id !== id) }));
    setSelectedId((current) => (current === id ? null : current));
  }

  function updateNodeText(id: string, text: string) {
    setData((prev) => ({
      ...prev,
      nodes: prev.nodes.map((node) => (node.id === id ? { ...node, text } : node)),
    }));
  }

  function resetView() {
    setData((prev) => ({ ...prev, viewport: { x: 0, y: 0, zoom: 1 } }));
  }

  function fitView() {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || data.nodes.length === 0) {
      resetView();
      return;
    }
    const xs = data.nodes.map((n) => n.x);
    const ys = data.nodes.map((n) => n.y);
    const xe = data.nodes.map((n) => n.x + n.width);
    const ye = data.nodes.map((n) => n.y + n.height);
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

  async function openPicker() {
    setPickerOpen(true);
    if (assets) return;
    try {
      const result = await apiGet<{ assets: AssetItem[] }>("/api/assets");
      setAssets(result.assets);
    } catch {
      setAssets([]);
    }
  }

  const { nodes, viewport } = data;

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
        <Spinner className="h-6 w-6 text-violet-400" />
      </div>
    );
  }

  if (error) {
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
          <Button variant="secondary" size="sm" onClick={openPicker}>
            <ImageIcon className="h-3.5 w-3.5" />
            {dict.canvas.addImage}
          </Button>
          <Button variant="secondary" size="sm" onClick={openPicker}>
            <Play className="h-3.5 w-3.5" />
            {dict.canvas.addVideo}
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
            onClick={() => addNode({ type: "prompt", text: "", width: 300, height: 190 })}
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
        <div
          ref={containerRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="absolute inset-0 touch-none bg-[#080810]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.055) 1px, transparent 1px)",
            backgroundSize: `${40 * viewport.zoom}px ${40 * viewport.zoom}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            cursor: dragRef.current?.mode === "pan" ? "grabbing" : "grab",
          }}
        >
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
                onPointerDown={(event) => onNodePointerDown(event, node)}
                onDelete={() => deleteNode(node.id)}
                onChangeText={(text) => updateNodeText(node.id, text)}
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

        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-white/10 bg-black/50 px-3 py-1 text-[11px] text-zinc-500 backdrop-blur">
          {dict.canvas.help}
        </div>
      </div>

      {/* Asset picker */}
      <Modal open={pickerOpen} onClose={() => setPickerOpen(false)} title={dict.canvas.pickAsset} className="max-w-2xl">
        {!assets ? (
          <div className="flex justify-center py-10">
            <Spinner className="h-5 w-5 text-violet-400" />
          </div>
        ) : assets.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500">{dict.canvas.noAssets}</p>
        ) : (
          <div className="grid max-h-[60vh] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
            {assets.map((asset) => (
              <button
                key={asset.id}
                onClick={() =>
                  addNode({
                    type: asset.kind,
                    assetId: asset.id,
                    url: asset.url,
                    posterUrl: asset.posterUrl ?? undefined,
                    width: asset.kind === "video" ? 340 : 300,
                    height: asset.kind === "video" ? 200 : 300,
                  })
                }
                className="group relative aspect-square overflow-hidden rounded-lg border border-white/10 bg-[#0d0d15] transition hover:border-violet-400/50"
              >
                {asset.kind === "video" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={asset.posterUrl ?? asset.url}
                    alt={asset.prompt ?? "asset"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={asset.url} alt={asset.prompt ?? "asset"} className="h-full w-full object-cover" />
                )}
                <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1.5 py-1 text-[9px] text-white/80">
                  {asset.kind}
                </span>
              </button>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

function CanvasNodeView({
  node,
  selected,
  onPointerDown,
  onDelete,
  onChangeText,
}: {
  node: CanvasNode;
  selected: boolean;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onDelete: () => void;
  onChangeText: (text: string) => void;
}) {
  const isText = node.type === "text" || node.type === "prompt";

  return (
    <div
      data-node
      onPointerDown={isText ? undefined : onPointerDown}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
        zIndex: node.z ?? 1,
      }}
      className={cn(
        "group absolute select-none overflow-hidden rounded-xl border bg-[#0d0d15] shadow-2xl shadow-black/40",
        selected ? "border-violet-400 ring-2 ring-violet-500/30" : "border-white/10",
      )}
    >
      {isText ? (
        <div className="flex h-full flex-col">
          <div
            onPointerDown={onPointerDown}
            className="flex h-7 shrink-0 cursor-move items-center justify-between border-b border-white/10 bg-white/[0.04] px-2"
          >
            <span className="flex items-center gap-1 text-[9px] font-medium uppercase tracking-wide text-zinc-400">
              {node.type === "prompt" ? <Sparkles className="h-2.5 w-2.5" /> : <Type className="h-2.5 w-2.5" />}
              {node.type}
            </span>
            <button
              onClick={onDelete}
              className="rounded p-0.5 text-zinc-500 opacity-0 transition hover:text-red-300 group-hover:opacity-100"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
          <textarea
            value={node.text ?? ""}
            onChange={(event) => onChangeText(event.target.value)}
            onPointerDown={(event) => event.stopPropagation()}
            placeholder={node.type === "prompt" ? "Prompt…" : "Text…"}
            className={cn(
              "h-full w-full resize-none bg-transparent p-2.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600",
              node.type === "prompt" && "bg-gradient-to-br from-violet-500/10 to-fuchsia-500/5",
            )}
          />
        </div>
      ) : (
        <>
          {node.type === "video" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={node.posterUrl ?? node.url}
              alt={node.assetId ?? "video"}
              draggable={false}
              className="pointer-events-none h-full w-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={node.url}
              alt={node.assetId ?? "image"}
              draggable={false}
              className="pointer-events-none h-full w-full object-cover"
            />
          )}
          {node.type === "video" && (
            <span className="pointer-events-none absolute left-2 top-2 flex items-center gap-1 rounded-md bg-black/50 px-1.5 py-0.5 text-[9px] text-white backdrop-blur">
              <Play className="h-2.5 w-2.5 fill-white" />
              VIDEO
            </span>
          )}
          {selected && (
            <button
              onClick={onDelete}
              className="absolute right-1.5 top-1.5 rounded-lg bg-black/60 p-1.5 text-white backdrop-blur transition hover:bg-red-500/80"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </>
      )}
    </div>
  );
}
