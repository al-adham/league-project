import { Router } from "express";
import { z } from "zod";
import { execute } from "../db/pool.js";
import { env } from "../env.js";
import { authMiddleware } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler, badRequest } from "../util/http.js";
import { grantCredits, getBalance, listTransactions } from "../services/credits.js";
import { activateSubscription, premiumStatus } from "../services/premium.js";
import { createCreditsCheckoutSession, createSubscriptionCheckoutSession } from "../services/stripe.js";

const router = Router();
router.use(authMiddleware);

// Stripe configured (STRIPE_SECRET_KEY set): checkout/subscribe hand back a
// real Checkout Session URL and the client redirects there; the purchase is
// only granted once the webhook confirms payment (see routes/billingWebhook.ts).
// Not configured: falls back to the original DEMO economy — grants instantly,
// no real charge — so local dev and pre-launch environments keep working.

router.get(
  "/status",
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    res.json({
      premium: await premiumStatus(userId),
      credits: await getBalance(userId),
      transactions: await listTransactions(userId),
      liveBilling: env.stripe.enabled,
    });
  })
);

const checkoutSchema = z.object({ credits: z.number().int().min(1).max(100000) });
router.post(
  "/checkout",
  validateBody(checkoutSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    if (env.stripe.enabled) {
      const url = await createCreditsCheckoutSession({ userId, credits: req.body.credits });
      return res.json({ url });
    }
    await grantCredits(userId, req.body.credits, "purchase", "DEMO credit purchase");
    res.json({ ok: true, balance: await getBalance(userId) });
  })
);

const subscribeSchema = z.object({ plan: z.enum(["monthly", "quarterly"]) });
router.post(
  "/subscribe",
  validateBody(subscribeSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    const plan = req.body.plan as "monthly" | "quarterly";
    if (env.stripe.enabled) {
      const url = await createSubscriptionCheckoutSession({ userId, plan });
      return res.json({ url });
    }
    await activateSubscription(userId, plan);
    res.json({ ok: true, premium: await premiumStatus(userId) });
  })
);

router.post(
  "/cancel",
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    // Live subscriptions still cancel locally (access ends at period end);
    // this does not yet call Stripe to cancel the recurring billing itself.
    if (env.stripe.enabled)
      throw badRequest("Live subscription cancellation isn't wired yet — contact support.");
    await execute(
      `UPDATE premium_subscriptions SET is_active = FALSE, cancelled_at = NOW()
       WHERE user_id = :u AND is_active = TRUE`,
      { u: userId }
    );
    res.json({ ok: true, premium: await premiumStatus(userId) });
  })
);

export default router;
