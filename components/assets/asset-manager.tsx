"use client";

import { useEffect, useRef, useState } from "react";
import {
  Download,
  Heart,
  ImageIcon,
  Play,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { apiGet, apiSend } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/provider";
import {
  STORAGE_DRIVERS,
  normalizeStorageDriver,
  type StorageDriverName,
} from "@/lib/storage-config";
import { cn, formatRelative, truncate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import { AddToCanvasButton } from "@/components/canvas/add-to-canvas-button";
import type { AssetItem } from "@/lib/types";

type Filter = "all" | "image" | "video" | "favorite";

export function AssetManager() {
  const { dict, locale } = useI18n();
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [storageDriver, setStorageDriver] = useState<StorageDriverName>("local");
  const [availableDrivers, setAvailableDrivers] = useState<StorageDriverName[]>(["local"]);
  const [preview, setPreview] = useState<AssetItem | null>(null);
  const [deleting, setDeleting] = useState<AssetItem | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function load() {
    setLoading(true);
    try {
      const data = await apiGet<{ assets: AssetItem[] }>("/api/assets");
      setAssets(data.assets);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiGet<{ defaultDriver: string; available: string[] }>("/api/storage");
        const available = (data.available ?? []).map((id) => normalizeStorageDriver(id));
        setAvailableDrivers(available.length > 0 ? available : ["local"]);
        setStorageDriver(normalizeStorageDriver(data.defaultDriver, available[0] ?? "local"));
      } catch {
        /* keep local default */
      }
    })();
  }, []);

  async function onUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        form.append("storage", storageDriver);
        const response = await fetch("/api/upload", { method: "POST", body: form });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.message ?? dict.errors.uploadFailed);
        }
        const data = (await response.json()) as { asset: AssetItem };
        setAssets((prev) => [data.asset, ...prev]);
      }
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : dict.errors.uploadFailed);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function toggleFavorite(asset: AssetItem) {
    const next = !asset.favorite;
    setAssets((prev) => prev.map((a) => (a.id === asset.id ? { ...a, favorite: next } : a)));
    try {
      await apiSend(`/api/assets/${asset.id}`, "PATCH", { favorite: next });
    } catch {
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? { ...a, favorite: asset.favorite } : a)));
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiSend(`/api/assets/${deleting.id}`, "DELETE");
      setAssets((prev) => prev.filter((a) => a.id !== deleting.id));
      setDeleting(null);
      if (preview?.id === deleting.id) setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  const filtered = assets.filter((asset) => {
    if (filter === "image" && asset.kind !== "image") return false;
    if (filter === "video" && asset.kind !== "video") return false;
    if (filter === "favorite" && !asset.favorite) return false;
    if (query) {
      const haystack = `${asset.prompt ?? ""} ${asset.model ?? ""}`.toLowerCase();
      if (!haystack.includes(query.toLowerCase())) return false;
    }
    return true;
  });

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: dict.assets.filterAll },
    { id: "image", label: dict.assets.filterImages },
    { id: "video", label: dict.assets.filterVideos },
    { id: "favorite", label: dict.assets.favorites },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{dict.assets.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{dict.assets.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Select
            value={storageDriver}
            onChange={(e) => setStorageDriver(normalizeStorageDriver(e.target.value))}
            aria-label={dict.studio.storage}
            title={dict.studio.storageHint}
            className="h-9 w-auto min-w-[7.5rem] text-xs"
          >
            {STORAGE_DRIVERS.filter((option) => availableDrivers.includes(option.id)).map(
              (option) => (
                <option key={option.id} value={option.id}>
                  {locale === "zh" ? option.labelZh : option.label}
                </option>
              ),
            )}
          </Select>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            className="hidden"
            onChange={(e) => onUpload(e.target.files)}
          />
          <Button onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading ? <Spinner /> : <UploadCloud className="h-4 w-4" />}
            {uploading ? dict.assets.uploading : dict.assets.upload}
          </Button>
        </div>
      </div>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void onUpload(e.dataTransfer.files);
        }}
        className="mt-5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={dict.assets.searchPlaceholder}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filters.map((item) => (
              <button
                key={item.id}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition",
                  filter === item.id
                    ? "border-violet-400/50 bg-violet-500/10 text-white"
                    : "border-white/10 text-zinc-400 hover:text-white",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="ml-auto text-xs text-zinc-500">
            {filtered.length} {dict.assets.count}
          </span>
        </div>

        {uploadError && (
          <p className="mt-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {uploadError}
          </p>
        )}

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <Spinner className="h-6 w-6 text-violet-400" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5">
              <ImageIcon className="h-5 w-5 text-zinc-500" />
            </div>
            <p className="mt-4 text-sm font-medium text-zinc-300">{dict.assets.emptyTitle}</p>
            <p className="mt-1 text-xs text-zinc-500">{dict.assets.emptyBody}</p>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filtered.map((asset) => (
              <div
                key={asset.id}
                className="group relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]"
              >
                <button
                  onClick={() => setPreview(asset)}
                  className="relative block aspect-square w-full overflow-hidden bg-[#0d0d15]"
                >
                  {asset.kind === "video" && asset.url ? (
                    <video
                      src={asset.url}
                      poster={asset.posterUrl ?? undefined}
                      className="h-full w-full object-cover"
                      muted
                      loop
                      playsInline
                      onMouseEnter={(e) => e.currentTarget.play().catch(() => undefined)}
                      onMouseLeave={(e) => {
                        e.currentTarget.pause();
                        e.currentTarget.currentTime = 0;
                      }}
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={asset.url} alt={asset.prompt ?? "asset"} className="h-full w-full object-cover" />
                  )}
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white backdrop-blur">
                    {asset.kind === "video" ? <Play className="h-2.5 w-2.5 fill-white" /> : <ImageIcon className="h-2.5 w-2.5" />}
                    {asset.kind}
                  </span>
                </button>

                <div className="absolute right-2 top-2 flex flex-col gap-1 opacity-0 transition group-hover:opacity-100">
                  <button
                    onClick={() => toggleFavorite(asset)}
                    className={cn(
                      "rounded-lg bg-black/50 p-1.5 backdrop-blur transition hover:bg-black/70",
                      asset.favorite ? "text-rose-400" : "text-white",
                    )}
                    aria-label={dict.assets.favorite}
                  >
                    <Heart className={cn("h-3.5 w-3.5", asset.favorite && "fill-rose-400")} />
                  </button>
                  <a
                    href={asset.url}
                    download
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-black/50 p-1.5 text-white backdrop-blur transition hover:bg-black/70"
                    aria-label={dict.common.download}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  <button
                    onClick={() => setDeleting(asset)}
                    className="rounded-lg bg-black/50 p-1.5 text-white backdrop-blur transition hover:bg-red-500/80"
                    aria-label={dict.common.delete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="p-2.5">
                  <p className="line-clamp-1 text-[11px] text-zinc-300">
                    {asset.prompt ? truncate(asset.prompt, 60) : dict.assets.uploaded}
                  </p>
                  <p className="mt-1 text-[10px] text-zinc-500">
                    {formatRelative(asset.createdAt, locale)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-center rounded-xl border border-dashed border-white/10 py-4 text-xs text-zinc-600">
          {dict.assets.uploadHint}
        </div>
      </div>

      {/* Preview */}
      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title={preview?.prompt ? truncate(preview.prompt, 70) : dict.common.preview}
        className="max-w-3xl"
      >
        {preview && (
          <div className="space-y-4">
            <div className="flex max-h-[60vh] items-center justify-center overflow-hidden rounded-xl bg-black/40 p-2">
              {preview.kind === "video" ? (
                <video
                  src={preview.url}
                  poster={preview.posterUrl ?? undefined}
                  controls
                  autoPlay
                  loop
                  className="max-h-[56vh] w-full rounded-lg object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt={preview.prompt ?? "asset"} className="max-h-[56vh] w-full rounded-lg object-contain" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a href={preview.url} download target="_blank" rel="noreferrer">
                <Button variant="secondary" size="sm">
                  <Download className="h-3.5 w-3.5" />
                  {dict.common.download}
                </Button>
              </a>
              <AddToCanvasButton
                asset={{ id: preview.id, kind: preview.kind, url: preview.url, posterUrl: preview.posterUrl }}
                label={dict.assets.addToCanvas}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleFavorite(preview)}
                className="text-zinc-300"
              >
                <Heart className={cn("h-3.5 w-3.5", preview.favorite && "fill-rose-400 text-rose-400")} />
                {preview.favorite ? dict.assets.unfavorite : dict.assets.favorite}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleting(preview)}
                className="ml-auto text-red-300 hover:text-red-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {dict.common.delete}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-500">
              <div>{preview.model ?? dict.assets.uploaded}</div>
              <div className="text-right">{formatRelative(preview.createdAt, locale)}</div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete confirm */}
      <Modal open={deleting !== null} onClose={() => setDeleting(null)} title={dict.assets.deleteTitle}>
        <p className="text-sm text-zinc-400">{dict.assets.deleteBody}</p>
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
