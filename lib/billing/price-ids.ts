import "server-only";

/** Map a sellable product id to its Stripe Price id (server-only). */
export function priceIdForProduct(
  kind: "credits" | "subscription",
  id: string,
): string | undefined {
  const map: Record<string, string | undefined> = {
    "credits-starter": process.env.STRIPE_PRICE_CREDITS_STARTER,
    "credits-pro": process.env.STRIPE_PRICE_CREDITS_PRO,
    "credits-studio": process.env.STRIPE_PRICE_CREDITS_STUDIO,
    "creator-monthly": process.env.STRIPE_PRICE_PLAN_CREATOR_MONTHLY,
    "studio-monthly": process.env.STRIPE_PRICE_PLAN_STUDIO_MONTHLY,
  };
  const value = map[id];
  if (!value || /placeholder/i.test(value)) return undefined;
  return value;
}
