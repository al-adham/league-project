// Shared domain types between client and server.

export type Role = "owner" | "captain" | "member";

export type MatchStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "in_progress"
  | "awaiting_results"
  | "disputed"
  | "completed"
  | "cancelled";

export type InviteStatus = "pending" | "accepted" | "declined";
export type DisputeStatus = "open" | "voting" | "reviewing" | "escalated" | "resolved";

export type OpenChallengeStatus = "open" | "accepted" | "expired" | "cancelled";
export type ForfeitType =
  | "no_show"
  | "result_no_submit"
  | "ineligible_player"
  | "rule_violation"
  | "admin";
export type VetoState = "none" | "in_progress" | "complete";
export type VetoAction = "ban" | "pick" | "decider";

export type NotificationType =
  | "challenge_received"
  | "challenge_accepted"
  | "challenge_declined"
  | "result_submitted"
  | "match_completed"
  | "match_disputed"
  | "match_forfeited"
  | "open_challenge_accepted"
  | "veto_your_turn"
  | "team_invite"
  | "kicked_from_team";

export interface User {
  id: number;
  username: string;
  email: string;
  gamertag: string | null;
  avatar_url: string | null;
  header_photo_url: string | null;
  xp: number;
  credits?: number;
  total_wins?: number;
  total_losses?: number;
  total_disputes?: number;
  is_admin?: boolean;
  is_premium?: boolean;
  created_at: string;
}

export interface Team {
  id: number;
  name: string;
  tag: string;
  logo_url: string | null;
  owner_id: number;
  wins: number;
  losses: number;
  rating: number;
  created_at: string;
  /** The requesting user's role on this team (only on /users/me teams). */
  my_role?: Role;
}

export interface TeamMember {
  team_id: number;
  user_id: number;
  username: string;
  gamertag: string | null;
  avatar_url: string | null;
  role: Role;
  joined_at: string;
}

export interface TeamInvite {
  id: number;
  team_id: number;
  team_name?: string;
  team_tag?: string;
  invited_user_id: number;
  invited_by: number;
  status: InviteStatus;
  created_at: string;
}

export interface Ladder {
  id: number;
  name: string;
  game: string;
  platform: string;
  mode: string;
  format: string | null;
  ruleset: string | null;
  is_active: boolean;
  max_rating_diff: number;
  map_pool: string[] | null;
  region: "EU" | "NA" | null;
  created_at: string;
  team_count?: number;
}

export interface LadderStanding {
  ladder_id: number;
  team_id: number;
  team_name: string;
  team_tag: string;
  logo_url: string | null;
  rank: number | null;
  wins: number;
  losses: number;
  rating: number;
  joined_at: string;
  trend?: number; // rating delta from last completed match
}

export interface Match {
  id: number;
  ladder_id: number;
  ladder_name?: string;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name?: string;
  challenger_tag?: string;
  challenger_rating?: number;
  challenger_wins?: number;
  challenger_losses?: number;
  challenged_name?: string;
  challenged_tag?: string;
  challenged_rating?: number;
  challenged_wins?: number;
  challenged_losses?: number;
  // Joined ladder scope (for the match header)
  game?: string;
  platform?: string;
  region?: "EU" | "NA" | null;
  format?: string | null;
  game_mode?: string | null;
  mode?: string;
  status: MatchStatus;
  scheduled_at: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  map_set: string[] | null;
  best_of: number;
  forfeit_type: ForfeitType | null;
  forfeit_team_id: number | null;
  veto_state: VetoState;
  veto_turn_team_id: number | null;
  veto_deadline: string | null;
  created_at: string;
}

export interface OpenChallenge {
  id: number;
  ladder_id: number;
  team_id: number;
  best_of: number;
  game_mode: string | null;
  lineup: number[] | null;
  map_set: string[] | null;
  expires_at: string;
  scheduled_at: string | null;
  min_opponent_rating: number;
  max_opponent_rating: number;
  status: OpenChallengeStatus;
  accepted_by_team_id: number | null;
  match_id: number | null;
  created_at: string;
  // joined for display
  team_name?: string;
  team_tag?: string;
  team_rating?: number;
  ladder_name?: string;
}

export interface MatchPlayer {
  match_id: number;
  user_id: number;
  team_id: number;
  confirmed_at: string | null;
  username?: string;
  gamertag?: string | null;
  avatar_url?: string | null;
  xp?: number;
  total_wins?: number;
  total_losses?: number;
  tier_name?: string | null;
  tier_color?: string | null;
  elite_trophies?: number;
  gold_trophies?: number;
}

export interface MapVetoLog {
  id: number;
  match_id: number;
  team_id: number;
  map_name: string;
  action: VetoAction;
  veto_order: number;
  created_at: string;
  team_tag?: string;
}

export interface MatchResult {
  id: number;
  match_id: number;
  submitting_team_id: number;
  submitting_user_id: number;
  winner_team_id: number;
  score_challenger: string | null;
  score_challenged: string | null;
  proof_url: string | null;
  notes: string | null;
  submitted_at: string;
}

