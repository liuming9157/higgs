export const LOCALES = ["en", "zh"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_COOKIE = "higgs_locale";

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "en" || value === "zh";
}

export const LOCALE_LABELS: Record<Locale, string> = {
  en: "English",
  zh: "中文",
};
