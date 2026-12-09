"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CreditCard,
  Frame,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Sparkles,
  X,
  Coins,
} from "lucide-react";
import { signOut, useSession } from "@/lib/auth-client";
import { apiGet } from "@/lib/client-api";
import { useI18n } from "@/lib/i18n/provider";
import { CREDITS_EVENT } from "@/lib/credits-client";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { LocaleSwitcher } from "@/components/i18n/locale-switcher";
import { Spinner } from "@/components/ui/spinner";

interface MeResponse {
  user: {
    id: string;
    name: string;
    email: string;
    image: string | null;
    credits: number;
    plan: string;
  };
  stats: { generations: number; assets: number; canvases: number };
}

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const { dict } = useI18n();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const loadMe = useCallback(async () => {
    try {
      const data = await apiGet<MeResponse>("/api/me");
      setMe(data);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!isPending && !session) {
      router.replace("/login");
    }
  }, [isPending, session, router]);

  useEffect(() => {
    if (session) void loadMe();
  }, [session, loadMe, pathname]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ credits?: number }>).detail;
      if (typeof detail?.credits === "number") {
        setMe((prev) =>
          prev ? { ...prev, user: { ...prev.user, credits: detail.credits! } } : prev,
        );
      } else {
        void loadMe();
      }
    };
    window.addEventListener(CREDITS_EVENT, handler);
    return () => window.removeEventListener(CREDITS_EVENT, handler);
  }, [loadMe]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (isPending || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#08080c]">
        <Spinner className="h-6 w-6 text-violet-400" />
      </div>
    );
  }

  const nav: NavItem[] = [
    { href: "/dashboard", label: dict.nav.dashboard, icon: <LayoutDashboard className="h-4 w-4" /> },
    { href: "/studio", label: dict.nav.studio, icon: <Sparkles className="h-4 w-4" /> },
    { href: "/canvas", label: dict.nav.canvas, icon: <Frame className="h-4 w-4" /> },
    { href: "/assets", label: dict.nav.assets, icon: <Images className="h-4 w-4" /> },
    { href: "/billing", label: dict.nav.billing, icon: <CreditCard className="h-4 w-4" /> },
  ];

  const user = me?.user;
  const initials = (user?.name ?? session.user?.name ?? "U")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const sidebar = (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className="flex items-center justify-between px-1">
        <Logo href="/dashboard" />
        <button
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <Link
        href="/studio"
        className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-900/30 transition hover:from-violet-400 hover:to-fuchsia-400"
      >
        <Plus className="h-4 w-4" />
        {dict.studio.generate}
      </Link>

      <nav className="flex flex-col gap-1">
        {nav.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-white/10 text-white"
                  : "text-zinc-400 hover:bg-white/5 hover:text-white",
              )}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-3">
        <Link
          href="/billing"
          className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 transition hover:border-violet-400/30 hover:bg-white/[0.06]"
        >
          <span className="flex items-center gap-2 text-xs text-zinc-400">
            <Coins className="h-4 w-4 text-amber-300" />
            {dict.common.credits}
          </span>
          <span className="text-sm font-semibold text-white">
            {user ? user.credits.toLocaleString() : "—"}
          </span>
        </Link>

        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xs font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-white">
              {user?.name ?? session.user?.name}
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {user?.email ?? session.user?.email}
            </div>
          </div>
          <button
            onClick={async () => {
              await signOut();
              router.push("/");
            }}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            aria-label={dict.common.signOut}
            title={dict.common.signOut}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#08080c]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-white/10 bg-[#0b0b12] lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-white/10 bg-[#0b0b12]">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-white/10 bg-[#08080c]/80 px-4 backdrop-blur-lg">
          <div className="flex items-center gap-2">
            <button
              className="rounded-lg p-2 text-zinc-300 hover:bg-white/10 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-xs text-zinc-500 sm:flex">
              <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
                {user?.plan === "free" ? dict.billing.planFree : user?.plan}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LocaleSwitcher compact />
            <Link
              href="/billing"
              className="flex items-center gap-1.5 rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/15"
            >
              <Coins className="h-3.5 w-3.5" />
              {user ? user.credits.toLocaleString() : "—"}
            </Link>
          </div>
        </header>

        <main className="min-h-[calc(100vh-3.5rem)]">{children}</main>
      </div>
    </div>
  );
}
