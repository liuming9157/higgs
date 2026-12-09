import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#08080c] px-6 text-center">
      <div className="text-6xl font-bold text-gradient">404</div>
      <p className="text-sm text-zinc-400">This page could not be found.</p>
      <div className="flex gap-2">
        <Link
          href="/"
          className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-4 py-2 text-sm font-medium text-white"
        >
          Home
        </Link>
        <Link
          href="/studio"
          className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-white/5"
        >
          Studio
        </Link>
      </div>
    </div>
  );
}
