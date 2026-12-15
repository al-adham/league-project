import dotenv from "dotenv";
dotenv.config();

const isProd = (process.env.NODE_ENV ?? "development") === "production";

/** A value is "weak" if it's a placeholder we ship for local dev. */
function isWeak(v: string): boolean {
  return /change-me|^dev-|^leagueplay$|^root$|^password/i.test(v.trim());
}

/**
 * Read a secret/credential.
 * - Production: must be set AND not a known weak/dev placeholder, else throw.
 * - Development: falls back to `devFallback` for convenience.
 */
function secret(name: string, devFallback: string): string {
  const v = process.env[name];
  if (isProd) {
    if (!v) throw new Error(`Missing required env var in production: ${name}`);
    if (isWeak(v))
      throw new Error(
        `Refusing to start: ${name} is set to a weak/default value in production`
      );
    return v;
  }
  return v ?? devFallback;
}

/**
 * CORS origin, used with credentials: true. Must be an explicit origin, never
 * a wildcard. Production must set it explicitly rather than silently falling
 * back to the dev default.
 */
function clientOrigin(): string {
  const v = process.env.CLIENT_ORIGIN;
  if (isProd) {
    if (!v) throw new Error("Missing required env var in production: CLIENT_ORIGIN");
    if (v.trim() === "*")
      throw new Error("CLIENT_ORIGIN cannot be '*' when credentials are enabled");
    return v;
  }
  return v ?? "http://localhost:5173";
}

export const env = {
  port: parseInt(process.env.PORT ?? "4000", 10),
  nodeEnv: process.env.NODE_ENV ?? "development",
  clientOrigin: clientOrigin(),
  // How many reverse proxies sit in front of the server (load balancer, Render,
  // Nginx...). 0 = none, the client connects directly. Needed so rate limits see
  // the real client IP instead of the proxy's (LP-30).
  trustProxy: Math.max(0, parseInt(process.env.TRUST_PROXY ?? "0", 10) || 0),
  // Optional: unset in dev/staging falls back to the instant-grant demo
  // economy (see routes/billing.ts). Set both to take real payments — a
  // secret key without a webhook secret is refused below, since checkout
  // would charge cards but never actually grant anything.
  stripe: (() => {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (secretKey && !webhookSecret) {
      throw new Error(
        "STRIPE_SECRET_KEY is set without STRIPE_WEBHOOK_SECRET — checkout would charge cards " +
          "but the webhook couldn't verify the confirmation, so nothing would ever be granted."
      );
    }
    return { secretKey, webhookSecret, enabled: !!secretKey };
  })(),
  // Optional: powers AI scoreboard-photo analysis on result submission (see
  // services/scoreVision.ts). Unset disables that one feature only — manual
  // result entry keeps working either way.
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  db: {
    host: process.env.DB_HOST ?? "localhost",
    port: parseInt(process.env.DB_PORT ?? "3306", 10),
    user: secret("DB_USER", "leagueplay"),
    password: secret("DB_PASSWORD", "leagueplay"),
    database: process.env.DB_NAME ?? "leagueplay",
  },
  jwt: {
    accessSecret: secret("JWT_ACCESS_SECRET", "dev-access-secret"),
    refreshSecret: secret("JWT_REFRESH_SECRET", "dev-refresh-secret"),
    accessTtl: process.env.ACCESS_TOKEN_TTL ?? "15m",
    refreshTtl: process.env.REFRESH_TOKEN_TTL ?? "7d",
  },
  isProd,
};
