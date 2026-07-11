import type { RowDataPacket } from "mysql2";
import { execute, queryOne } from "../db/pool.js";
import type { PremiumStatus } from "@shared/types.js";

// Perk limits surfaced for gating throughout the app.
export const OPEN_CHALLENGE_CAP = { free: 3, premium: 10 } as const;
export const JOIN_COOLDOWN_HOURS = { free: 24, premium: 0 } as const;
export const PLAN_DAYS = { monthly: 30, quarterly: 90 } as const;

/**
 * Deactivate any prior active subscription and start a fresh one. Shared by
 * the demo instant-activate path and the Stripe webhook handler so both
 * grant premium the same way.
 */
export async function activateSubscription(
  userId: number,
  plan: keyof typeof PLAN_DAYS
): Promise<void> {
  await execute(
    `UPDATE premium_subscriptions SET is_active = FALSE WHERE user_id = :u AND is_active = TRUE`,
    { u: userId }
  );
  await execute(
    `INSERT INTO premium_subscriptions (user_id, plan, started_at, expires_at, is_active)
     VALUES (:u, :plan, NOW(), (NOW() + INTERVAL :days DAY), TRUE)`,
    { u: userId, plan, days: PLAN_DAYS[plan] }
  );
}

/** True if the user has an active, unexpired premium subscription. */
export async function isPremium(userId: number): Promise<boolean> {
  const row = await queryOne<RowDataPacket>(
    `SELECT 1 FROM premium_subscriptions
     WHERE user_id = :u AND is_active = TRUE AND expires_at > NOW() LIMIT 1`,
    { u: userId }
  );
  return !!row;
}

/** Full premium status (plan + expiry) for display. */
export async function premiumStatus(userId: number): Promise<PremiumStatus> {
  const row = await queryOne<RowDataPacket>(
    `SELECT plan, expires_at FROM premium_subscriptions
     WHERE user_id = :u AND is_active = TRUE AND expires_at > NOW()
     ORDER BY expires_at DESC LIMIT 1`,
    { u: userId }
  );
  return {
    is_premium: !!row,
    plan: (row?.plan as PremiumStatus["plan"]) ?? null,
    expires_at: (row?.expires_at as string) ?? null,
  };
}

/**
 * A team is "premium" for dispute-priority purposes when its owner is premium.
 */
export async function isTeamPremium(teamId: number): Promise<boolean> {
  const owner = await queryOne<RowDataPacket>(`SELECT owner_id FROM teams WHERE id = :t`, {
    t: teamId,
  });
  if (!owner) return false;
  return isPremium(owner.owner_id as number);
}

/** Open-challenge cap based on premium status. */
export async function openChallengeCap(userId: number): Promise<number> {
  return (await isPremium(userId)) ? OPEN_CHALLENGE_CAP.premium : OPEN_CHALLENGE_CAP.free;
}
