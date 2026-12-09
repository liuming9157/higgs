"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Coins, CreditCard, ExternalLink, Sparkles } from "lucide-react";
import { apiGet, apiSend } from "@/lib/client-api";
import { refreshCredits } from "@/lib/credits-client";
import { useI18n } from "@/lib/i18n/provider";
import { CREDIT_PACKS, SUBSCRIPTION_PLANS } from "@/lib/billing/plans";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { MeResponse } from "@/lib/types";

interface Transaction {
  id: string;
  planId: string | null;
  kind: string;
  amount: number;
  currency: string;
  credits: number;
  status: string;
  createdAt: string;
}

function priceLabel(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export default function BillingPage() {
  const { dict, locale } = useI18n();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);

  const stripeConfigured =
    !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY &&
    !/placeholder|replace_me/i.test(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);

  async function load() {
    const [meData, txData] = await Promise.all([
      apiGet<MeResponse>("/api/me"),
      apiGet<{ transactions: Transaction[] }>("/api/transactions").catch(() => ({ transactions: [] })),
    ]);
    setMe(meData);
    setTransactions(txData.transactions);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function checkout(kind: "credits" | "subscription", id: string) {
    setError(null);
    setBusy(id);
    try {
      const result = await apiSend<{ url: string; demo?: boolean }>(
        "/api/stripe/checkout",
        "POST",
        { kind, id },
      );
      if (result.demo) {
        setDemo(true);
        await load();
        refreshCredits();
        return;
      }
      if (result.url) window.location.href = result.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.errors.generic);
    } finally {
      setBusy(null);
    }
  }

  async function openPortal() {
    setBusy("portal");
    try {
      const result = await apiSend<{ url: string }>("/api/stripe/portal", "POST");
      if (result.url) window.location.href = result.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : dict.errors.generic);
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Spinner className="h-6 w-6 text-violet-400" />
      </div>
    );
  }

  const plan = SUBSCRIPTION_PLANS.find((p) => p.id === me?.user.plan);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{dict.billing.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{dict.billing.subtitle}</p>
        </div>
        <Button variant="outline" onClick={openPortal} disabled={busy === "portal" || !stripeConfigured}>
          {busy === "portal" ? <Spinner /> : <ExternalLink className="h-4 w-4" />}
          {dict.billing.portal}
        </Button>
      </div>

      {!stripeConfigured && (
        <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
          <strong className="font-semibold">{dict.billing.notConfiguredTitle}: </strong>
          {dict.billing.notConfiguredBody}
        </div>
      )}
      {demo && (
        <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200">
          {dict.billing.demoNotice}
        </div>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-amber-500/10 to-transparent p-5">
          <div className="flex items-center gap-2 text-xs text-amber-200">
            <Coins className="h-4 w-4" />
            {dict.billing.balance}
          </div>
          <div className="mt-2 text-3xl font-bold text-white">
            {me?.user.credits.toLocaleString() ?? 0}
          </div>
          <div className="text-[11px] text-zinc-500">{dict.common.credits}</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Sparkles className="h-4 w-4" />
            {dict.billing.currentPlan}
          </div>
          <div className="mt-2 text-xl font-bold text-white">
            {plan ? plan.name[locale] : dict.billing.planFree}
          </div>
          <div className="text-[11px] text-zinc-500">
            {plan ? `${plan.creditsPerMonth.toLocaleString()} ${dict.common.credits} ${dict.billing.perMonth}` : "—"}
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <CreditCard className="h-4 w-4" />
            {dict.billing.history}
          </div>
          <div className="mt-2 text-xl font-bold text-white">{transactions.length}</div>
          <div className="text-[11px] text-zinc-500">{dict.common.oneTime}</div>
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      )}

      <h2 className="mt-8 mb-3 text-sm font-semibold text-white">{dict.billing.creditPacks}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {CREDIT_PACKS.map((pack) => (
          <div
            key={pack.id}
            className={cn(
              "relative flex flex-col rounded-2xl border bg-white/[0.03] p-5",
              pack.popular ? "border-violet-400/40" : "border-white/10",
            )}
          >
            {pack.popular && (
              <span className="absolute -top-2.5 left-5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                {dict.billing.popular}
              </span>
            )}
            <h3 className="text-sm font-semibold text-white">{pack.name[locale]}</h3>
            <p className="mt-1 text-xs text-zinc-500">{pack.description[locale]}</p>
            <div className="mt-3 flex items-baseline gap-1">
              <span className="text-2xl font-bold text-white">{priceLabel(pack.priceCents, pack.currency)}</span>
              <span className="text-[11px] text-zinc-500">{dict.common.oneTime}</span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-xs text-amber-200">
              <Coins className="h-3.5 w-3.5" />
              {pack.credits.toLocaleString()} {dict.common.credits}
            </div>
            <Button
              className="mt-4 w-full"
              variant={pack.popular ? "primary" : "secondary"}
              onClick={() => checkout("credits", pack.id)}
              disabled={busy !== null}
            >
              {busy === pack.id ? <Spinner /> : null}
              {dict.billing.buyCredits}
            </Button>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold text-white">{dict.billing.plans}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {SUBSCRIPTION_PLANS.map((item) => (
          <div key={item.id} className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{item.name[locale]}</h3>
              <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-zinc-300">
                {item.creditsPerMonth.toLocaleString()} {dict.common.credits} {dict.billing.perMonth}
              </span>
            </div>
            <div className="mt-3 text-2xl font-bold text-white">
              {priceLabel(item.priceCents, item.currency)}
              <span className="text-xs font-normal text-zinc-500"> {dict.common.perMonth}</span>
            </div>
            <ul className="mt-3 space-y-1.5">
              {item.features[locale].map((feature) => (
                <li key={feature} className="flex items-center gap-2 text-xs text-zinc-400">
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  {feature}
                </li>
              ))}
            </ul>
            <Button
              className="mt-4 w-full"
              variant="secondary"
              onClick={() => checkout("subscription", item.id)}
              disabled={busy !== null || me?.user.plan === item.id}
            >
              {busy === item.id ? <Spinner /> : null}
              {me?.user.plan === item.id ? dict.billing.currentPlan : dict.billing.subscribe}
            </Button>
          </div>
        ))}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold text-white">{dict.billing.history}</h2>
      {transactions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-sm text-zinc-500">
          {dict.billing.noHistory}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          {transactions.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3 last:border-b-0"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-white">
                  {tx.planId ?? tx.kind}
                </div>
                <div className="text-[11px] text-zinc-500">{formatDate(tx.createdAt, locale)}</div>
              </div>
              <div className="flex items-center gap-3 text-right">
                <span className="text-xs text-amber-200">+{tx.credits}</span>
                <span className="text-xs text-zinc-300">{priceLabel(tx.amount, tx.currency)}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px]",
                    tx.status === "completed"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-white/10 text-zinc-400",
                  )}
                >
                  {tx.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 text-center">
        <Link href="/studio" className="text-xs text-violet-300 hover:text-violet-200">
          {dict.dashboard.viewStudio}
        </Link>
      </div>
    </div>
  );
}
