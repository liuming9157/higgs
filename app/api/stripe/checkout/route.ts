import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/lib/db";
import { transactions, user as users } from "@/lib/db/schema";
import { addCredits } from "@/lib/credits";
import { findCreditPack, findSubscriptionPlan } from "@/lib/billing/plans";
import { priceIdForProduct } from "@/lib/billing/price-ids";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { env } from "@/lib/env";
import { badRequest, json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/session";

export async function POST(request: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as {
    kind?: "credits" | "subscription";
    id?: string;
  };

  if (!body.kind || !body.id) {
    return badRequest("Missing kind or id");
  }

  const pack = body.kind === "credits" ? findCreditPack(body.id) : undefined;
  const plan = body.kind === "subscription" ? findSubscriptionPlan(body.id) : undefined;
  if (!pack && !plan) return badRequest("Unknown product", "unknown_product");

  const credits = pack?.credits ?? plan?.creditsPerMonth ?? 0;
  const amountCents = pack?.priceCents ?? plan?.priceCents ?? 0;

  // ---- Development simulation when Stripe is not configured ---------------
  if (!isStripeConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return Response.json(
        { error: "stripe_not_configured", message: "Stripe is not configured" },
        { status: 503 },
      );
    }

    if (credits > 0) {
      await addCredits(sessionUser.id, credits);
    }
    if (plan) {
      await db
        .update(users)
        .set({ plan: plan.id, updatedAt: new Date() })
        .where(eq(users.id, sessionUser.id));
    }
    await db.insert(transactions).values({
      id: nanoid(),
      userId: sessionUser.id,
      planId: body.id,
      kind: body.kind,
      amount: amountCents,
      currency: "usd",
      credits,
      status: "completed",
    });

    return json({
      url: `/billing/success?demo=1&credits=${credits}`,
      demo: true,
    });
  }

  // ---- Real Stripe checkout ----------------------------------------------
  const stripe = getStripe();

  const [profile] = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1);

  let customerId = profile?.stripeCustomerId ?? null;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: sessionUser.email,
      name: sessionUser.name,
      metadata: { userId: sessionUser.id },
    });
    customerId = customer.id;
    await db
      .update(users)
      .set({ stripeCustomerId: customerId })
      .where(eq(users.id, sessionUser.id));
  }

  const priceId = priceIdForProduct(body.kind, body.id);
  if (!priceId) {
    return badRequest("Price not configured for this product", "price_not_configured");
  }

  const checkout = await stripe.checkout.sessions.create({
    mode: body.kind === "subscription" ? "subscription" : "payment",
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${env.appUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.appUrl}/billing?canceled=1`,
    allow_promotion_codes: true,
    metadata: {
      userId: sessionUser.id,
      kind: body.kind,
      planId: body.id,
      credits: String(credits),
    },
    ...(body.kind === "subscription"
      ? {
          subscription_data: {
            metadata: {
              userId: sessionUser.id,
              planId: body.id,
              credits: String(credits),
            },
          },
        }
      : {}),
  });

  await db.insert(transactions).values({
    id: nanoid(),
    userId: sessionUser.id,
    stripeSessionId: checkout.id,
    planId: body.id,
    kind: body.kind,
    amount: amountCents,
    currency: "usd",
    credits,
    status: "pending",
  });

  return json({ url: checkout.url });
}