export interface Dispute {
  id: number;
  match_id: number;
  filed_by_team_id: number;
  filed_by_user_id: number;
  reason: string;
  proof_url: string | null;
  status: DisputeStatus;
  resolution: string | null;
  resolved_by: number | null;
  ticket_number: string | null;
  priority: "standard" | "premium";
  opponent_response: string | null;
  opponent_proof_url: string | null;
  opponent_responded_at: string | null;
  resolved_winner_team_id: number | null;
  staff_notes: string | null;
  vote_deadline: string | null;
  created_at: string;
  // joined for display
  challenger_team_id?: number;
  challenged_team_id?: number;
  challenger_name?: string;
  challenged_name?: string;
  ladder_id?: number;
}

export interface DisputeVoteTally {
  dispute_id: number;
  challenger_votes: number;
  challenged_votes: number;
  total: number;
  my_vote: number | null;
  can_vote: boolean;
}

export interface Notification {
  id: number;
  user_id: number;
  type: NotificationType;
  payload: Record<string, unknown> | null;
  is_read: boolean;
  created_at: string;
}

export interface Season {
  id: number;
  name: string;
  slug: string;
  starts_at: string;
  ends_at: string;
  roster_lock_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SeasonRecord {
  id: number;
  season_id: number;
  ladder_id: number;
  team_id: number;
  wins: number;
  losses: number;
  rating: number;
  peak_rating: number;
  final_rank: number | null;
  // joined for display
  team_name?: string;
  team_tag?: string;
  logo_url?: string | null;
  ladder_name?: string;
}

export interface RankTier {
  id: number;
  name: string;
  min_xp: number;
  max_xp: number;
  icon_url: string | null;
  color_hex: string | null;
}

export interface Trophy {
  id: number;
  name: string;
  description: string | null;
  icon_url: string | null;
  rarity: "standard" | "gold" | "platinum";
  type: "placement" | "tournament" | "achievement" | "special";
  code: string | null;
}

export interface UserTrophy extends Trophy {
  user_trophy_id: number;
  earned_context: string | null;
  earned_at: string;
  is_pinned: boolean;
}

export interface Badge {
  id: number;
  name: string;
  image_url: string | null;
  type: "event" | "seasonal" | "achievement" | "premium";
  code: string | null;
}

export interface UserBadge extends Badge {
  equipped_slot: number | null;
  earned_at: string;
}

export interface PotwAward {
  id: number;
  user_id: number;
  week_start: string;
  stat_wins: number | null;
  stat_rating: number | null;
  stat_ladder: string | null;
  awarded_at: string;
  username?: string;
  gamertag?: string | null;
}

export interface LeaderboardRow {
  rank: number;
  user_id?: number;
  team_id?: number;
  name: string;
  tag?: string;
  value: number;
  secondary?: number | string | null;
}

/** A user's current rank tier + progress toward the next. */
export interface RankProgress {
  tier: RankTier | null;
  next: RankTier | null;
  xp: number;
  progress: number; // 0..1 within the current tier
}

export type CreditTxType =
  | "purchase"
  | "tournament_prize"
  | "tournament_entry"
  | "escalation"
  | "username_change"
  | "record_reset"
  | "double_xp"
  | "admin_grant";

export interface PremiumStatus {
  is_premium: boolean;
  plan: "monthly" | "quarterly" | null;
  expires_at: string | null;
}

export interface CreditTransaction {
  id: number;
  user_id: number;
  amount: number;
  type: CreditTxType;
  reference_id: number | null;
  note: string | null;
  created_at: string;
}

export interface MatchPreset {
  id: number;
  user_id: number;
  name: string;
  ladder_id: number | null;
  best_of: number;
  map_set: string[] | null;
  rating_min: number;
  rating_max: number;
  created_at: string;
}

export interface XpEvent {
  id: number;
  name: string;
  multiplier: number;
  starts_at: string;
  ends_at: string;
  is_site_wide: boolean;
  ladder_id: number | null;
}

export interface ActiveXpEvent {
  active: boolean;
  event: XpEvent | null;
  ends_at: string | null;
}

// ---- API request/response payloads ----

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface RegisterBody {
  username: string;
  email: string;
  password: string;
  gamertag?: string;
}

export interface LoginBody {
  email: string;
  password: string;
}

export interface CreateTeamBody {
  name: string;
  tag: string;
  logo_url?: string;
}

export interface ChallengeBody {
  ladder_id: number;
  challenger_team_id: number;
  challenged_team_id: number;
  scheduled_at?: string;
  best_of?: number;
  map_set?: string[];
}

export interface SubmitResultBody {
  winner_team_id: number;
  score_challenger?: string;
  score_challenged?: string;
  proof_url?: string;
  notes?: string;
}

export interface ScoreboardAnalysis {
  winner_team_id: number | null;
  score_challenger: string | null;
  score_challenged: string | null;
  confidence: "high" | "medium" | "low";
  reasoning: string;
  proof_url: string;
}
