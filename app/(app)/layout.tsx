import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = {
  // The workspace is private; keep it out of search and AI-crawler indexes.
  robots: { index: false, follow: false },
};

// The workspace is session-gated and uses client routing hooks, so it is
// allowed to block on the server rather than prerendering an instant shell.
export const instant = false;

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
