"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Database,
  Dices,
  Download,
  ImageIcon,
  ImagePlus,
  Play,
  Sparkles,
  Video as VideoIcon,
  Wand2,
  X,
  AlertCircle,
} from "lucide-react";
import { apiGet, apiSend, ApiError } from "@/lib/client-api";
import { refreshCredits } from "@/lib/credits-client";
import { useI18n } from "@/lib/i18n/provider";
import { getModel, modelsByKind, type ModelKind } from "@/lib/models";
import {
  STORAGE_DRIVERS,
  normalizeStorageDriver,
  type StorageDriverName,
} from "@/lib/storage-config";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { AddToCanvasButton } from "@/components/canvas/add-to-canvas-button";
import { GenerationCard } from "./generation-card";
import type { AssetItem, GenerationDetail, GenerationListItem, MeResponse } from "@/lib/types";

interface FormState {
  kind: ModelKind;
  modelId: string;
  prompt: string;
  negativePrompt: string;
  aspectRatio: string;
  duration: number;
  resolution: string;
  seed: string;
}

function initialForm(): FormState {
  const model = modelsByKind("video")[0];
  return {
    kind: "video",
    modelId: model.id,
    prompt: "",
    negativePrompt: "",
    aspectRatio: model.aspectRatios[0],
    duration: model.durations?.[0] ?? 5,
    resolution: model.resolutions?.[0] ?? "720p",
    seed: "",
  };
}

interface ReferenceItem {
  id: string;
  url: string;
  kind: "image" | "video";
  name: string;
}

const MAX_REFERENCE_IMAGES = 8;
const MAX_REFERENCE_VIDEOS = 4;

