import http from "http";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./env.js";
import { errorHandler } from "./util/http.js";
import { attachWebSocket } from "./ws.js";
import { startScheduler } from "./services/scheduler.js";
import { UPLOADS_ROOT } from "./middleware/upload.js";

import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import teamRoutes from "./routes/teams.js";
import ladderRoutes from "./routes/ladders.js";
import matchRoutes from "./routes/matches.js";
import notificationRoutes from "./routes/notifications.js";
import adminRoutes from "./routes/admin.js";
import statsRoutes from "./routes/stats.js";
import seasonRoutes from "./routes/seasons.js";
import openChallengeRoutes from "./routes/openChallenges.js";
import leaderboardRoutes from "./routes/leaderboards.js";
import billingRoutes from "./routes/billing.js";
import billingWebhookRoutes from "./routes/billingWebhook.js";
import presetRoutes from "./routes/presets.js";
import xpEventRoutes from "./routes/xpEvents.js";
import disputeRoutes from "./routes/disputes.js";
import searchRoutes from "./routes/search.js";

const app = express();

// Behind a proxy every request looks like it comes from the proxy, so the login
// limiter would count all users as one IP. TRUST_PROXY tells Express how many
// hops to trust when reading X-Forwarded-For.
if (env.trustProxy > 0) app.set("trust proxy", env.trustProxy);

app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
  })
);
// Mounted before express.json(): Stripe's signature check needs the exact
// raw request body, which the JSON parser would already have consumed.
app.use("/api/billing/webhook", billingWebhookRoutes);

app.use(express.json());
app.use(cookieParser());

// Global, gentle rate limit.
app.use(
  rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.get("/api/health", (_req, res) => res.json({ ok: true, ts: Date.now() }));

// User-uploaded avatars/header photos. Filenames are server-generated
// (see middleware/upload.ts), so serving the directory as-is is safe.
app.use("/uploads", express.static(UPLOADS_ROOT));

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/ladders", ladderRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/stats", statsRoutes);
app.use("/api/seasons", seasonRoutes);
app.use("/api/open-challenges", openChallengeRoutes);
app.use("/api/leaderboards", leaderboardRoutes);
app.use("/api/billing", billingRoutes);
app.use("/api/presets", presetRoutes);
app.use("/api/xp-events", xpEventRoutes);
app.use("/api/disputes", disputeRoutes);
app.use("/api/search", searchRoutes);

app.use(errorHandler);

const server = http.createServer(app);
attachWebSocket(server);

server.listen(env.port, () => {
  console.log(`🚀 LeaguePlay API on http://localhost:${env.port}`);
  console.log(`   WebSocket on ws://localhost:${env.port}/ws`);
  startScheduler();
});
