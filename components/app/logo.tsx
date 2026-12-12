import Link from "next/link";
import { cn } from "@/lib/utils";
import { APP_NAME, splitAppName } from "@/lib/app";

export function Logo({
  className,
  href = "/",
  showWordmark = true,
}: {
  className?: string;
  href?: string;
  showWordmark?: boolean;
}) {
  const { first, rest } = splitAppName(APP_NAME);
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2", className)}>
      <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-orange-400 shadow-lg shadow-violet-900/40">
        <span className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-orange-400 opacity-60 blur-md transition group-hover:opacity-90" />
        <svg
          viewBox="0 0 24 24"
          className="relative h-4 w-4 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 20V4h4l4 7 4-7h4v16" />
        </svg>
      </span>
      {showWordmark && (
        <span className="text-[15px] font-bold tracking-tight text-white">
          {first}
          {rest ? <span className="text-zinc-400"> {rest}</span> : null}
        </span>
      )}
    </Link>
  );
}