export function Studio() {
  const { dict, locale } = useI18n();
  const [form, setForm] = useState<FormState>(initialForm);
  const [generations, setGenerations] = useState<GenerationListItem[]>([]);
  const [credits, setCredits] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeAsset, setActiveAsset] = useState<AssetItem | null>(null);
  const [activePrompt, setActivePrompt] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [insufficient, setInsufficient] = useState(false);
  const [referenceImages, setReferenceImages] = useState<ReferenceItem[]>([]);
  const [referenceVideos, setReferenceVideos] = useState<ReferenceItem[]>([]);
  const [uploadingRef, setUploadingRef] = useState<"image" | "video" | null>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [storageDriver, setStorageDriver] = useState<StorageDriverName>("local");
  const [availableDrivers, setAvailableDrivers] = useState<StorageDriverName[]>(["local"]);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const model = useMemo(() => getModel(form.modelId) ?? modelsByKind(form.kind)[0], [form.modelId, form.kind]);
  const models = modelsByKind(form.kind);

  useEffect(() => {
    (async () => {
      try {
        const [me, gen] = await Promise.all([
          apiGet<MeResponse>("/api/me"),
          apiGet<{ generations: GenerationListItem[] }>("/api/generations"),
        ]);
        setCredits(me.user.credits);
        setGenerations(gen.generations);
        const pending = gen.generations.find(
          (g) => g.status === "processing" || g.status === "queued",
        );
        if (pending) {
          setActiveId(pending.id);
          setActivePrompt(pending.prompt);
        }
      } catch {
        /* ignore */
      }
      try {
        const storage = await apiGet<{ defaultDriver: string; available: string[] }>("/api/storage");
        const available = (storage.available ?? []).map((id) => normalizeStorageDriver(id));
        setAvailableDrivers(available.length > 0 ? available : ["local"]);
        setStorageDriver(normalizeStorageDriver(storage.defaultDriver, available[0] ?? "local"));
      } catch {
        /* keep local default */
      }
    })();
  }, []);

  // Poll an in-flight generation.
  useEffect(() => {
    if (!activeId) {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    let cancelled = false;

    const tick = async () => {
      try {
        const data = await apiGet<{ generation: GenerationDetail; asset: AssetItem | null }>(
          `/api/generations/${activeId}`,
        );
        if (cancelled) return;
        setGenerations((prev) =>
          prev.map((g) =>
            g.id === activeId
              ? {
                  ...g,
                  status: data.generation.status,
                  assetId: data.generation.resultAssetId,
                  assetUrl: data.asset?.url ?? g.assetUrl,
                  assetPoster: data.asset?.posterUrl ?? g.assetPoster,
                }
              : g,
          ),
        );
        if (data.generation.status === "succeeded") {
          setActiveAsset(data.asset);
          setActiveId(null);
        } else if (data.generation.status === "failed") {
          setError(data.generation.error ?? dict.studio.failed);
          setActiveId(null);
        }
      } catch {
        /* keep polling */
      }
    };

    void tick();
    pollRef.current = setInterval(tick, 2500);
    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [activeId, dict.studio.failed]);

  function changeKind(kind: ModelKind) {
    const next = modelsByKind(kind)[0];
    setForm((prev) => ({
      ...prev,
      kind,
      modelId: next.id,
      aspectRatio: next.aspectRatios[0],
      duration: next.durations?.[0] ?? 5,
      resolution: next.resolutions?.[0] ?? "720p",
    }));
    // Image generation never uses reference videos.
    if (kind === "image") setReferenceVideos([]);
    setModelMenuOpen(false);
  }

  function changeModel(modelId: string) {
    const next = getModel(modelId);
    if (!next) return;
    setForm((prev) => ({
      ...prev,
      modelId,
      aspectRatio: next.aspectRatios.includes(prev.aspectRatio)
        ? prev.aspectRatio
        : next.aspectRatios[0],
      duration: next.durations?.includes(prev.duration)
        ? prev.duration
        : (next.durations?.[0] ?? prev.duration),
      resolution: next.resolutions?.includes(prev.resolution)
        ? prev.resolution
        : (next.resolutions?.[0] ?? prev.resolution),
    }));
  }

  async function uploadReferences(kind: "image" | "video", files: FileList | null) {
    if (!files || files.length === 0) return;
    const max = kind === "image" ? MAX_REFERENCE_IMAGES : MAX_REFERENCE_VIDEOS;
    const current = kind === "image" ? referenceImages : referenceVideos;
    if (current.length >= max) {
      setError(
        dict.studio.referenceLimit.replace(
          "{kind}",
          kind === "image" ? dict.studio.referenceImage : dict.studio.referenceVideo,
        ),
      );
      return;
    }

    setError(null);
    setUploadingRef(kind);
    try {
      const room = max - current.length;
      for (const file of Array.from(files).slice(0, room)) {
        const body = new FormData();
        body.append("file", file);
        body.append("storage", storageDriver);
        const response = await fetch("/api/upload", { method: "POST", body });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.message ?? dict.errors.uploadFailed);
        }
        const data = (await response.json()) as { asset: AssetItem };
        const item: ReferenceItem = {
          id: data.asset.id,
          url: data.asset.url,
          kind,
          name: file.name,
        };
        if (kind === "image") {
          setReferenceImages((prev) => [...prev, item]);
        } else {
          setReferenceVideos((prev) => [...prev, item]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.errors.uploadFailed);
    } finally {
      setUploadingRef(null);
      if (imageInputRef.current) imageInputRef.current.value = "";
      if (videoInputRef.current) videoInputRef.current.value = "";
    }
  }

  function removeReference(kind: "image" | "video", id: string) {
    if (kind === "image") {
      setReferenceImages((prev) => prev.filter((item) => item.id !== id));
    } else {
      setReferenceVideos((prev) => prev.filter((item) => item.id !== id));
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInsufficient(false);
    if (!form.prompt.trim()) {
      setError(dict.errors.promptRequired);
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiSend<{
        generation: GenerationDetail;
        credits: number;
      }>("/api/generate", "POST", {
        kind: form.kind,
        model: form.modelId,
        prompt: form.prompt.trim(),
        negativePrompt: form.negativePrompt.trim() || undefined,
        aspectRatio: form.aspectRatio,
        duration: form.duration,
        resolution: form.resolution,
        seed: form.seed ? Number(form.seed) : undefined,
        referenceImages: referenceImages.map((item) => item.url),
        referenceVideos:
          form.kind === "video" ? referenceVideos.map((item) => item.url) : [],
        storage: storageDriver,
      });

      setCredits(result.credits);
      refreshCredits({ credits: result.credits });
      setActiveAsset(null);
      setActivePrompt(result.generation.prompt);
      setActiveId(result.generation.id);
      setGenerations((prev) => [
        {
          id: result.generation.id,
          kind: result.generation.kind,
          model: result.generation.model,
          prompt: result.generation.prompt,
          status: "processing",
          costCredits: result.generation.costCredits,
          error: null,
          createdAt: result.generation.createdAt ?? new Date().toISOString(),
        },
        ...prev,
      ]);
    } catch (err) {
      if (err instanceof ApiError && err.code === "insufficient_credits") {
        setInsufficient(true);
        setError(dict.studio.insufficientBody);
      } else {
        setError(err instanceof Error ? err.message : dict.errors.generic);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const resultVisible = activeId !== null || activeAsset !== null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{dict.studio.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{dict.studio.subtitle}</p>
        </div>
        <div className="rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-200">
          {credits !== null ? `${credits.toLocaleString()} ${dict.common.credits}` : "—"}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_1fr]">
        {/* Form */}
        <form
          onSubmit={onSubmit}
          className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.03] p-5"
        >
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/[0.04] p-1">
            {(["video", "image"] as ModelKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => changeKind(kind)}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition",
                  form.kind === kind
                    ? "bg-white text-zinc-900"
                    : "text-zinc-400 hover:text-white",
                )}
              >
                {kind === "video" ? <Play className="h-3.5 w-3.5" /> : <ImageIcon className="h-3.5 w-3.5" />}
                {kind === "video" ? dict.studio.video : dict.studio.image}
              </button>
            ))}
          </div>

          <div>
            <Label htmlFor="prompt">{dict.studio.prompt}</Label>
            <Textarea
              id="prompt"
              rows={4}
              value={form.prompt}
              maxLength={model.maxPromptLength}
              onChange={(e) => setForm((prev) => ({ ...prev, prompt: e.target.value }))}
              placeholder={dict.studio.promptPlaceholder}
            />
            <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
              <span>{model.maxPromptLength}</span>
              <span>{form.prompt.length}</span>
            </div>
          </div>

          {/* Reference media, model picker and storage backend */}
          <div className="space-y-3">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => uploadReferences("image", e.target.files)}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              onChange={(e) => uploadReferences("video", e.target.files)}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => imageInputRef.current?.click()}
                disabled={uploadingRef !== null || referenceImages.length >= MAX_REFERENCE_IMAGES}
              >
                {uploadingRef === "image" ? (
                  <Spinner className="h-3.5 w-3.5" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                {dict.studio.addReferenceImage}
                <span className="rounded-full bg-white/10 px-1.5 text-[10px] text-zinc-300">
                  {referenceImages.length}/{MAX_REFERENCE_IMAGES}
                </span>
              </Button>

              {form.kind === "video" && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => videoInputRef.current?.click()}
                  disabled={uploadingRef !== null || referenceVideos.length >= MAX_REFERENCE_VIDEOS}
                >
                  {uploadingRef === "video" ? (
                    <Spinner className="h-3.5 w-3.5" />
                  ) : (
                    <VideoIcon className="h-3.5 w-3.5" />
                  )}
                  {dict.studio.addReferenceVideo}
                  <span className="rounded-full bg-white/10 px-1.5 text-[10px] text-zinc-300">
                    {referenceVideos.length}/{MAX_REFERENCE_VIDEOS}
                  </span>
                </Button>
              )}

              <div className="relative ml-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModelMenuOpen((open) => !open)}
                  aria-haspopup="listbox"
                  aria-expanded={modelMenuOpen}
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                  <span className="max-w-[9rem] truncate">{model.name}</span>
                  <ChevronDown
                    className={cn("h-3.5 w-3.5 transition", modelMenuOpen && "rotate-180")}
                  />
                </Button>
                {modelMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute right-0 z-30 mt-2 w-72 overflow-hidden rounded-xl border border-white/10 bg-[#12121b] p-1.5 shadow-2xl shadow-black/50"
                  >
                    <div className="px-2 py-1 text-[10px] uppercase tracking-wide text-zinc-500">
                      {dict.studio.modelSelect}
                    </div>
                    {models.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={form.modelId === m.id}
                        onClick={() => {
                          changeModel(m.id);
                          setModelMenuOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left transition",
                          form.modelId === m.id ? "bg-violet-500/15" : "hover:bg-white/5",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm text-white">{m.name}</span>
                            {m.badge && (
                              <span className="rounded bg-violet-500/20 px-1 py-0.5 text-[9px] text-violet-300">
                                {m.badge}
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block truncate text-[10px] text-zinc-500">
                            {m.tagline[locale]}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[10px] text-zinc-400">
                          {form.modelId === m.id && <Check className="h-3.5 w-3.5 text-violet-300" />}
                          {m.credits}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {referenceImages.length + referenceVideos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {[...referenceImages, ...referenceVideos].map((ref) => (
                  <div
                    key={ref.id}
                    className="group relative h-16 w-16 overflow-hidden rounded-lg border border-white/10 bg-black/30"
                  >
                    {ref.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ref.url} alt={ref.name} className="h-full w-full object-cover" />
                    ) : (
                      <video src={ref.url} muted playsInline className="h-full w-full object-cover" />
                    )}
                    {ref.kind === "video" && (
                      <span className="absolute bottom-0.5 left-1 flex items-center rounded bg-black/60 px-1 text-[8px] text-white/80">
                        <Play className="mr-0.5 h-2 w-2 fill-white" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removeReference(ref.kind, ref.id)}
                      title={dict.studio.remove}
                      className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-white/80 hover:bg-red-500 hover:text-white"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] leading-relaxed text-zinc-500">
              {dict.studio.referenceHint.replace("{n}", String(MAX_REFERENCE_IMAGES))}
              {form.kind === "video" &&
                ` · ${dict.studio.referenceVideoHint.replace("{n}", String(MAX_REFERENCE_VIDEOS))}`}
            </p>

            <div>
              <Label htmlFor="storage">{dict.studio.storage}</Label>
              <div className="relative">
                <Database className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <Select
                  id="storage"
                  value={storageDriver}
                  onChange={(e) => setStorageDriver(normalizeStorageDriver(e.target.value))}
                  className="pl-9"
                >
                  {STORAGE_DRIVERS.filter((option) => availableDrivers.includes(option.id)).map(
                    (option) => (
                      <option key={option.id} value={option.id}>
                        {locale === "zh" ? option.labelZh : option.label}
                      </option>
                    ),
                  )}
                </Select>
              </div>
              <p className="mt-1 text-[10px] text-zinc-500">{dict.studio.storageHint}</p>
            </div>
          </div>

          <details className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-zinc-400">
              {dict.studio.advanced}
            </summary>
            <div className="mt-3 space-y-3">
              {model.supportsNegativePrompt && (
                <div>
                  <Label htmlFor="negative">{dict.studio.negativePrompt}</Label>
                  <Input
                    id="negative"
                    value={form.negativePrompt}
                    onChange={(e) => setForm((prev) => ({ ...prev, negativePrompt: e.target.value }))}
                    placeholder={dict.studio.negativePlaceholder}
                  />
                </div>
              )}
              <div>
                <Label htmlFor="seed">{dict.studio.seed}</Label>
                <div className="flex gap-2">
                  <Input
                    id="seed"
                    type="number"
                    value={form.seed}
                    onChange={(e) => setForm((prev) => ({ ...prev, seed: e.target.value }))}
                    placeholder={dict.studio.random}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    onClick={() => setForm((prev) => ({ ...prev, seed: String(Math.floor(Math.random() * 1_000_000)) }))}
                  >
                    <Dices className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </details>

          <div>
            <Label>{dict.studio.aspectRatio}</Label>
            <div className="flex flex-wrap gap-1.5">
              {model.aspectRatios.map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, aspectRatio: ratio }))}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs transition",
                    form.aspectRatio === ratio
                      ? "border-violet-400/50 bg-violet-500/10 text-white"
                      : "border-white/10 text-zinc-400 hover:text-white",
                  )}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {form.kind === "video" && model.durations && (
              <div>
                <Label htmlFor="duration">{dict.studio.duration}</Label>
                <Select
                  id="duration"
                  value={form.duration}
                  onChange={(e) => setForm((prev) => ({ ...prev, duration: Number(e.target.value) }))}
                >
                  {model.durations.map((d) => (
                    <option key={d} value={d}>
                      {d}
                      {dict.studio.seconds}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {model.resolutions && (
              <div>
                <Label htmlFor="resolution">{dict.studio.resolution}</Label>
                <Select
                  id="resolution"
                  value={form.resolution}
                  onChange={(e) => setForm((prev) => ({ ...prev, resolution: e.target.value }))}
                >
                  {model.resolutions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                {error}
                {insufficient && (
                  <Link href="/billing" className="ml-1 underline hover:text-red-200">
                    {dict.studio.topUp}
                  </Link>
                )}
              </div>
            </div>
          )}

          <Button type="submit" className="w-full" size="lg" disabled={submitting || activeId !== null}>
            {submitting || activeId !== null ? <Spinner /> : <Sparkles className="h-4 w-4" />}
            {submitting || activeId !== null ? dict.studio.generating : dict.studio.generate}
            <span className="ml-auto rounded-full bg-black/20 px-2 py-0.5 text-[11px]">
              {model.credits} {dict.common.credits}
            </span>
          </Button>
        </form>

        {/* Result */}
        <div className="flex flex-col gap-4">
          <div className="relative min-h-[380px] flex-1 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0b13]">
            {resultVisible ? (
              activeId ? (
                <div className="flex h-full min-h-[380px] flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/10">
                    <Wand2 className="h-7 w-7 text-violet-300" />
                    <span className="absolute inset-0 animate-ping rounded-2xl border border-violet-400/30" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-white">{dict.studio.processing}</div>
                    <p className="mx-auto mt-2 max-w-sm text-xs text-zinc-500">
                      {activePrompt}
                    </p>
                  </div>
                  <div className="h-1 w-48 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full w-1/2 animate-shimmer rounded-full bg-violet-400/60" />
                  </div>
                </div>
              ) : activeAsset ? (
                <div className="flex h-full flex-col">
                  <div className="relative flex flex-1 items-center justify-center bg-black/40 p-3">
                    {activeAsset.kind === "video" ? (
                      <video
                        src={activeAsset.url}
                        poster={activeAsset.posterUrl ?? undefined}
                        controls
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="max-h-[520px] w-full rounded-xl object-contain"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeAsset.url}
                        alt={activeAsset.prompt ?? "result"}
                        className="max-h-[520px] w-full rounded-xl object-contain"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-3">
                    <a href={activeAsset.url} download target="_blank" rel="noreferrer">
                      <Button variant="secondary" size="sm">
                        <Download className="h-3.5 w-3.5" />
                        {dict.common.download}
                      </Button>
                    </a>
                    <AddToCanvasButton
                      asset={{
                        id: activeAsset.id,
                        kind: activeAsset.kind,
                        url: activeAsset.url,
                        posterUrl: activeAsset.posterUrl,
                      }}
                      label={dict.studio.addToCanvas}
                    />
                    <Link href="/assets" className="ml-auto">
                      <Button variant="ghost" size="sm">
                        {dict.nav.assets}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : null
            ) : (
              <div className="flex h-full min-h-[380px] flex-col items-center justify-center gap-3 p-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5">
                  <Wand2 className="h-6 w-6 text-zinc-500" />
                </div>
                <div>
                  <div className="text-sm font-medium text-zinc-300">{dict.studio.emptyTitle}</div>
                  <p className="mt-1 text-xs text-zinc-500">{dict.studio.emptyBody}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent */}
      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">{dict.studio.recent}</h2>
        <Link href="/assets" className="text-xs text-violet-300 hover:text-violet-200">
          {dict.common.viewAll}
        </Link>
      </div>
      {generations.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">{dict.dashboard.noRecent}</p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {generations.slice(0, 10).map((generation) => (
            <GenerationCard key={generation.id} generation={generation} />
          ))}
        </div>
      )}
    </div>
  );
}
