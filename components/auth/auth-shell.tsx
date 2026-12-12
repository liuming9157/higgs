"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { APP_NAME } from "@/lib/app";
import { Logo } from "@/components/app/logo";
import { LocaleSwitcher } from "@/components/i18n/locale-switcher";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { dict, locale } = useI18n();

  return (
    <div className="relative flex min-h-screen bg-[#08080c]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/3 h-[30rem] w-[30rem] rounded-full bg-violet-600/20 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 h-[26rem] w-[26rem] rounded-full bg-fuchsia-600/15 blur-[130px]" />
      </div>

      {/* Visual panel */}
      <div className="relative hidden w-1/2 flex-col justify-between border-r border-white/10 p-10 lg:flex">
        <Logo />
        <div className="max-w-md">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-300">
            <Sparkles className="h-3.5 w-3.5 text-violet-300" />
            {dict.landing.badge}
          </div>
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-white">
            {dict.landing.heroTitle}{" "}
            <span className="text-gradient">{dict.landing.heroHighlight}</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            {dict.landing.heroSubtitle}
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3">
            {dict.landing.stats.map((stat, index) => (
              <div key={index} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-xl font-bold text-white">{stat.value}</div>
                <div className="text-[11px] text-zinc-500">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-zinc-600">
          © 2026 {APP_NAME}
        </p>
      </div>

      {/* Form panel */}
      <div className="relative flex w-full flex-col px-5 py-6 sm:px-10 lg:w-1/2">
        <div className="flex items-center justify-between lg:justify-end">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition hover:text-white lg:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {dict.common.back}
          </Link>
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <Logo showWordmark={false} />
            </div>
            <LocaleSwitcher compact />
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          <p className="mt-1.5 text-sm text-zinc-400">{subtitle}</p>
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-zinc-400">{footer}</div>}
        </div>

        <p className="text-center text-[11px] text-zinc-600 lg:text-right">
          {locale === "zh"
            ? "受 reCAPTCHA 与条款保护"
            : "Protected by reCAPTCHA and our Terms"}
        </p>
      </div>
    </div>
  );
}
