# LeaguePlay

A GameBattles-style competitive gaming ladder platform for PC custom-client CoD
(BOIII, IW7x, Plutonium, etc). Teams register → join ladders → challenge each
other → post match results → ELO rankings update.

Swiss / neo-brutalist UI: monospace accents, high contrast, sharp edges,
electric-yellow accent (`#F5F500`).

## Stack

| Layer    | Tech                                                   |
| -------- | ------------------------------------------------------ |
| Frontend | React + Vite + TypeScript + TailwindCSS               |
| Server   | Node + Express + TypeScript (`tsx`)                    |
| Data     | MySQL 8 via `mysql2` (raw SQL)                         |
| Auth     | JWT access + httpOnly refresh cookie, `bcryptjs`       |
| State    | React Query (server) + Zustand (UI/auth)              |
| Realtime | `ws` WebSocket push + 30s notification polling fallback|

## Monorepo layout

```
leagueplay/
├── shared/   # Types shared by client + server (consumed via @shared/* alias)
├── server/   # Express API + MySQL + services (elo, notifications, resolution)
├── client/   # React app
└── docker-compose.yml   # MySQL + Redis
```

## Quick start

```bash
# 1. Install everything (npm workspaces)
npm install

# 2. Start MySQL (and Redis) via Docker
npm run db:up

# 3. Configure the server env
cp server/.env.example server/.env      # values already match docker-compose

# 4. Create the schema + seed demo data
npm run migrate
npm run seed

# 5. Run both apps (server :4000, client :5173)
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` and `/ws` to the
backend on :4000.

### Seeded logins (password: `password123`)

- `admin@leagueplay.gg` — admin (dispute queue, ladder management)
- `ace@leagueplay.gg` — owner of **Nightfall Esports**
- `nova@leagueplay.gg`, `viper@leagueplay.gg`, `zen@leagueplay.gg` — other owners

All four demo teams are enrolled in the **BOIII 4v4 SnD** ladder, so you can post
a challenge immediately.

## Match flow

```
challenge (PENDING)
  → challenged team accepts → IN_PROGRESS
  → both teams submit results → AWAITING_RESULTS
      ├─ winners agree → COMPLETED  (ELO + W/L updated, both notified w/ delta)
      └─ winners differ → DISPUTED  (auto dispute record, admin resolves)
```

ELO: `K=32`, `expected = 1 / (1 + 10^((opp - me)/400))`,
`new = me + K * (actual - expected)`. Implemented in
[`server/src/services/elo.ts`](server/src/services/elo.ts); applied in
[`server/src/services/matchResolution.ts`](server/src/services/matchResolution.ts).

## API surface

| Group     | Routes                                                                 |
| --------- | --------------------------------------------------------------------- |
| `/api/auth`    | register, login, refresh, logout                                 |
| `/api/users`   | me (GET/PATCH), `:id`                                             |
| `/api/teams`   | CRUD, invite/accept/decline, kick, leave                         |
| `/api/ladders` | list, detail, standings, join, leave                            |
| `/api/matches` | challenge, list, detail, accept/decline/cancel, submit-result, dispute |
| `/api/notifications` | list, read, read-all                                       |
| `/api/admin`   | dispute queue + resolve, ladder create/archive, user search (admin only) |
| `/api/stats`   | platform totals (public)                                         |

## Scripts

| Command              | What                                          |
| -------------------- | --------------------------------------------- |
| `npm run dev`        | server + client concurrently                  |
| `npm run dev:server` | server only                                   |
| `npm run dev:client` | client only                                   |
| `npm run migrate`    | create DB + tables (idempotent)               |
| `npm run seed`       | demo users/teams/ladders                      |
| `npm run build`      | typecheck shared+server, build client         |
| `npm run db:up/down` | start/stop MySQL + Redis                       |

## Notes / scope

- Auth: access token kept in memory (Zustand) and silently refreshed from the
  httpOnly cookie on page load; React Query handles a one-shot 401 retry.
- Rate limiting: global 300/min + max 5 open pending challenges per team, and a
  team can't double-challenge the same opponent in one ladder.
- The admin panel routes exist server-side; a `/admin` UI page is a natural next
  addition (the API is ready: `GET /api/admin/disputes`, `POST /api/admin/disputes/:id/resolve`).
- WebSocket auth is via `?token=` query param on `/ws`; notifications also poll
  every 30s as a fallback.
