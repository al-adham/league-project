import Stripe from "stripe";
import { env } from "../env.js";

// Lazy singleton: only constructed when a key is present, so the demo
// economy keeps working untouched in environments without Stripe configured.
let client: Stripe | null = null;

export function stripeClient(): Stripe {
  if (!env.stripe.secretKey) throw new Error("Stripe is not configured");
  if (!client) client = new Stripe(env.stripe.secretKey);
  return client;
}

// $1 per 100 credits (1 cent/credit).
export function creditsToCents(credits: number): number {
  return credits;
}

export const PLAN_PRICE_CENTS = { monthly: 499, quarterly: 1299 } as const;
export const PLAN_INTERVAL = {
  monthly: { interval: "month" as const, interval_count: 1 },
  quarterly: { interval: "month" as const, interval_count: 3 },
};

export async function createCreditsCheckoutSession(params: {
  userId: number;
  credits: number;
}): Promise<string> {
  const stripe = stripeClient();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: `${params.credits} LeaguePlay Credits` },
          unit_amount: creditsToCents(params.credits),
        },
        quantity: 1,
      },
    ],
    metadata: { userId: String(params.userId), kind: "credits", credits: String(params.credits) },
    success_url: `${env.clientOrigin}/premium?checkout=success`,
    cancel_url: `${env.clientOrigin}/premium?checkout=cancelled`,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return session.url;
}

export async function createSubscriptionCheckoutSession(params: {
  userId: number;
  plan: keyof typeof PLAN_PRICE_CENTS;
}): Promise<string> {
  const stripe = stripeClient();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: `LeaguePlay Premium — ${params.plan}` },
          unit_amount: PLAN_PRICE_CENTS[params.plan],
          recurring: PLAN_INTERVAL[params.plan],
        },
        quantity: 1,
      },
    ],
    metadata: { userId: String(params.userId), kind: "subscription", plan: params.plan },
    success_url: `${env.clientOrigin}/premium?checkout=success`,
    cancel_url: `${env.clientOrigin}/premium?checkout=cancelled`,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout URL");
  return session.url;
}
