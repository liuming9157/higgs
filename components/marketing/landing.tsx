"use client";

import Link from "next/link";
import {
  ArrowRight,
  Frame,
  Images,
  Layers,
  Play,
  Sparkles,
  CreditCard,
  Wand2,
  CircleCheck,
} from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { APP_NAME } from "@/lib/app";
import { IMAGE_MODELS, VIDEO_MODELS, type ModelDef } from "@/lib/models";
import { Logo } from "@/components/app/logo";
import { LocaleSwitcher } from "@/components/i18n/locale-switcher";
import { Button } from "@/components/ui/button";

const featureIcons = [Wand2, Frame, Images, CreditCard];

function ModelRow({ model, locale }: { model: ModelDef; locale: "en" | "zh" }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition hover:border-violet-400/30 hover:bg-white/[0.05]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white">{model.name}</span>
          {model.badge && (
            <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-300">
              {model.badge}
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-zinc-500">{model.tagline[locale]}</p>
      </div>
      <span className="shrink-0 rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300">
        {model.credits} cr
      </span>
    </div>
  );
}

export function Landing() {
  const { dict, locale } = useI18n();

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#08080c] text-zinc-100">
      {/* Background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[32rem] w-[32rem] rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute top-40 right-0 h-[28rem] w-[28rem] rounded-full bg-fuchsia-600/15 blur-[120px]" />
        <div className="absolute bottom-0 left-0 h-[24rem] w-[24rem] rounded-full bg-orange-500/10 blur-[120px]" />
        <div className="absolute inset-0 bg-grid opacity-[0.35] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      </div>

      {/* Nav */}
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm text-zinc-400 md:flex">
          <a href="#models" className="transition hover:text-white">{dict.nav.studio}</a>
          <a href="#features" className="transition hover:text-white">{dict.nav.assets}</a>
          <a href="#canvas" className="transition hover:text-white">{dict.nav.canvas}</a>
          <a href="#faq" className="transition hover:text-white">{dict.pricing.faqTitle}</a>
          <Link href="/pricing" className="transition hover:text-white">{dict.nav.pricing}</Link>
        </nav>
        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <LocaleSwitcher />
          </div>
          <Link href="/login">
            <Button variant="ghost" size="sm">{dict.common.signIn}</Button>
          </Link>
          <Link href="/signup">
            <Button size="sm">{dict.common.signUp}</Button>
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 pb-20 pt-12 md:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-300">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              {dict.landing.badge}
            </div>
            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl md:text-6xl">
              {dict.landing.heroTitle}{" "}
              <span className="text-gradient">{dict.landing.heroHighlight}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              {dict.landing.heroSubtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/signup">
                <Button size="lg">
                  {dict.landing.ctaPrimary}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#models">
                <Button variant="outline" size="lg">{dict.landing.ctaSecondary}</Button>
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-8">
              {dict.landing.stats.map((stat, index) => (
                <div key={index}>
                  <div className="text-2xl font-bold text-white">{stat.value}</div>
                  <div className="text-xs text-zinc-500">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Preview */}
          <div className="relative">
            <div className="animate-float-slow rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-white/[0.01] p-3 shadow-2xl shadow-violet-950/40">
              <div className="rounded-2xl border border-white/10 bg-[#0c0c14] p-4">
                <div className="mb-3 flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
                  <span className="ml-2 text-[11px] text-zinc-500">studio · canvas</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    "from-violet-600/60 to-fuchsia-500/40",
                    "from-orange-500/50 to-rose-500/40",
                    "from-cyan-500/40 to-blue-600/50",
                    "from-emerald-500/40 to-teal-600/40",
                  ].map((gradient, index) => (
                    <div
                      key={index}
                      className={`relative aspect-square overflow-hidden rounded-xl bg-gradient-to-br ${gradient}`}
                    >
                      <div className="absolute inset-0 bg-grid opacity-20" />
                      {index === 0 && (
                        <span className="absolute left-2 top-2 rounded-md bg-black/40 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                          VIDEO
                        </span>
                      )}
                      {index === 0 && (
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25 backdrop-blur">
                            <Play className="h-4 w-4 fill-white text-white" />
                          </span>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <Wand2 className="h-3.5 w-3.5 text-violet-300" />
                  <span className="truncate text-[11px] text-zinc-400">
                    {locale === "zh"
                      ? "夜晚霓虹东京上空的电影级无人机镜头…"
                      : "A cinematic drone shot over neon Tokyo at night…"}
                  </span>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-4 -right-2 hidden rounded-xl border border-white/10 bg-[#0c0c14] px-3 py-2 text-xs text-zinc-300 shadow-xl sm:block">
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400" />
              {locale === "zh" ? "画布自动保存" : "Canvas auto-saved"}
            </div>
          </div>
        </div>
      </section>

      {/* Models */}
      <section id="models" className="relative z-10 mx-auto max-w-7xl px-5 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{dict.landing.modelsTitle}</h2>
          <p className="mt-3 text-zinc-400">{dict.landing.modelsSubtitle}</p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
              <Play className="h-4 w-4 text-violet-300" />
              {dict.landing.videoModels}
            </div>
            <div className="space-y-3">
              {VIDEO_MODELS.map((model) => (
                <ModelRow key={model.id} model={model} locale={locale} />
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
              <Images className="h-4 w-4 text-fuchsia-300" />
              {dict.landing.imageModels}
            </div>
            <div className="space-y-3">
              {IMAGE_MODELS.map((model) => (
                <ModelRow key={model.id} model={model} locale={locale} />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="relative z-10 mx-auto max-w-7xl px-5 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{dict.landing.featuresTitle}</h2>
          <p className="mt-3 text-zinc-400">{dict.landing.featuresSubtitle}</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {dict.landing.features.map((feature, index) => {
            const Icon = featureIcons[index] ?? Layers;
            return (
              <div
                key={feature.title}
                className="group rounded-2xl border border-white/10 bg-white/[0.02] p-6 transition hover:border-violet-400/30 hover:bg-white/[0.04]"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 text-violet-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mb-2 text-sm font-semibold text-white">{feature.title}</h3>
                <p className="text-sm leading-relaxed text-zinc-400">{feature.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Canvas */}
      <section id="canvas" className="relative z-10 mx-auto max-w-7xl px-5 py-20">
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.05] to-transparent">
          <div className="grid items-center gap-10 p-8 md:p-12 lg:grid-cols-2">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-300">
                <Frame className="h-3.5 w-3.5 text-violet-300" />
                {dict.nav.canvas}
              </div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {dict.landing.canvasTitle}
              </h2>
              <p className="mt-4 text-zinc-400">{dict.landing.canvasBody}</p>
              <ul className="mt-6 space-y-2.5">
                {dict.landing.canvasPoints.map((point) => (
                  <li key={point} className="flex items-center gap-2 text-sm text-zinc-300">
                    <CircleCheck className="h-4 w-4 text-emerald-400" />
                    {point}
                  </li>
                ))}
              </ul>
              <Link href="/signup" className="mt-8 inline-block">
                <Button>{dict.landing.ctaPrimary}</Button>
              </Link>
            </div>
            <div className="relative h-72 overflow-hidden rounded-2xl border border-white/10 bg-[#0a0a12]">
              <div className="absolute inset-0 bg-grid opacity-40" />
              <div className="absolute left-8 top-10 h-24 w-32 rounded-lg bg-gradient-to-br from-violet-600/50 to-fuchsia-500/30 shadow-lg" />
              <div className="absolute right-10 top-16 h-28 w-24 rounded-lg bg-gradient-to-br from-orange-500/40 to-rose-500/30 shadow-lg" />
              <div className="absolute bottom-10 left-20 h-20 w-28 rounded-lg bg-gradient-to-br from-cyan-500/40 to-blue-600/30 shadow-lg" />
              <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
                <path d="M140 92 C 220 110, 250 140, 300 160" stroke="rgba(167,139,250,0.5)" strokeWidth="2" fill="none" strokeDasharray="6 6" />
              </svg>
              <div className="absolute bottom-4 right-4 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-[11px] text-zinc-400 backdrop-blur">
                100%
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="relative z-10 mx-auto max-w-3xl px-5 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{dict.pricing.faqTitle}</h2>
        </div>
        <div className="mt-10 space-y-3">
          {dict.pricing.faq.map((item) => (
            <details
              key={item.q}
              className="rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4"
            >
              <summary className="cursor-pointer text-sm font-medium text-white">
                {item.q}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="relative z-10 mx-auto max-w-5xl px-5 py-24 text-center">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {dict.landing.ctaTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-zinc-400">{dict.landing.ctaBody}</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/signup">
            <Button size="lg">
              {dict.landing.ctaPrimary}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/pricing">
            <Button variant="outline" size="lg">{dict.nav.pricing}</Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-8 text-xs text-zinc-500 sm:flex-row">
          <div className="flex items-center gap-3">
            <Logo showWordmark />
          </div>
          <div className="flex items-center gap-5">
            <Link href="/pricing" className="transition hover:text-zinc-300">{dict.nav.pricing}</Link>
            <Link href="/login" className="transition hover:text-zinc-300">{dict.common.signIn}</Link>
            <span>© 2026 {APP_NAME}. {dict.landing.footerRights}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
