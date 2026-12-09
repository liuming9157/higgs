import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { user as users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { badRequest, json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function POST() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return unauthorized();

  if (!isStripeConfigured()) {
    return Response.json(
      { error: "stripe_not_configured", message: "Stripe is not configured" },
      { status: 503 },
    );
  }

  const [profile] = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1);

  if (!profile?.stripeCustomerId) {
    return badRequest("No billing account yet", "no_customer");
  }

  const session = await getStripe().billingPortal.sessions.create({
    customer: profile.stripeCustomerId,
    return_url: `${env.appUrl}/billing`,
  });

  return json({ url: session.url });
}
