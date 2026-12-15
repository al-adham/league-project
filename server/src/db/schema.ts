// Schema DDL as ordered statements. Used by migrate.ts.
// Idempotent: every table uses CREATE TABLE IF NOT EXISTS.

export const schemaStatements: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    gamertag VARCHAR(100),
    avatar_url VARCHAR(255),
    xp INT DEFAULT 0,
    is_admin BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS teams (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    tag VARCHAR(10) NOT NULL,
    logo_url VARCHAR(255),
    owner_id INT NOT NULL,
    wins INT DEFAULT 0,
    losses INT DEFAULT 0,
    rating INT DEFAULT 1000,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_teams_owner FOREIGN KEY (owner_id) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS team_members (
    team_id INT NOT NULL,
    user_id INT NOT NULL,
    role ENUM('owner','captain','member') DEFAULT 'member',
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (team_id, user_id),
    CONSTRAINT fk_tm_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    CONSTRAINT fk_tm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS team_invites (
    id INT AUTO_INCREMENT PRIMARY KEY,
    team_id INT NOT NULL,
    invited_user_id INT NOT NULL,
    invited_by INT NOT NULL,
    status ENUM('pending','accepted','declined') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ti_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    CONSTRAINT fk_ti_user FOREIGN KEY (invited_user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ti_by FOREIGN KEY (invited_by) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS ladders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    game VARCHAR(100) NOT NULL,
    platform VARCHAR(50) NOT NULL,
    mode VARCHAR(50) NOT NULL,
    ruleset TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS ladder_teams (
    ladder_id INT NOT NULL,
    team_id INT NOT NULL,
    \`rank\` INT,
    wins INT DEFAULT 0,
    losses INT DEFAULT 0,
    rating INT DEFAULT 1000,
    last_delta INT DEFAULT 0,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (ladder_id, team_id),
    CONSTRAINT fk_lt_ladder FOREIGN KEY (ladder_id) REFERENCES ladders(id) ON DELETE CASCADE,
    CONSTRAINT fk_lt_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS matches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ladder_id INT NOT NULL,
    challenger_team_id INT NOT NULL,
    challenged_team_id INT NOT NULL,
    status ENUM('pending','accepted','declined','in_progress','awaiting_results','disputed','completed','cancelled') DEFAULT 'pending',
    scheduled_at TIMESTAMP NULL,
    accepted_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    map_set JSON,
    best_of INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_m_ladder FOREIGN KEY (ladder_id) REFERENCES ladders(id) ON DELETE CASCADE,
    CONSTRAINT fk_m_challenger FOREIGN KEY (challenger_team_id) REFERENCES teams(id),
    CONSTRAINT fk_m_challenged FOREIGN KEY (challenged_team_id) REFERENCES teams(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS match_results (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL,
    submitting_team_id INT NOT NULL,
    submitting_user_id INT NOT NULL,
    winner_team_id INT NOT NULL,
    score_challenger VARCHAR(20),
    score_challenged VARCHAR(20),
    proof_url VARCHAR(500),
    notes TEXT,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_result_per_team (match_id, submitting_team_id),
    CONSTRAINT fk_mr_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    CONSTRAINT fk_mr_team FOREIGN KEY (submitting_team_id) REFERENCES teams(id),
    CONSTRAINT fk_mr_user FOREIGN KEY (submitting_user_id) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS disputes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL,
    filed_by_team_id INT NOT NULL,
    filed_by_user_id INT NOT NULL,
    reason TEXT NOT NULL,
    proof_url VARCHAR(500),
    status ENUM('open','reviewing','resolved') DEFAULT 'open',
    resolution TEXT,
    resolved_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_d_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    CONSTRAINT fk_d_team FOREIGN KEY (filed_by_team_id) REFERENCES teams(id),
    CONSTRAINT fk_d_user FOREIGN KEY (filed_by_user_id) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(50) NOT NULL,
    payload JSON,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_n_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE INDEX idx_matches_ladder ON matches (ladder_id)`,
  `CREATE INDEX idx_matches_status ON matches (status)`,
  `CREATE INDEX idx_notifications_user ON notifications (user_id, is_read)`,

  // ===========================================================================
  // Slice 1 — Seasons & Arenas
  // ===========================================================================

  `CREATE TABLE IF NOT EXISTS seasons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(50) UNIQUE NOT NULL,
    starts_at TIMESTAMP NOT NULL,
    ends_at TIMESTAMP NOT NULL,
    roster_lock_at TIMESTAMP NULL,
    is_active BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Each ladder enrollment belongs to the season it was created in.
  `ALTER TABLE ladder_teams ADD COLUMN season_id INT NULL`,
  `ALTER TABLE ladder_teams
     ADD CONSTRAINT fk_lt_season FOREIGN KEY (season_id) REFERENCES seasons(id)`,

  // Per-season finalized team records (separate from all-time records on teams).
  `CREATE TABLE IF NOT EXISTS season_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    season_id INT NOT NULL,
    ladder_id INT NOT NULL,
    team_id INT NOT NULL,
    wins INT DEFAULT 0,
    losses INT DEFAULT 0,
    rating INT DEFAULT 1000,
    peak_rating INT DEFAULT 1000,
    final_rank INT NULL,
    UNIQUE KEY uq_season_record (season_id, ladder_id, team_id),
    CONSTRAINT fk_sr_season FOREIGN KEY (season_id) REFERENCES seasons(id) ON DELETE CASCADE,
    CONSTRAINT fk_sr_ladder FOREIGN KEY (ladder_id) REFERENCES ladders(id) ON DELETE CASCADE,
    CONSTRAINT fk_sr_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE INDEX idx_season_records_lookup ON season_records (season_id, ladder_id, rating)`,

  // ===========================================================================
  // Slice 2 — Match lifecycle (open challenges, lineups, veto, forfeits, bands)
  // ===========================================================================

  // Per-ladder max ELO gap allowed between challenger and challenged.
  `ALTER TABLE ladders ADD COLUMN max_rating_diff INT DEFAULT 200`,

  // Forfeit metadata on matches.
  `ALTER TABLE matches ADD COLUMN forfeit_type
     ENUM('no_show','result_no_submit','ineligible_player','rule_violation','admin') NULL`,
  // One-shot flag so the pre-forfeit warning is sent exactly once per match.
  `ALTER TABLE matches ADD COLUMN warning_sent BOOLEAN DEFAULT FALSE`,
  `ALTER TABLE matches ADD COLUMN forfeit_team_id INT NULL`,
  `ALTER TABLE matches
     ADD CONSTRAINT fk_m_forfeit_team FOREIGN KEY (forfeit_team_id) REFERENCES teams(id)`,

  // Per-player career records (separate from team records).
  `ALTER TABLE users ADD COLUMN total_wins INT DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN total_losses INT DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN total_disputes INT DEFAULT 0`,

  // Public availability board: teams post, eligible teams accept.
  `CREATE TABLE IF NOT EXISTS open_challenges (
    id INT AUTO_INCREMENT PRIMARY KEY,
    ladder_id INT NOT NULL,
    team_id INT NOT NULL,
    best_of INT DEFAULT 1,
    map_set JSON,
    expires_at TIMESTAMP NOT NULL,
    scheduled_at TIMESTAMP NULL,
    min_opponent_rating INT DEFAULT 0,
    max_opponent_rating INT DEFAULT 9999,
    status ENUM('open','accepted','expired','cancelled') DEFAULT 'open',
    accepted_by_team_id INT NULL,
    match_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_oc_ladder FOREIGN KEY (ladder_id) REFERENCES ladders(id) ON DELETE CASCADE,
    CONSTRAINT fk_oc_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    CONSTRAINT fk_oc_accepted FOREIGN KEY (accepted_by_team_id) REFERENCES teams(id),
    CONSTRAINT fk_oc_match FOREIGN KEY (match_id) REFERENCES matches(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE INDEX idx_open_challenges_board ON open_challenges (ladder_id, status, expires_at)`,

  // Which roster members actually played a match ("who's playing").
  `CREATE TABLE IF NOT EXISTS match_players (
    match_id INT NOT NULL,
    user_id INT NOT NULL,
    team_id INT NOT NULL,
    confirmed_at TIMESTAMP NULL,
    PRIMARY KEY (match_id, user_id),
    CONSTRAINT fk_mp_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    CONSTRAINT fk_mp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_mp_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Map veto / pick log for best-of-3+ matches.
  `CREATE TABLE IF NOT EXISTS map_veto_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL,
    team_id INT NOT NULL,
    map_name VARCHAR(100) NOT NULL,
    action ENUM('ban','pick','decider') NOT NULL,
    veto_order INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mvl_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    CONSTRAINT fk_mvl_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE INDEX idx_veto_match ON map_veto_logs (match_id, veto_order)`,

  // Allowed map pool per ladder (used by the veto room).
  `ALTER TABLE ladders ADD COLUMN map_pool JSON`,

  // Region (EU/NA) for the global game/platform/region/mode switcher.
  `ALTER TABLE ladders ADD COLUMN region ENUM('EU','NA') NULL`,
  `CREATE INDEX idx_ladders_scope ON ladders (game, platform, region, mode)`,

  // Veto state on the match itself.
  `ALTER TABLE matches ADD COLUMN veto_state
     ENUM('none','in_progress','complete') DEFAULT 'none'`,
  `ALTER TABLE matches ADD COLUMN veto_turn_team_id INT NULL`,
  `ALTER TABLE matches ADD COLUMN veto_deadline TIMESTAMP NULL`,

  // ===========================================================================
  // Slice 3 — Progression (XP, rank tiers, trophies, badges, POTW)
  // ===========================================================================

  `CREATE TABLE IF NOT EXISTS rank_tiers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    min_xp INT NOT NULL,
    max_xp INT NOT NULL,
    icon_url VARCHAR(255),
    color_hex VARCHAR(7)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS trophies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    icon_url VARCHAR(255),
    rarity ENUM('standard','gold','platinum') DEFAULT 'standard',
    type ENUM('placement','tournament','achievement','special') NOT NULL,
    code VARCHAR(50) UNIQUE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS user_trophies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    trophy_id INT NOT NULL,
    earned_context VARCHAR(255),
    earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_pinned BOOLEAN DEFAULT FALSE,
    CONSTRAINT fk_ut_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ut_trophy FOREIGN KEY (trophy_id) REFERENCES trophies(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE INDEX idx_user_trophies_user ON user_trophies (user_id)`,

  `CREATE TABLE IF NOT EXISTS badges (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    image_url VARCHAR(255),
    type ENUM('event','seasonal','achievement','premium') NOT NULL,
    code VARCHAR(50) UNIQUE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS user_badges (
    user_id INT NOT NULL,
    badge_id INT NOT NULL,
    equipped_slot TINYINT NULL,
    earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, badge_id),
    CONSTRAINT fk_ub_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ub_badge FOREIGN KEY (badge_id) REFERENCES badges(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS potw_awards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    week_start DATE NOT NULL,
    stat_wins INT,
    stat_rating INT,
    stat_ladder VARCHAR(100),
    awarded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_potw_week (week_start),
    CONSTRAINT fk_potw_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ===========================================================================
  // Slice 4 — Economy + access (premium, credits, presets, double-XP)
  // ===========================================================================

  `ALTER TABLE users ADD COLUMN credits INT DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN premium_double_xp_used BOOLEAN DEFAULT FALSE`,
  // Personal double-XP window (premium free monthly, or bought with credits).
  `ALTER TABLE users ADD COLUMN double_xp_until TIMESTAMP NULL`,

  `CREATE TABLE IF NOT EXISTS premium_subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    plan ENUM('monthly','quarterly') NOT NULL,
    started_at TIMESTAMP NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    cancelled_at TIMESTAMP NULL,
    CONSTRAINT fk_ps_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE INDEX idx_premium_active ON premium_subscriptions (user_id, is_active, expires_at)`,

  `CREATE TABLE IF NOT EXISTS credit_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    amount INT NOT NULL,
    type ENUM('purchase','tournament_prize','tournament_entry','escalation',
              'username_change','record_reset','double_xp','admin_grant') NOT NULL,
    reference_id INT NULL,
    note VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ct_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE INDEX idx_credit_tx_user ON credit_transactions (user_id, created_at)`,

  `CREATE TABLE IF NOT EXISTS match_presets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    ladder_id INT NULL,
    best_of INT DEFAULT 1,
    map_set JSON,
    rating_min INT DEFAULT 0,
    rating_max INT DEFAULT 9999,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mpre_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_mpre_ladder FOREIGN KEY (ladder_id) REFERENCES ladders(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS xp_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    multiplier DECIMAL(3,1) DEFAULT 2.0,
    starts_at TIMESTAMP NOT NULL,
    ends_at TIMESTAMP NOT NULL,
    is_site_wide BOOLEAN DEFAULT TRUE,
    ladder_id INT NULL,
    CONSTRAINT fk_xpe_ladder FOREIGN KEY (ladder_id) REFERENCES ladders(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE INDEX idx_xp_events_window ON xp_events (starts_at, ends_at)`,

  // ===========================================================================
  // Slice 5 — Disputes v2 (tickets, opponent response, community voting)
  // ===========================================================================

  `ALTER TABLE disputes
     MODIFY COLUMN status ENUM('open','voting','reviewing','escalated','resolved') DEFAULT 'open'`,
  `ALTER TABLE disputes ADD COLUMN ticket_number VARCHAR(20) UNIQUE`,
  `ALTER TABLE disputes ADD COLUMN priority ENUM('standard','premium') DEFAULT 'standard'`,
  `ALTER TABLE disputes ADD COLUMN opponent_response TEXT`,
  `ALTER TABLE disputes ADD COLUMN opponent_proof_url VARCHAR(500)`,
  `ALTER TABLE disputes ADD COLUMN opponent_responded_at TIMESTAMP NULL`,
  `ALTER TABLE disputes ADD COLUMN resolved_winner_team_id INT NULL`,
  `ALTER TABLE disputes ADD COLUMN staff_notes TEXT`,
  `ALTER TABLE disputes ADD COLUMN vote_deadline TIMESTAMP NULL`,
  `ALTER TABLE disputes
     ADD CONSTRAINT fk_d_resolved_winner FOREIGN KEY (resolved_winner_team_id) REFERENCES teams(id)`,

  `ALTER TABLE users ADD COLUMN dispute_wins INT DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN dispute_losses INT DEFAULT 0`,

  `CREATE TABLE IF NOT EXISTS dispute_votes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dispute_id INT NOT NULL,
    voter_user_id INT NOT NULL,
    voted_for_team_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_dispute_voter (dispute_id, voter_user_id),
    CONSTRAINT fk_dv_dispute FOREIGN KEY (dispute_id) REFERENCES disputes(id) ON DELETE CASCADE,
    CONSTRAINT fk_dv_voter FOREIGN KEY (voter_user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_dv_team FOREIGN KEY (voted_for_team_id) REFERENCES teams(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE INDEX idx_dispute_votes ON dispute_votes (dispute_id)`,

  // ===========================================================================
  // Slice 6 — Misc (username reservations for the rename flow)
  // ===========================================================================

  `CREATE TABLE IF NOT EXISTS username_reservations (
    username VARCHAR(50) PRIMARY KEY,
    former_user_id INT NOT NULL,
    reserved_until TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ur_user FOREIGN KEY (former_user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // ===========================================================================
  // Slice 7 — Competitive format (real CWL-style game mode per ladder, distinct
  // from the team-size bracket already carried by `mode`).
  // ===========================================================================
  `ALTER TABLE ladders ADD COLUMN format VARCHAR(50) NULL`,

  // ===========================================================================
  // Slice 8 — Profile header/banner photo (separate from the avatar).
  // ===========================================================================
  `ALTER TABLE users ADD COLUMN header_photo_url VARCHAR(255) NULL`,

  // ===========================================================================
  // Slice 9 — Poster-chosen game mode on a match-finder challenge, carried into
  // the resulting match (S&D / Hardpoint / Control / …). Falls back to the
  // ladder's default `format` when not set.
  // ===========================================================================
  `ALTER TABLE open_challenges ADD COLUMN game_mode VARCHAR(50) NULL`,
  `ALTER TABLE matches ADD COLUMN game_mode VARCHAR(50) NULL`,

  // ===========================================================================
  // Slice 10 — Create-Match wizard: poster's pre-selected lineup (user ids),
  // seeded into match_players ("who's playing") when the challenge is accepted.
  // ===========================================================================
  `ALTER TABLE open_challenges ADD COLUMN lineup JSON NULL`,

  // ===========================================================================
  // LP-29 — logout revokes refresh tokens. Each refresh token carries the
  // user's token_version; logout bumps it, so older tokens stop working.
  // ===========================================================================
  `ALTER TABLE users ADD COLUMN token_version INT NOT NULL DEFAULT 0`,
];
