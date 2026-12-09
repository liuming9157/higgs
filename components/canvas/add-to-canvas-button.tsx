"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Frame, Plus, Check } from "lucide-react";
import { apiGet, apiSend } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { createAssetNode, parseCanvasData, type CanvasData } from "@/lib/canvas";
import type { CanvasDetail, CanvasListItem } from "@/lib/types";

interface AssetLike {
  id: string;
  kind: "image" | "video";
  url: string;
  posterUrl?: string | null;
}

export function AddToCanvasButton({
  asset,
  label,
  variant = "secondary",
  size = "sm",
  className,
}: {
  asset: AssetLike;
  label?: string;
  variant?: "secondary" | "outline" | "ghost" | "primary";
  size?: "sm" | "md";
  className?: string;
}) {
  const { dict } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [canvases, setCanvases] = useState<CanvasListItem[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setOpen(true);
    setError(null);
    if (canvases) return;
    try {
      const data = await apiGet<{ canvases: CanvasListItem[] }>("/api/canvases");
      setCanvases(data.canvases);
    } catch {
      setError(dict.errors.generic);
      setCanvases([]);
    }
  }

  async function addTo(canvasId: string) {
    setBusyId(canvasId);
    setError(null);
    try {
      const detail = await apiGet<{ canvas: CanvasDetail }>(`/api/canvases/${canvasId}`);
      const data: CanvasData = parseCanvasData(detail.canvas.data);
      const offset = data.nodes.length % 6;
      const node = createAssetNode(asset, { x: 120 + offset * 40, y: 120 + offset * 40 });
      data.nodes.push(node);
      await apiSend(`/api/canvases/${canvasId}`, "PUT", { data });
      setAddedId(canvasId);
    } catch {
      setError(dict.errors.generic);
    } finally {
      setBusyId(null);
    }
  }

  async function createAndAdd() {
    setBusyId("new");
    setError(null);
    try {
      const { canvas } = await apiSend<{ canvas: CanvasListItem }>("/api/canvases", "POST", {
        title: dict.canvas.untitled,
      });
      setCanvases((prev) => (prev ? [canvas, ...prev] : [canvas]));
      await addTo(canvas.id);
    } catch {
      setError(dict.errors.generic);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={load}>
        <Frame className="h-3.5 w-3.5" />
        {label ?? dict.canvas.fromAssets}
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title={dict.studio.chooseCanvas}>
        {error && <p className="mb-3 text-xs text-red-300">{error}</p>}

        {!canvases ? (
          <div className="flex justify-center py-8">
            <Spinner className="h-5 w-5 text-violet-400" />
          </div>
        ) : (
          <div className="space-y-2">
            {canvases.map((canvas) => (
              <div
                key={canvas.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-zinc-400">
                    <Frame className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm text-white">{canvas.title}</div>
                    <div className="truncate text-[11px] text-zinc-500">
                      {dict.canvas.nodeCount}
                    </div>
                  </div>
                </div>
                {addedId === canvas.id ? (
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 text-xs text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                      {dict.common.saved}
                    </span>
                    <Button size="sm" variant="outline" onClick={() => router.push(`/canvas/${canvas.id}`)}>
                      {dict.common.open}
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => addTo(canvas.id)}
                    disabled={busyId !== null}
                  >
                    {busyId === canvas.id ? <Spinner /> : <Plus className="h-3.5 w-3.5" />}
                    {dict.canvas.addNode}
                  </Button>
                )}
              </div>
            ))}

            <button
              onClick={createAndAdd}
              disabled={busyId !== null}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 px-4 py-3 text-sm text-zinc-400 transition hover:border-violet-400/40 hover:text-white disabled:opacity-50"
            >
              {busyId === "new" ? <Spinner /> : <Plus className="h-4 w-4" />}
              {dict.canvas.newCanvas}
            </button>
          </div>
        )}
      </Modal>
    </>
  );
}
