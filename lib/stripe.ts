import "server-only";
import Stripe from "stripe";
import { env } from "@/lib/env";

/**
 * Stripe is created lazily so importing this module never throws when the key
 * is still a placeholder during local development.
 */
let client: Stripe | null = null;

export function getStripe(): Stripe {
  if (!client) {
    client = new Stripe(env.stripeSecretKey, {
      typescript: true,
    });
  }
  return client;
}

export function isStripeConfigured(): boolean {
  return (
    env.stripeSecretKey.length > 0 &&
    !/placeholder|replace_me/i.test(env.stripeSecretKey)
  );
}
