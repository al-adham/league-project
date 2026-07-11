import bcrypt from "bcryptjs";
import { execute, query, withTransaction } from "./pool.js";
import type { RowDataPacket } from "mysql2";

/**
 * Idempotent-ish seed. Safe to run on an empty DB. Re-running may create
 * duplicate matches but users/teams/ladders are guarded by unique keys.
 */
async function seed() {
  // Seed data uses well-known demo passwords — never run it against production.
  if ((process.env.NODE_ENV ?? "development") === "production") {
    console.error("Refusing to seed: NODE_ENV=production (demo data uses known passwords).");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash("password123", 10);

  const users = [
    { username: "admin", email: "admin@leagueplay.gg", gamertag: "Overseer", is_admin: true },
    { username: "ace", email: "ace@leagueplay.gg", gamertag: "AceHigh" },
    { username: "blitz", email: "blitz@leagueplay.gg", gamertag: "BlitzKid" },
    { username: "nova", email: "nova@leagueplay.gg", gamertag: "Nova7" },
    { username: "rogue", email: "rogue@leagueplay.gg", gamertag: "RogueOne" },
    { username: "viper", email: "viper@leagueplay.gg", gamertag: "ViperX" },
    { username: "zen", email: "zen@leagueplay.gg", gamertag: "ZenMode" },
  ];

  const userIds: Record<string, number> = {};
  for (const u of users) {
    await execute(
      `INSERT INTO users (username, email, password_hash, gamertag, is_admin)
       VALUES (:username, :email, :hash, :gamertag, :admin)
       ON DUPLICATE KEY UPDATE gamertag = VALUES(gamertag)`,
      { ...u, hash: passwordHash, admin: (u as { is_admin?: boolean }).is_admin ? 1 : 0 }
    );
    const rows = await query<RowDataPacket>(
      `SELECT id FROM users WHERE username = :u`,
      { u: u.username }
    );
    userIds[u.username] = rows[0].id;
  }

  const teams = [
    { name: "Nightfall Esports", tag: "NF", owner: "ace" },
    { name: "Apex Reign", tag: "APX", owner: "nova" },
    { name: "Zero Latency", tag: "0L", owner: "viper" },
    { name: "Static Surge", tag: "SS", owner: "zen" },
  ];
  const teamIds: Record<string, number> = {};
  for (const t of teams) {
    const ownerId = userIds[t.owner];
    await withTransaction(async (conn) => {
      const [res] = await conn.query<import("mysql2").ResultSetHeader>(
        `INSERT INTO teams (name, tag, owner_id, rating)
         VALUES (:name, :tag, :owner, 1000)
         ON DUPLICATE KEY UPDATE tag = VALUES(tag)`,
        { name: t.name, tag: t.tag, owner: ownerId }
      );
      const teamRows = await query<RowDataPacket>(
        `SELECT id FROM teams WHERE name = :n`,
        { n: t.name }
      );
      const teamId = res.insertId || teamRows[0].id;
      teamIds[t.name] = teamId;
      await conn.query(
        `INSERT IGNORE INTO team_members (team_id, user_id, role) VALUES (:team, :owner, 'owner')`,
        { team: teamId, owner: ownerId }
      );
    });
  }

  // Add a couple of members to teams.
  await execute(
    `INSERT IGNORE INTO team_members (team_id, user_id, role)
     VALUES (:t1, :u1, 'member'), (:t2, :u2, 'captain')`,
    {
      t1: teamIds["Nightfall Esports"],
      u1: userIds["blitz"],
      t2: teamIds["Apex Reign"],
      u2: userIds["rogue"],
    }
  );

  // Full catalog: game × platform × region × mode. Names are stable
  // ("BO2 · PS5 · NA · 4v4") so re-seeding is idempotent.
  const GAMES = [
    {
      code: "BO1",
      name: "Call of Duty: Black Ops",
      map_pool: ["Summit", "Firing Range", "Nuketown", "Hazard", "Villa", "Jungle", "Radiation"],
    },
    {
      code: "BO2",
      name: "Call of Duty: Black Ops II",
      map_pool: ["Raid", "Standoff", "Slums", "Dig", "Hijacked", "Express", "Meltdown"],
    },
  ];
  const PLATFORMS = ["PS4", "PS5"];
  const REGIONS = ["EU", "NA"];
  const MODES = ["1v1", "2v2", "3v3", "4v4"];

  // Real CWL-style competitive format per team-size bracket. Hardpoint debuted
  // in Black Ops II, so BO1's flagship 4v4 bracket runs Domination instead.
  function formatFor(gameCode: string, mode: string): string {
    if (mode === "1v1" || mode === "2v2") return "Search & Destroy";
    if (mode === "3v3") return "Capture the Flag";
    return gameCode === "BO2" ? "Hardpoint" : "Domination";
  }
  function rulesetFor(format: string): Record<string, unknown> {
    switch (format) {
      case "Search & Destroy":
        return { format, rounds_to_win: 6, overtime: true, round_time_sec: 60 };
      case "Capture the Flag":
        return { format, score_limit: 3, time_limit_min: 10 };
      case "Hardpoint":
        return { format, score_limit: 250, time_limit_min: 8, rotation_sec: 60 };
      case "Domination":
        return { format, score_limit: 200, time_limit_min: 10 };
      default:
        return { format };
    }
  }

  const ladderIds: Record<string, number> = {}; // keyed by ladder name
  for (const g of GAMES) {
    for (const platform of PLATFORMS) {
      for (const region of REGIONS) {
        for (const mode of MODES) {
          const name = `${g.code} · ${platform} · ${region} · ${mode}`;
          const format = formatFor(g.code, mode);
          const rules = rulesetFor(format);
          const existing = await query<RowDataPacket>(
            `SELECT id FROM ladders WHERE name = :name ORDER BY id ASC LIMIT 1`,
            { name }
          );
          if (existing[0]) {
            ladderIds[name] = existing[0].id;
            await execute(
              `UPDATE ladders SET map_pool = :pool, region = :region, format = :format, ruleset = :rules
               WHERE id = :id`,
              {
                pool: JSON.stringify(g.map_pool),
                region,
                format,
                rules: JSON.stringify(rules),
                id: existing[0].id,
              }
            );
            continue;
          }
          const res = await execute(
            `INSERT INTO ladders (name, game, platform, mode, format, region, ruleset, map_pool)
             VALUES (:name, :game, :platform, :mode, :format, :region, :rules, :pool)`,
            {
              name,
              game: g.name,
              platform,
              mode,
              format,
              region,
              rules: JSON.stringify(rules),
              pool: JSON.stringify(g.map_pool),
            }
          );
          ladderIds[name] = res.insertId;
        }
      }
    }
  }

  // Default landing combo for the global switcher — populate its 4 brackets.
  const defaultCombo = MODES.map((m) => ladderIds[`BO2 · PS5 · NA · ${m}`]);
  const primaryLadderId = ladderIds["BO2 · PS5 · NA · 4v4"];

  // ---- Seasons ----
  // One active current season, plus one finished past season for the archive.
  await execute(
    `INSERT INTO seasons (name, slug, starts_at, ends_at, roster_lock_at, is_active)
     VALUES ('Spring 2026', 'spring-2026', '2026-03-01 00:00:00', '2026-05-31 23:59:59',
             '2026-05-24 00:00:00', FALSE)
     ON DUPLICATE KEY UPDATE name = VALUES(name)`
  );
  await execute(
    `INSERT INTO seasons (name, slug, starts_at, ends_at, roster_lock_at, is_active)
     VALUES ('Summer 2026', 'summer-2026', '2026-06-01 00:00:00', '2026-08-31 23:59:59',
             '2026-08-24 00:00:00', TRUE)
     ON DUPLICATE KEY UPDATE name = VALUES(name)`
  );
  const seasonRows = await query<RowDataPacket>(`SELECT id, slug FROM seasons`);
  const seasonIds: Record<string, number> = {};
  for (const s of seasonRows) seasonIds[s.slug] = s.id;
  const activeSeasonId = seasonIds["summer-2026"];
  const pastSeasonId = seasonIds["spring-2026"];

  // Enroll all teams into the default combo's four brackets so the switcher's
  // landing view (BO2 · PS5 · NA) is populated across 1v1–4v4.
  for (const teamName of Object.keys(teamIds)) {
    for (const ladderId of defaultCombo) {
      await execute(
        `INSERT IGNORE INTO ladder_teams (ladder_id, team_id, rating, season_id)
         VALUES (:l, :t, 1000, :s)`,
        { l: ladderId, t: teamIds[teamName], s: activeSeasonId }
      );
    }
  }
  // Backfill any pre-existing enrollments without a season.
  await execute(`UPDATE ladder_teams SET season_id = :s WHERE season_id IS NULL`, {
    s: activeSeasonId,
  });

  // Finalized records for the past season so /seasons has something to show.
  const pastStandings = [
    { team: "Nightfall Esports", wins: 14, losses: 3, rating: 1180, rank: 1 },
    { team: "Apex Reign", wins: 11, losses: 6, rating: 1090, rank: 2 },
    { team: "Zero Latency", wins: 8, losses: 9, rating: 980, rank: 3 },
    { team: "Static Surge", wins: 4, losses: 13, rating: 880, rank: 4 },
  ];
  for (const s of pastStandings) {
    await execute(
      `INSERT INTO season_records
         (season_id, ladder_id, team_id, wins, losses, rating, peak_rating, final_rank)
       VALUES (:season, :ladder, :team, :wins, :losses, :rating, :rating, :rank)
       ON DUPLICATE KEY UPDATE wins = VALUES(wins), losses = VALUES(losses),
         rating = VALUES(rating), final_rank = VALUES(final_rank)`,
      {
        season: pastSeasonId,
        ladder: primaryLadderId,
        team: teamIds[s.team],
        wins: s.wins,
        losses: s.losses,
        rating: s.rating,
        rank: s.rank,
      }
    );
  }

  // ---- Progression: rank tiers, trophies, badges ----
  const tiers = [
    { name: "Bronze", min: 0, max: 499, color: "#CD7F32" },
    { name: "Silver", min: 500, max: 1499, color: "#C0C0C0" },
    { name: "Gold", min: 1500, max: 3499, color: "#FFD700" },
    { name: "Platinum", min: 3500, max: 6999, color: "#5BC0DE" },
    { name: "Diamond", min: 7000, max: 14999, color: "#48D1CC" },
    { name: "Elite", min: 15000, max: 9999999, color: "#F5F500" },
  ];
  for (const t of tiers) {
    await execute(
      `INSERT INTO rank_tiers (name, min_xp, max_xp, color_hex)
       SELECT :name, :min, :max, :color FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM rank_tiers WHERE name = :name)`,
      { name: t.name, min: t.min, max: t.max, color: t.color }
    );
  }

  const trophies = [
    { code: "season_first", name: "Season Champion", rarity: "gold", type: "placement", desc: "1st place on a ladder at season end" },
    { code: "season_second", name: "Season Runner-Up", rarity: "standard", type: "placement", desc: "2nd place on a ladder at season end" },
    { code: "tourney_winner", name: "Tournament Winner", rarity: "gold", type: "tournament", desc: "Won a tournament" },
    { code: "wins_100", name: "Centurion", rarity: "platinum", type: "achievement", desc: "100 career wins" },
    { code: "dispute_free", name: "Clean Season", rarity: "standard", type: "achievement", desc: "10+ matches, 0 disputes in a season" },
    { code: "potw", name: "Player of the Week", rarity: "gold", type: "special", desc: "Most wins in a 7-day window" },
  ];
  for (const t of trophies) {
    await execute(
      `INSERT INTO trophies (code, name, description, rarity, type)
       VALUES (:code, :name, :desc, :rarity, :type)
       ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)`,
      t
    );
  }

  const badges = [
    { code: "founder", name: "Founder", type: "event" },
    { code: "summer_2026", name: "Summer 2026", type: "seasonal" },
    { code: "premium", name: "Premium", type: "premium" },
    { code: "grinder", name: "Grinder", type: "achievement" },
  ];
  for (const b of badges) {
    await execute(
      `INSERT INTO badges (code, name, type) VALUES (:code, :name, :type)
       ON DUPLICATE KEY UPDATE name = VALUES(name)`,
      b
    );
  }

  // Give the demo owners some XP + a couple of awards so profiles look alive.
  const aceId = userIds["ace"];
  await execute(`UPDATE users SET xp = 1850, total_wins = 14, total_losses = 6 WHERE id = :id`, { id: aceId });
  await execute(`UPDATE users SET xp = 720 WHERE id = :id`, { id: userIds["nova"] });
  await execute(`UPDATE users SET xp = 240 WHERE id = :id`, { id: userIds["viper"] });

  const grantTrophy = async (username: string, code: string, ctx: string, pinned = false) => {
    await execute(
      `INSERT INTO user_trophies (user_id, trophy_id, earned_context, is_pinned)
       SELECT :u, tr.id, :ctx, :pin FROM trophies tr WHERE tr.code = :code
       AND NOT EXISTS (SELECT 1 FROM user_trophies ut WHERE ut.user_id = :u
                       AND ut.trophy_id = (SELECT id FROM trophies WHERE code = :code))`,
      { u: userIds[username], code, ctx, pin: pinned ? 1 : 0 }
    );
  };
  await grantTrophy("ace", "season_first", "1st Place - BOIII 4v4 Spring 2026", true);
  await grantTrophy("ace", "wins_100", "100 career wins");
  await grantTrophy("nova", "season_second", "2nd Place - BOIII 4v4 Spring 2026", true);

  const grantBadge = async (username: string, code: string, slot: number | null) => {
    await execute(
      `INSERT INTO user_badges (user_id, badge_id, equipped_slot)
       SELECT :u, b.id, :slot FROM badges b WHERE b.code = :code
       ON DUPLICATE KEY UPDATE equipped_slot = VALUES(equipped_slot)`,
      { u: userIds[username], code, slot }
    );
  };
  await grantBadge("ace", "founder", 1);
  await grantBadge("ace", "summer_2026", 2);

  // ---- Economy: give ace premium + credits, everyone a few credits ----
  await execute(`UPDATE users SET credits = 50`);
  await execute(`UPDATE users SET credits = 250 WHERE id = :id`, { id: aceId });
  await execute(
    `INSERT INTO premium_subscriptions (user_id, plan, started_at, expires_at, is_active)
     SELECT :u, 'quarterly', NOW(), (NOW() + INTERVAL 90 DAY), TRUE FROM DUAL
     WHERE NOT EXISTS (
       SELECT 1 FROM premium_subscriptions WHERE user_id = :u AND is_active = TRUE
     )`,
    { u: aceId }
  );
  await execute(
    `INSERT INTO credit_transactions (user_id, amount, type, note)
     VALUES (:u, 250, 'admin_grant', 'Seed grant')`,
    { u: aceId }
  );

  // A live site-wide double-XP weekend so the banner shows on boot.
  await execute(
    `INSERT INTO xp_events (name, multiplier, starts_at, ends_at, is_site_wide)
     SELECT 'Launch Double XP', 2.0, (NOW() - INTERVAL 1 HOUR), (NOW() + INTERVAL 2 DAY), TRUE
     FROM DUAL
     WHERE NOT EXISTS (SELECT 1 FROM xp_events WHERE name = 'Launch Double XP')`
  );

  console.log("✅ Seed complete.");
  console.log("   Login: admin@leagueplay.gg / password123 (admin)");
  console.log("   Login: ace@leagueplay.gg / password123");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
