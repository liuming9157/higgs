"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Coins } from "lucide-react";
import { refreshCredits } from "@/lib/credits-client";
import { useI18n } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";

export default function BillingSuccessPage() {
  const { dict } = useI18n();
  const [credits, setCredits] = useState<number | null>(null);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const value = Number(params.get("credits") ?? NaN);
    if (Number.isFinite(value) && value > 0) setCredits(value);
    setDemo(params.get("demo") === "1");
    refreshCredits();
  }, []);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15">
        <CheckCircle2 className="h-8 w-8 text-emerald-400" />
      </div>
      <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
        {dict.billing.successTitle}
      </h1>
      <p className="mt-2 text-sm text-zinc-400">{dict.billing.successBody}</p>

      {credits !== null && (
        <div className="mt-4 flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">
          <Coins className="h-4 w-4" />+{credits.toLocaleString()} {dict.common.credits}
        </div>
      )}

      {demo && (
        <p className="mt-3 text-[11px] text-amber-300">{dict.billing.demoNotice}</p>
      )}

      <div className="mt-7 flex gap-3">
        <Link href="/studio">
          <Button>{dict.billing.successCta}</Button>
        </Link>
        <Link href="/billing">
          <Button variant="outline">{dict.nav.billing}</Button>
        </Link>
      </div>
    </div>
  );
}
