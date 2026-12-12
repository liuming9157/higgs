import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";

export const DEFAULT_CREDITS = 120;

export async function getCreditBalance(userId: string): Promise<number> {
  const rows = await db
    .select({ credits: user.credits })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.credits ?? 0;
}

/**
 * Atomically deduct credits. Returns the new balance, or `null` when the user
 * does not have enough credits (nothing is deducted in that case).
 */
export async function deductCredits(
  userId: string,
  amount: number,
): Promise<number | null> {
  if (amount <= 0) return getCreditBalance(userId);

  const rows = await db
    .update(user)
    .set({ credits: sql`${user.credits} - ${amount}`, updatedAt: new Date() })
    .where(and(eq(user.id, userId), gte(user.credits, amount)))
    .returning({ credits: user.credits });

  return rows[0]?.credits ?? null;
}

export async function addCredits(userId: string, amount: number): Promise<number> {
  const rows = await db
    .update(user)
    .set({ credits: sql`${user.credits} + ${amount}`, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .returning({ credits: user.credits });
  return rows[0]?.credits ?? 0;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Transaction-aware credit refund. Must use the transaction executor: with
 * `postgres-js` `max: 1`, calling the global `db` inside a transaction waits
 * forever for the only connection.
 */
export async function addCreditsTx(
  tx: Tx,
  userId: string,
  amount: number,
): Promise<number> {
  const rows = await tx
    .update(user)
    .set({ credits: sql`${user.credits} + ${amount}`, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .returning({ credits: user.credits });
  return rows[0]?.credits ?? 0;
}
