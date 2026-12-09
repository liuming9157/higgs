"use client";

import { Globe } from "lucide-react";
import { useI18n } from "@/lib/i18n/provider";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, setLocale } = useI18n();

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-0.5",
        compact ? "text-[11px]" : "text-xs",
      )}
    >
      <Globe className="ml-2 h-3.5 w-3.5 text-zinc-400" />
      {LOCALES.map((code: Locale) => (
        <button
          key={code}
          onClick={() => setLocale(code)}
          className={cn(
            "rounded-full px-2.5 py-1 font-medium transition",
            locale === code
              ? "bg-white text-zinc-900"
              : "text-zinc-400 hover:text-white",
          )}
        >
          {LOCALE_LABELS[code]}
        </button>
      ))}
    </div>
  );
}
