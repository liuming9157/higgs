import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { transactions, user as users } from "@/lib/db/schema";
import { addCredits } from "@/lib/credits";
import { findSubscriptionPlan } from "@/lib/billing/plans";
import { env } from "@/lib/env";
import { sendReceiptEmail } from "@/lib/email";
import { getStripe, isStripeConfigured } from "@/lib/stripe";

export async function POST(request: Request) {
  if (!isStripeConfigured() || !env.stripeWebhookSecret) {
    return Response.json({ error: "stripe_not_configured" }, { status: 503 });
  }

  const signature = (await headers()).get("stripe-signature");
  if (!signature) {
    return Response.json({ error: "missing_signature" }, { status: 400 });
  }

  const payload = await request.text();
  let event;
  try {
    event = getStripe().webhooks.constructEvent(
      payload,
      signature,
      env.stripeWebhookSecret,
    );
  } catch (error) {
    console.error("[stripe] invalid signature", error);
    return Response.json({ error: "invalid_signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await onCheckoutCompleted(event.data.object as any);
        break;
      case "invoice.paid":
        await onInvoicePaid(event.data.object as any);
        break;
      case "customer.subscription.deleted":
        await onSubscriptionDeleted(event.data.object as any);
        break;
      default:
        break;
    }
  } catch (error) {
    console.error("[stripe] webhook handler failed", error);
    return Response.json({ error: "handler_failed" }, { status: 500 });
  }

  return Response.json({ received: true });
}

async function onCheckoutCompleted(session: any) {
  const userId: string | undefined = session.metadata?.userId;
  if (!userId) return;

  const kind: string = session.metadata?.kind ?? "credits";
  const planId: string | undefined = session.metadata?.planId;
  const credits = Number(session.metadata?.credits ?? 0);

  if (credits > 0) {
    await addCredits(userId, credits);
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (kind === "subscription" && planId) {
    patch.plan = planId;
    if (session.subscription) patch.stripeSubscriptionId = String(session.subscription);
  }
  await db.update(users).set(patch).where(eq(users.id, userId));

  await db
    .update(transactions)
    .set({
      status: "completed",
      stripePaymentIntentId: session.payment_intent ? String(session.payment_intent) : null,
      stripeSubscriptionId: session.subscription ? String(session.subscription) : null,
    })
    .where(eq(transactions.stripeSessionId, session.id));

  const email: string | undefined = session.customer_details?.email;
  if (email && credits > 0) {
    await sendReceiptEmail(email, {
      credits,
      amount: session.amount_total ?? 0,
      currency: session.currency ?? "usd",
    }).catch((error) => console.error("[stripe] receipt email failed", error));
  }
}

async function onInvoicePaid(invoice: any) {
  // Initial subscription invoices are handled in checkout.session.completed.
  if (invoice.billing_reason !== "subscription_cycle") return;

  const subscriptionId = invoice.subscription
    ? String(invoice.subscription)
    : invoice.parent?.subscription_details?.subscription
      ? String(invoice.parent.subscription_details.subscription)
      : null;
  if (!subscriptionId) return;

  const [profile] = await db
    .select()
    .from(users)
    .where(eq(users.stripeSubscriptionId, subscriptionId))
    .limit(1);
  if (!profile) return;

  const plan = findSubscriptionPlan(profile.plan);
  const credits =
    plan?.creditsPerMonth ??
    Number(invoice.lines?.data?.[0]?.metadata?.credits ?? 0) ??
    0;
  if (credits > 0) await addCredits(profile.id, credits);
}

async function onSubscriptionDeleted(subscription: any) {
  const subscriptionId = subscription.id ? String(subscription.id) : null;
  if (subscriptionId) {
    await db
      .update(users)
      .set({ plan: "free", stripeSubscriptionId: null, updatedAt: new Date() })
      .where(eq(users.stripeSubscriptionId, subscriptionId));
  }
  const customerId = subscription.customer ? String(subscription.customer) : null;
  if (customerId) {
    await db
      .update(users)
      .set({ plan: "free", updatedAt: new Date() })
      .where(eq(users.stripeCustomerId, customerId));
  }
}
