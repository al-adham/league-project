# LeaguePlay — Full GameBattles Feature Set — Design Spec

**Date:** 2026-06-29
**Status:** Approved (design), in implementation
**Source requirements:** the user's "Full GameBattles Feature Set" implementation prompt (17 sections). This document records the agreed architecture, cross-cutting decisions, and slice decomposition. For exhaustive per-field DDL and feature behavior, the original prompt is authoritative; this spec captures *deltas, decisions, and structure* layered on top of the existing build.

---

## 1. Context

Existing stack (already built and running): React + Vite + TS client, Node + Express + TS (`tsx`) server, MySQL 8 via `mysql2` raw SQL, JWT auth (access + httpOnly refresh), React Query + Zustand, `ws` + 30s notification polling. Neo-brutalist UI with `primitives.tsx` + HUD components.

Conventions to follow (observed in code):
- Schema is an ordered array of DDL strings in `server/src/db/schema.ts`, applied by `server/src/db/migrate.ts` (no migration tracking; idempotent via `IF NOT EXISTS` + an `IGNORABLE` error-code set).
- Routes (`server/src/routes/*.ts`) are thin: zod `validateBody`, `asyncHandler`, throw via `util/http.ts` helpers (`badRequest`, `forbidden`, `notFound`, `conflict`). Named-param SQL via `query`/`queryOne`/`execute` from `db/pool.ts`.
- Business logic lives in `server/src/services/*.ts` (e.g. `elo.ts`, `matchResolution.ts`, `teams.ts`, `notifications.ts`).
- Shared domain types in `shared/src/types.ts`, consumed via `@shared/*`.
- Client: React Query hooks in `client/src/api/hooks.ts`, pages in `client/src/pages/`, routes in `App.tsx`.

## 2. Cross-cutting decisions (approved)

1. **Scope/pacing:** Build all 6 slices sequentially and autonomously; verify each slice before the next.
2. **Economy = mock checkout:** Full credits ledger + premium tables + gating logic. `POST /api/billing/*` grants instantly and writes a ledger row; no real payment provider. UI clearly labeled "DEMO".
3. **Records model = all three:** On match completion update (a) `season_records` wins/losses/rating (ladder rating is **season-scoped**), (b) `teams` all-time wins/losses (never reset), (c) each `match_players` participant's personal W/L on `users`. `teams.rating` retained as legacy/all-time; `ladder_teams.rating` mirrors the current season for live standings and resets on season end.
4. **Verification = tests + typecheck + live smoke:** `npm run build` must pass; Vitest covers critical logic (ELO, dual-report resolution, forfeit, season snapshot, XP award/tier, rating-band guard); each slice driven live (curl + Playwright) with screenshots.

## 3. Architecture additions

### Migrations
Extend `migrate.ts` `IGNORABLE` to also swallow `ER_DUP_FIELDNAME`, `ER_CANT_DROP_FIELD_OR_KEY`, `ER_FK_DUP_NAME`, `ER_DUP_KEY`. Each new table and each `ALTER TABLE ... ADD COLUMN` is a separate statement appended to `schemaStatements`, run in dependency order. Re-running `npm run migrate` stays safe.

### Services (new, under `server/src/services/`)
- `season.ts` — current-season lookup, enrollment-to-season binding, season-end snapshot (write `season_records.final_rank`, reset `ladder_teams` rating/wins/losses), roster-lock checks.
- `xp.ts` — `awardXp(userId, amount, reason)`, opponent-delta win bonus, milestone checks, active-`xp_events` multiplier lookup, tier resolution from `rank_tiers`.
- `credits.ts` — `grantCredits` / `spendCredits` writing `credit_transactions` + `users.credits` atomically; throws on insufficient balance.
- `premium.ts` — `isPremium(userId)`, `isTeamPremium(teamId)` (owner premium ⇒ team premium), perk-limit helpers (open-challenge cap, etc.).
- `forfeit.ts` — resolve a match as forfeit (type + team), reusing `matchResolution` record/ELO updates.
- `veto.ts` — veto-room state machine, turn order, auto-ban on timeout, final map-set computation.
- `scheduler.ts` — single in-process `setInterval` scheduler started from `index.ts`: auto-forfeit sweep (60s), POTW (weekly Monday), season-end checks, double-XP banner state. No new cron dependency.
- `trophies.ts` — auto-award on season end / milestones.

### Realtime
Per the requirements: Match Finder polls every 20s; veto room polls ~2s with a server-authoritative 60s per-pick timer (server auto-bans on expiry). All other realtime reuses the existing notification WS + 30s poll. No new WS channels.

