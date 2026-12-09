"use client";

import { Play, Clock, AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { Spinner } from "@/components/ui/spinner";
import { formatRelative, truncate } from "@/lib/utils";
import type { GenerationListItem } from "@/lib/types";

export function GenerationCard({ generation }: { generation: GenerationListItem }) {
  const { dict, locale } = useI18n();
  const image = generation.assetPoster ?? generation.assetUrl ?? null;

  return (
    <div className="group overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="relative aspect-square overflow-hidden bg-[#0d0d15]">
        {image ? (
          generation.kind === "video" && generation.assetUrl ? (
            <video
              src={generation.assetUrl}
              poster={generation.assetPoster ?? undefined}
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
            <img src={image} alt={generation.prompt} className="h-full w-full object-cover" />
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-600/20 to-fuchsia-600/10">
            {generation.status === "processing" || generation.status === "queued" ? (
              <Spinner className="h-5 w-5 text-violet-300" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-red-400" />
            )}
          </div>
        )}

        <div className="absolute left-2 top-2 flex gap-1.5">
          <span className="rounded-md bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white backdrop-blur">
            {generation.kind}
          </span>
          {generation.kind === "video" && (
            <span className="flex items-center rounded-md bg-black/50 px-1.5 py-0.5 text-white backdrop-blur">
              <Play className="h-2.5 w-2.5 fill-white" />
            </span>
          )}
        </div>

        {(generation.status === "processing" || generation.status === "queued") && (
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-black/60 px-2 py-1.5 text-[10px] text-violet-200 backdrop-blur">
            <Spinner className="h-3 w-3" />
            {generation.status === "queued" ? dict.studio.queue : dict.studio.processing}
          </div>
        )}
        {generation.status === "failed" && (
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-red-950/70 px-2 py-1.5 text-[10px] text-red-200 backdrop-blur">
            <AlertTriangle className="h-3 w-3" />
            {dict.studio.failed}
          </div>
        )}
      </div>

      <div className="p-3">
        <p className="line-clamp-2 text-xs leading-relaxed text-zinc-300">
          {truncate(generation.prompt, 90)}
        </p>
        <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-500">
          <span className="truncate">{generation.model}</span>
          <span className="flex items-center gap-1">
            <Clock className="h-2.5 w-2.5" />
            {formatRelative(generation.createdAt, locale)}
          </span>
        </div>
      </div>
    </div>
  );
}
