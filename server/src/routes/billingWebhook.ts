import { Router, raw } from "express";
import { env } from "../env.js";
import { stripeClient } from "../services/stripe.js";
import { grantCredits } from "../services/credits.js";
import { activateSubscription, PLAN_DAYS } from "../services/premium.js";

const router = Router();

// Mounted directly on the app (see index.ts) with express.raw() instead of
// express.json() — Stripe's signature check needs the exact raw request
// body, which the global JSON parser would already have consumed/reformatted.
router.post(
  "/",
  raw({ type: "application/json" }),
  async (req, res) => {
    if (!env.stripe.enabled || !env.stripe.webhookSecret) {
      return res.status(503).json({ error: "Stripe not configured" });
    }

    const sig = req.headers["stripe-signature"];
    let event;
    try {
      event = stripeClient().webhooks.constructEvent(
        req.body,
        sig as string,
        env.stripe.webhookSecret
      );
    } catch (err) {
      return res.status(400).json({ error: `Webhook signature verification failed` });
    }

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as {
        metadata?: Record<string, string>;
      };
      const meta = session.metadata ?? {};
      const userId = Number(meta.userId);

      try {
        if (userId && meta.kind === "credits") {
          const credits = Number(meta.credits);
          if (credits > 0) {
            await grantCredits(userId, credits, "purchase", "Stripe credit purchase");
          }
        } else if (userId && meta.kind === "subscription") {
          const plan = meta.plan as keyof typeof PLAN_DAYS;
          if (plan === "monthly" || plan === "quarterly") {
            await activateSubscription(userId, plan);
          }
        }
      } catch (err) {
        // Log and still 200 — Stripe retries on non-2xx, and retrying a
        // malformed event forever won't fix it. Needs manual reconciliation.
        console.error("Failed to apply Stripe checkout completion:", err);
      }
    }

    res.json({ received: true });
  }
);

export default router;
