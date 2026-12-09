import type { ReactNode } from "react";
import { AppShell } from "@/components/app/app-shell";

// The workspace is session-gated and uses client routing hooks, so it is
// allowed to block on the server rather than prerendering an instant shell.
export const instant = false;

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
