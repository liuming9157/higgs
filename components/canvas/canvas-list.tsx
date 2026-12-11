"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Frame, Plus, Trash2 } from "lucide-react";
import { apiGet, apiSend } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/provider";
import { formatRelative } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import type { CanvasListItem } from "@/lib/types";

export function CanvasList() {
  const { dict, locale } = useI18n();
  const router = useRouter();
  const [canvases, setCanvases] = useState<CanvasListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<CanvasListItem | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiGet<{ canvases: CanvasListItem[] }>("/api/canvases");
        setCanvases(data.canvases);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function createCanvas() {
    setCreating(true);
    try {
      const { canvas } = await apiSend<{ canvas: CanvasListItem }>("/api/canvases", "POST", {
        title: dict.canvas.untitled,
      });
      router.push(`/canvas/${canvas.id}`);
    } finally {
      setCreating(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiSend(`/api/canvases/${deleting.id}`, "DELETE");
      setCanvases((prev) => prev.filter((c) => c.id !== deleting.id));
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{dict.canvas.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{dict.canvas.subtitle}</p>
        </div>
        <Button onClick={createCanvas} disabled={creating}>
          {creating ? <Spinner /> : <Plus className="h-4 w-4" />}
          {dict.canvas.newCanvas}
        </Button>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Spinner className="h-6 w-6 text-violet-400" />
        </div>
      ) : canvases.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5">
            <Frame className="h-5 w-5 text-zinc-500" />
          </div>
          <p className="mt-4 text-sm font-medium text-zinc-300">{dict.canvas.emptyTitle}</p>
          <p className="mt-1 text-xs text-zinc-500">{dict.canvas.emptyBody}</p>
          <Button className="mt-5" onClick={createCanvas} disabled={creating}>
            <Plus className="h-4 w-4" />
            {dict.canvas.newCanvas}
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {canvases.map((canvas) => (
            <div
              key={canvas.id}
              className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition hover:border-violet-400/30"
            >
              <button
                onClick={() => router.push(`/canvas/${canvas.id}`)}
                className="relative block aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-violet-600/20 via-fuchsia-600/10 to-cyan-600/10"
              >
                {canvas.thumbnailUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={canvas.thumbnailUrl}
                      alt={canvas.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                  </>
                ) : (
                  <>
                    <div className="absolute inset-0 bg-grid opacity-30" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <Frame className="h-8 w-8 text-white/40 transition group-hover:scale-110 group-hover:text-white/70" />
                    </div>
                  </>
                )}
                <span className="absolute bottom-2 right-2 rounded-md bg-black/50 px-1.5 py-0.5 text-[9px] text-white/70 backdrop-blur">
                  ∞
                </span>
              </button>
              <div className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-white">{canvas.title}</div>
                  <div className="text-[11px] text-zinc-500">
                    {formatRelative(canvas.updatedAt, locale)}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setDeleting(canvas)}
                    className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/10 hover:text-red-300"
                    aria-label={dict.common.delete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => router.push(`/canvas/${canvas.id}`)}
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                    aria-label={dict.common.open}
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={deleting !== null} onClose={() => setDeleting(null)} title={dict.canvas.deleteTitle}>
        <p className="text-sm text-zinc-400">{dict.canvas.deleteBody}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>
            {dict.common.cancel}
          </Button>
          <Button variant="danger" onClick={confirmDelete} disabled={busy}>
            {busy ? <Spinner /> : <Trash2 className="h-4 w-4" />}
            {dict.common.delete}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
