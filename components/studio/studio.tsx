"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Dices,
  Download,
  ImageIcon,
  Play,
  Sparkles,
  Wand2,
  AlertCircle,
} from "lucide-react";
import { apiGet, apiSend, ApiError } from "@/lib/client-api";
import { refreshCredits } from "@/lib/credits-client";
import { useI18n } from "@/lib/i18n/provider";
import { getModel, modelsByKind, type ModelKind } from "@/lib/models";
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
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
            <Label>{dict.studio.model}</Label>
            <div className="grid gap-2">
              {models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => changeModel(m.id)}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition",
                    form.modelId === m.id
                      ? "border-violet-400/50 bg-violet-500/10"
                      : "border-white/10 bg-white/[0.02] hover:border-white/20",
                  )}
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-medium text-white">{m.name}</span>
                      {m.badge && (
                        <span className="rounded-full bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-violet-300">
                          {m.badge}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-zinc-500">
                      {m.tagline[locale]}
                    </span>
                  </span>
                  <span className="ml-2 shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-zinc-300">
                    {m.credits}
                  </span>
                </button>
              ))}
            </div>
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
