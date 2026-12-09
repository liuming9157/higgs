"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Coins,
  Frame,
  Images,
  LayoutDashboard,
  Sparkles,
} from "lucide-react";
import { apiGet } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { GenerationCard } from "@/components/studio/generation-card";
import type { GenerationListItem, MeResponse } from "@/lib/types";

export default function DashboardPage() {
  const { dict } = useI18n();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [generations, setGenerations] = useState<GenerationListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [meData, genData] = await Promise.all([
          apiGet<MeResponse>("/api/me"),
          apiGet<{ generations: GenerationListItem[] }>("/api/generations"),
        ]);
        if (!active) return;
        setMe(meData);
        setGenerations(genData.generations);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Spinner className="h-6 w-6 text-violet-400" />
      </div>
    );
  }

  const stats = [
    {
      label: dict.dashboard.creditsLeft,
      value: me?.user.credits.toLocaleString() ?? "0",
      icon: <Coins className="h-4 w-4 text-amber-300" />,
      href: "/billing",
    },
    {
      label: dict.dashboard.totalGenerations,
      value: me?.stats.generations ?? 0,
      icon: <Sparkles className="h-4 w-4 text-violet-300" />,
      href: "/studio",
    },
    {
      label: dict.dashboard.totalAssets,
      value: me?.stats.assets ?? 0,
      icon: <Images className="h-4 w-4 text-fuchsia-300" />,
      href: "/assets",
    },
    {
      label: dict.dashboard.totalCanvases,
      value: me?.stats.canvases ?? 0,
      icon: <Frame className="h-4 w-4 text-cyan-300" />,
      href: "/canvas",
    },
  ];

  const quickLinks = [
    {
      href: "/studio",
      title: dict.dashboard.quickStudio,
      body: dict.dashboard.quickStudioBody,
      icon: <Sparkles className="h-5 w-5" />,
      gradient: "from-violet-500/20 to-fuchsia-500/10",
    },
    {
      href: "/canvas",
      title: dict.dashboard.quickCanvas,
      body: dict.dashboard.quickCanvasBody,
      icon: <Frame className="h-5 w-5" />,
      gradient: "from-cyan-500/20 to-blue-500/10",
    },
    {
      href: "/assets",
      title: dict.dashboard.quickAssets,
      body: dict.dashboard.quickAssetsBody,
      icon: <Images className="h-5 w-5" />,
      gradient: "from-orange-500/20 to-rose-500/10",
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {dict.dashboard.welcome}, {me?.user.name?.split(" ")[0] ?? "creator"}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">{dict.dashboard.welcomeBody}</p>
        </div>
        <Link href="/studio">
          <Button>
            <Sparkles className="h-4 w-4" />
            {dict.dashboard.viewStudio}
          </Button>
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-violet-400/30 hover:bg-white/[0.05]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">{stat.label}</span>
              {stat.icon}
            </div>
            <div className="mt-2 text-2xl font-bold text-white">{stat.value}</div>
          </Link>
        ))}
      </div>

      <h2 className="mt-8 mb-3 flex items-center gap-2 text-sm font-semibold text-white">
        <LayoutDashboard className="h-4 w-4 text-zinc-400" />
        {dict.dashboard.quickStart}
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {quickLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`group rounded-2xl border border-white/10 bg-gradient-to-br ${link.gradient} p-5 transition hover:border-violet-400/30`}
          >
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white">
              {link.icon}
            </div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{link.title}</h3>
              <ArrowRight className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-white" />
            </div>
            <p className="mt-1 text-xs text-zinc-400">{link.body}</p>
          </Link>
        ))}
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">
          {dict.dashboard.recentGenerations}
        </h2>
        <Link href="/studio" className="text-xs text-violet-300 hover:text-violet-200">
          {dict.common.viewAll}
        </Link>
      </div>

      {generations.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-10 text-center">
          <p className="text-sm text-zinc-400">{dict.dashboard.noRecent}</p>
          <Link href="/studio" className="mt-4 inline-block">
            <Button size="sm">{dict.dashboard.viewStudio}</Button>
          </Link>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {generations.slice(0, 8).map((generation) => (
            <GenerationCard key={generation.id} generation={generation} />
          ))}
        </div>
      )}
    </div>
  );
}