### Frontend
New pages wired into `App.tsx`: `/ladders/:id/finder`, `/leaderboards`, `/matches/:id/veto`, `/seasons`, `/profile/:username/trophies` (keep existing `/profile/:id`), `/admin/disputes`, `/admin/events`, `/admin/seasons`. New hooks in `hooks.ts`; reuse `primitives.tsx` + HUD. Season picker is a shared component used on standings + leaderboards. A site-wide double-XP banner and a "ROSTER LOCKED" team banner are global components.

## 4. Slice decomposition (build order)

Each slice: schema → services → routes → shared types → client pages/hooks → seed data → Vitest for critical logic → `npm run build` → live smoke.

### Slice 1 — Foundation + Seasons
Idempotent migration runner. `seasons`, `season_records`; `ladder_teams.season_id`. `season.ts` service + season-end snapshot. Season-scoped standings (default = active season). Season picker on standings. `/seasons` archive page. `/admin/seasons` (create, set dates, trigger roster lock, end season). Seed: one active season + backfilled `season_records`. Tests: season snapshot/reset.

### Slice 2 — Match lifecycle overhaul
`open_challenges`, `match_players`, `map_veto_logs`; `matches.forfeit_type`/`forfeit_team_id`; `ladders.max_rating_diff`; `users.total_wins`/`total_losses`/`total_disputes`. Open-challenge routes + Match Finder page (`/ladders/:id/finder`, poll 20s). "Who's playing" lineup selection on accept/open-post. Dual-report flow with `scheduled_at`-gated submission, 3-hour window, auto-forfeit sweep, conflict→disputed, single-submit→forfeit. Rating-band + 24h-rematch guards (server-side, both direct and open). Map veto room (`/matches/:id/veto`). Tests: resolution agree/conflict/single-submit, forfeit, rating-band guard, veto state machine.

### Slice 3 — Progression
`rank_tiers`, `trophies`, `user_trophies`, `badges`, `user_badges`, `potw_awards`. `xp.ts` + `trophies.ts`. XP awarded on completion/dispute/milestone via `matchResolution`. Leaderboards page (`/leaderboards`: Most Wins, Highest Rated, Top XP, Most Matches, POTW; top 100 paginated; season picker). Trophy case (`/profile/:username/trophies`, pin up to 3). Badge slots (up to 5) on profile + next to team name in standings. POTW weekly cron. Seed: tiers, sample trophies/badges. Tests: XP award/bonus/milestone/tier resolution.

### Slice 4 — Economy + access
`premium_subscriptions`, `credit_transactions`, `match_presets`, `xp_events`; `users.credits`, `users.premium_double_xp_used`. `premium.ts` + `credits.ts`. Premium gating across routes (open-challenge cap 3/10, dispute escalation, roster-lock leave, instant eligibility, etc.). Credits costs (configurable) + spend/grant. Mock checkout (`/api/billing/checkout`, `/api/billing/subscribe`) + DEMO UI. Match presets (premium): load/save in challenge modals. Double-XP events + admin manager (`/admin/events`) + site-wide banner. Premium crown + extended profile customization. Tests: isPremium gating, credit spend insufficient-balance, double-XP multiplier.

### Slice 5 — Disputes v2
Enhance `disputes` (ticket_number, priority, opponent_response/proof, resolved_winner_team_id, staff_notes). `dispute_votes`. `users.dispute_count`/`dispute_wins`/`dispute_losses`. 3-hour file window, opponent response window, premium priority queue. Community voting (trusted voters: ≥10 matches, <3 disputes; 24h window; >60% wins else escalate; anonymous). Admin queue (`/admin/disputes`, premium-first, side-by-side proof, resolve → ELO/record update). Tests: vote eligibility/threshold/escalation, dispute resolution record updates.

### Slice 6 — Misc
Global search (teams by name, users by username). Username change via credits (old name reserved 30 days; records keep `user_id`). Record reset via credits (season W/L only, not ELO). Instant-match eligibility (free 24h join cooldown vs premium none). Paginated match history with filters on team + user profiles. Tests: username reservation, record-reset scope, eligibility cooldown.

## 5. Out of scope / YAGNI
- Real payment provider (mock only).
- Email/SMS notifications (in-app + WS only).
- Tournament bracket engine beyond credits/trophy hooks the spec references (tournaments are referenced as XP/credit/trophy sources; a full bracket system is a separate future spec — XP/credit/trophy award hooks are stubbed to accept a `tournament_id` but no bracket UI is built).
- Animated borders / heavy cosmetic polish beyond the premium banner-color + crown.

## 6. Risks
- **Schema churn on a live DB:** mitigated by idempotent runner + additive-only ALTERs.
- **Records-model coupling:** `matchResolution.ts` becomes the hub updating season + all-time + per-player + XP; covered by tests.
- **Autonomous compounding bugs:** mitigated by per-slice `npm run build` + Vitest + live smoke gates before advancing.
</content>
</invoke>
