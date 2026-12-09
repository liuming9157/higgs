import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

/** Read the Better Auth session inside Route Handlers / Server Actions. */
export async function getServerSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Returns the session user or null. Convenience wrapper for API routes. */
export async function getSessionUser() {
  const session = await getServerSession();
  return session?.user ?? null;
}
