"use client";

import Link from "next/link";
import { Check, Coins, Sparkles, ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { APP_NAME, APP_URL } from "@/lib/app";
import { CREDIT_PACKS, SUBSCRIPTION_PLANS } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/app/logo";
import { LocaleSwitcher } from "@/components/i18n/locale-switcher";
import { Button } from "@/components/ui/button";

function priceLabel(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

export default function PricingPage() {
  const { dict, locale } = useI18n();

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "FAQPage",
        mainEntity: dict.pricing.faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
      {
        "@type": "Product",
        name: `${APP_NAME} credits`,
        description: dict.pricing.subtitle,
        brand: { "@type": "Brand", name: APP_NAME },
        offers: CREDIT_PACKS.map((pack) => ({
          "@type": "Offer",
          name: pack.name[locale],
          price: (pack.priceCents / 100).toFixed(2),
          priceCurrency: pack.currency.toUpperCase(),
          url: `${APP_URL}/pricing`,
          availability: "https://schema.org/InStock",
        })),
      },
    ],
  };

  return (
    <div className="relative min-h-screen bg-[#08080c] text-zinc-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/3 h-[28rem] w-[28rem] rounded-full bg-violet-600/20 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 h-[24rem] w-[24rem] rounded-full bg-fuchsia-600/15 blur-[130px]" />
      </div>

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-4">
          <Logo />
          <Link href="/" className="hidden items-center gap-1 text-xs text-zinc-400 hover:text-white sm:flex">
            <ArrowLeft className="h-3.5 w-3.5" />
            {dict.common.back}
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <LocaleSwitcher compact />
          <Link href="/login">
            <Button variant="ghost" size="sm">{dict.common.signIn}</Button>
          </Link>
          <Link href="/signup">
            <Button size="sm">{dict.common.signUp}</Button>
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 py-12">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{dict.pricing.title}</h1>
          <p className="mt-3 text-zinc-400">{dict.pricing.subtitle}</p>
        </div>

        <h2 className="mt-14 mb-4 text-sm font-semibold text-white">{dict.pricing.plans}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {SUBSCRIPTION_PLANS.map((plan) => (
            <div
              key={plan.id}
              className="relative flex flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-white/[0.06] to-transparent p-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-white">{plan.name[locale]}</h3>
                <span className="flex items-center gap-1 rounded-full bg-amber-400/10 px-2.5 py-0.5 text-[11px] text-amber-200">
                  <Coins className="h-3 w-3" />
                  {plan.creditsPerMonth.toLocaleString()}
                </span>
              </div>
              <div className="mt-3 text-3xl font-bold text-white">
                {priceLabel(plan.priceCents)}
                <span className="text-sm font-normal text-zinc-500"> {dict.common.perMonth}</span>
              </div>
              <ul className="mt-4 space-y-2">
                {plan.features[locale].map((feature) => (
                  <li key={feature} className="flex items-center gap-2 text-sm text-zinc-300">
                    <Check className="h-4 w-4 text-emerald-400" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link href="/signup" className="mt-6">
                <Button className="w-full">{dict.pricing.choosePlan}</Button>
              </Link>
            </div>
          ))}
        </div>

        <h2 className="mt-14 mb-4 text-sm font-semibold text-white">{dict.pricing.creditPacks}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <div
              key={pack.id}
              className={cn(
                "flex flex-col rounded-2xl border bg-white/[0.03] p-5",
                pack.popular ? "border-violet-400/40" : "border-white/10",
              )}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">{pack.name[locale]}</h3>
                {pack.popular && (
                  <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] text-violet-300">
                    {dict.billing.popular}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-500">{pack.description[locale]}</p>
              <div className="mt-3 text-2xl font-bold text-white">{priceLabel(pack.priceCents)}</div>
              <div className="mt-1 flex items-center gap-1 text-xs text-amber-200">
                <Coins className="h-3.5 w-3.5" />
                {pack.credits.toLocaleString()} {dict.common.credits}
              </div>
              <Link href="/signup" className="mt-4">
                <Button variant="secondary" className="w-full">{dict.pricing.buyPack}</Button>
              </Link>
            </div>
          ))}
        </div>

        <div className="mx-auto mt-16 max-w-2xl">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
            <Sparkles className="h-4 w-4 text-violet-300" />
            {dict.pricing.faqTitle}
          </h2>
          <div className="space-y-2">
            {dict.pricing.faq.map((item) => (
              <details
                key={item.q}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
              >
                <summary className="cursor-pointer text-sm font-medium text-white">
                  {item.q}
                </summary>
                <p className="mt-2 text-sm text-zinc-400">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 py-8 text-center text-xs text-zinc-600">
        © 2026 {APP_NAME}. {dict.landing.footerRights}
      </footer>
    </div>
  );
}
