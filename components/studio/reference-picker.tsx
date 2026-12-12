"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ImageIcon, Play, Search, UploadCloud } from "lucide-react";
import { apiGet } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Spinner } from "@/components/ui/spinner";
import type { AssetItem } from "@/lib/types";

/**
 * Pick reference media either from the asset library or by uploading a new
 * file. Selected assets are toggled in and out of the studio's reference list.
 */
export function ReferencePicker({
  open,
  onClose,
  kind,
  selectedIds,
  max,
  refreshToken,
  uploading,
  onToggle,
  onUpload,
}: {
  open: boolean;
  onClose: () => void;
  kind: "image" | "video";
  selectedIds: string[];
  max: number;
  refreshToken: number;
  uploading: boolean;
  onToggle: (asset: AssetItem) => void;
  onUpload: () => void;
}) {
  const { dict } = useI18n();
  const [assets, setAssets] = useState<AssetItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await apiGet<{ assets: AssetItem[] }>("/api/assets");
        if (!cancelled) {
          setAssets(data.assets);
          setError(null);
        }
      } catch {
        if (!cancelled) {
          setError(dict.errors.generic);
          setAssets([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, refreshToken, dict.errors.generic]);

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const atMax = selectedIds.length >= max;

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (assets ?? []).filter((asset) => {
      if (asset.kind !== kind) return false;
      if (!term) return true;
      return `${asset.prompt ?? ""} ${asset.model ?? ""}`
        .toLowerCase()
        .includes(term);
    });
  }, [assets, kind, query]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={kind === "image" ? dict.studio.referenceImage : dict.studio.referenceVideo}
      className="max-w-3xl"
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onUpload}
          disabled={uploading || atMax}
        >
          {uploading ? (
            <Spinner className="h-3.5 w-3.5" />
          ) : (
            <UploadCloud className="h-3.5 w-3.5" />
          )}
          {uploading ? dict.assets.uploading : dict.assets.upload}
        </Button>
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={dict.assets.searchPlaceholder}
            className="pl-9"
          />
        </div>
        <span className="text-xs text-zinc-500">
          {selectedIds.length}/{max}
        </span>
      </div>

      {error && (
        <p className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      {assets === null ? (
        <div className="flex h-56 items-center justify-center">
          <Spinner className="h-6 w-6 text-violet-400" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex h-56 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/10 bg-white/[0.02] text-center">
          <ImageIcon className="h-5 w-5 text-zinc-500" />
          <p className="text-xs text-zinc-500">{dict.studio.noReferenceAssets}</p>
        </div>
      ) : (
        <div className="grid max-h-[52vh] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
          {filtered.map((asset) => {
            const isSelected = selected.has(asset.id);
            const disabled = !isSelected && atMax;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => onToggle(asset)}
                disabled={disabled}
                className={cn(
                  "group overflow-hidden rounded-xl border text-left transition",
                  isSelected
                    ? "border-violet-400/60"
                    : "border-white/10 hover:border-white/25",
                  disabled && "cursor-not-allowed opacity-40",
                )}
              >
                <span className="relative block aspect-square w-full overflow-hidden bg-[#0d0d15]">
                  {asset.kind === "video" ? (
                    <video
                      src={asset.url}
                      poster={asset.posterUrl ?? undefined}
                      className="h-full w-full object-cover"
                      muted
                      loop
                      playsInline
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={asset.url}
                      alt={asset.prompt ?? "asset"}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                    {asset.kind === "video" ? (
                      <Play className="h-2.5 w-2.5 fill-white" />
                    ) : (
                      <ImageIcon className="h-2.5 w-2.5" />
                    )}
                    {asset.kind}
                  </span>
                  {isSelected && (
                    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-violet-500 text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </span>
                <span className="block truncate px-2 py-1.5 text-[11px] text-zinc-400">
                  {asset.prompt ?? dict.assets.uploaded}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-[11px] leading-relaxed text-zinc-500">
          {(kind === "image"
            ? dict.studio.referenceHint
            : dict.studio.referenceVideoHint
          ).replace("{n}", String(max))}
        </p>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          {dict.common.close}
        </Button>
      </div>
    </Modal>
  );
}
