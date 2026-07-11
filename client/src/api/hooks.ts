import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "./client";
import { useAuth } from "@/store/auth";
import type {
  AuthResponse,
  ChallengeBody,
  CreateTeamBody,
  Ladder,
  LadderStanding,
  LoginBody,
  Match,
  MatchPlayer,
  MatchResult,
  Notification,
  OpenChallenge,
  RegisterBody,
  ScoreboardAnalysis,
  Season,
  SeasonRecord,
  SubmitResultBody,
  Team,
  TeamInvite,
  TeamMember,
  User,
} from "@shared/types";

interface VetoView {
  state: "none" | "in_progress" | "complete";
  turn_team_id: number | null;
  pool: string[];
  banned: { map_name: string; team_id: number; veto_order: number }[];
  remaining: string[];
  map_set: string[] | null;
  required: number;
}

// ---------- Auth ----------

export function useRegister() {
  const setAuth = useAuth((s) => s.setAuth);
  return useMutation({
    mutationFn: async (body: RegisterBody) =>
      (await api.post<AuthResponse>("/auth/register", body)).data,
    onSuccess: (d) => setAuth(d.accessToken, d.user),
  });
}

export function useLogin() {
  const setAuth = useAuth((s) => s.setAuth);
  return useMutation({
    mutationFn: async (body: LoginBody) =>
      (await api.post<AuthResponse>("/auth/login", body)).data,
    onSuccess: (d) => setAuth(d.accessToken, d.user),
  });
}

export function useLogout() {
  const clear = useAuth((s) => s.clear);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => api.post("/auth/logout"),
    onSuccess: () => {
      clear();
      qc.clear();
    },
  });
}

// ---------- Users ----------

interface MeResponse extends User {
  teams: Team[];
}

export function useMe(enabled = true) {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => (await api.get<MeResponse>("/users/me")).data,
    enabled,
  });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  const setUser = useAuth((s) => s.setUser);
  return useMutation({
    mutationFn: async (
      body: Partial<Pick<User, "gamertag" | "avatar_url" | "header_photo_url">>
    ) => (await api.patch<User>("/users/me", body)).data,
    onSuccess: (u) => {
      setUser(u);
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

function useUploadPhoto(path: string) {
  const qc = useQueryClient();
  const setUser = useAuth((s) => s.setUser);
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return (await api.post<User>(path, form)).data;
    },
    onSuccess: (u) => {
      setUser(u);
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export const useUploadAvatar = () => useUploadPhoto("/users/me/avatar");
export const useUploadHeaderPhoto = () => useUploadPhoto("/users/me/header-photo");

export function useUserProfile(id: number) {
  return useQuery({
    queryKey: ["user", id],
    queryFn: async () => (await api.get(`/users/${id}`)).data,
    enabled: !!id,
  });
}

// ---------- Teams ----------

export function useTeam(id: number) {
  return useQuery({
    queryKey: ["team", id],
    queryFn: async () =>
      (await api.get<Team & { members: TeamMember[]; recentMatches: Match[]; ladders: unknown[] }>(
        `/teams/${id}`
      )).data,
    enabled: !!id,
  });
}

export function useCreateTeam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateTeamBody) =>
      (await api.post<Team>("/teams", body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });
}

export function useInviteToTeam(teamId: number) {
  return useMutation({
    mutationFn: async (username: string) =>
      (await api.post(`/teams/${teamId}/invite`, { username })).data,
  });
}

export function useMyInvites() {
  return useQuery({
    queryKey: ["invites"],
    queryFn: async () => (await api.get<TeamInvite[]>("/teams/invites/me")).data,
  });
}

export function useRespondInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, action }: { id: number; action: "accept" | "decline" }) =>
      (await api.post(`/teams/invites/${id}/${action}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invites"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export function useKickMember(teamId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: number) =>
      (await api.delete(`/teams/${teamId}/members/${userId}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team", teamId] }),
  });
}

// ---------- Ladders ----------

export function useLadders(
  filters: { game?: string; mode?: string; platform?: string; region?: string } = {},
  enabled = true
) {
  return useQuery({
    queryKey: ["ladders", filters],
    queryFn: async () =>
      (await api.get<Ladder[]>("/ladders", { params: filters })).data,
    enabled,
  });
}

export function useLadder(id: number) {
  return useQuery({
    queryKey: ["ladder", id],
    queryFn: async () =>
      (await api.get<Ladder & { standings: LadderStanding[] }>(`/ladders/${id}`)).data,
    enabled: !!id,
  });
}

/**
 * Standings for a ladder in a specific season. Omit seasonId (or pass the
 * active season) for live standings; a past season id reads the snapshot.
 */
export function useLadderStandings(ladderId: number, seasonId?: number | null) {
  return useQuery({
    queryKey: ["standings", ladderId, seasonId ?? "active"],
    queryFn: async () =>
      (
        await api.get<{ standings: LadderStanding[] }>(`/ladders/${ladderId}/standings`, {
          params: seasonId ? { season_id: seasonId } : {},
        })
      ).data.standings,
    enabled: !!ladderId,
  });
}

// ---------- Seasons ----------

export function useActiveSeason() {
  return useQuery({
    queryKey: ["season", "active"],
    queryFn: async () =>
      (await api.get<{ season: Season | null; roster_locked: boolean }>("/seasons/active")).data,
  });
}

export function useSeasons() {
  return useQuery({
    queryKey: ["seasons"],
    queryFn: async () => (await api.get<Season[]>("/seasons")).data,
  });
}

export function useSeasonRecords(seasonId: number, ladderId?: number) {
  return useQuery({
    queryKey: ["season-records", seasonId, ladderId ?? "all"],
    queryFn: async () =>
      (
        await api.get<SeasonRecord[]>(`/seasons/${seasonId}/records`, {
          params: ladderId ? { ladder_id: ladderId } : {},
        })
      ).data,
    enabled: !!seasonId,
  });
}

// ---------- Admin: seasons ----------

interface CreateSeasonBody {
  name: string;
  slug: string;
  starts_at: string;
  ends_at: string;
  roster_lock_at?: string;
  activate?: boolean;
}

export function useAdminSeasons() {
  return useQuery({
    queryKey: ["admin", "seasons"],
    queryFn: async () => (await api.get<Season[]>("/admin/seasons")).data,
  });
}

export function useSeasonAdminActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin", "seasons"] });
    qc.invalidateQueries({ queryKey: ["seasons"] });
    qc.invalidateQueries({ queryKey: ["season", "active"] });
  };
  return {
    create: useMutation({
      mutationFn: async (body: CreateSeasonBody) =>
        (await api.post("/admin/seasons", body)).data,
      onSuccess: invalidate,
    }),
    activate: useMutation({
      mutationFn: async (id: number) => (await api.post(`/admin/seasons/${id}/activate`)).data,
      onSuccess: invalidate,
    }),
    lock: useMutation({
      mutationFn: async (id: number) => (await api.post(`/admin/seasons/${id}/lock`)).data,
      onSuccess: invalidate,
    }),
    end: useMutation({
      mutationFn: async (id: number) => (await api.post(`/admin/seasons/${id}/end`)).data,
      onSuccess: () => {
        invalidate();
        qc.invalidateQueries({ queryKey: ["standings"] });
      },
    }),
  };
}

export function useJoinLadder(ladderId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (teamId: number) =>
      (await api.post(`/ladders/${ladderId}/join`, { team_id: teamId })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ladder", ladderId] }),
  });
}

// ---------- Open challenges (Match Finder) ----------

export function useOpenChallenges(ladderId: number) {
  return useQuery({
    queryKey: ["open-challenges", ladderId],
    queryFn: async () =>
      (await api.get<OpenChallenge[]>("/open-challenges", { params: { ladder_id: ladderId } })).data,
    enabled: !!ladderId,
    refetchInterval: 20_000,
  });
}

interface PostOpenChallengeBody {
  ladder_id: number;
  team_id: number;
  best_of?: number;
  game_mode?: string;
  lineup?: number[];
  map_set?: string[];
  scheduled_at?: string;
  min_opponent_rating?: number;
  max_opponent_rating?: number;
  ttl_minutes?: number;
}

export function useOpenChallengeActions(ladderId: number) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["open-challenges", ladderId] });
  return {
    post: useMutation({
      mutationFn: async (body: PostOpenChallengeBody) =>
        (await api.post("/open-challenges", body)).data,
      onSuccess: invalidate,
    }),
    accept: useMutation({
      mutationFn: async ({ id, teamId }: { id: number; teamId: number }) =>
        (await api.post<{ match_id: number }>(`/open-challenges/${id}/accept`, { team_id: teamId }))
          .data,
      onSuccess: () => {
        invalidate();
        qc.invalidateQueries({ queryKey: ["matches"] });
      },
    }),
    cancel: useMutation({
      mutationFn: async (id: number) => (await api.delete(`/open-challenges/${id}`)).data,
      onSuccess: invalidate,
    }),
  };
}

// ---------- Map veto ----------

export function useVeto(matchId: number, poll = true) {
  return useQuery({
    queryKey: ["veto", matchId],
    queryFn: async () => (await api.get<VetoView>(`/matches/${matchId}/veto`)).data,
    enabled: !!matchId,
    refetchInterval: poll ? 2_000 : false,
  });
}

export function useBanMap(matchId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ teamId, mapName }: { teamId: number; mapName: string }) =>
      (await api.post<VetoView>(`/matches/${matchId}/veto/ban`, {
        team_id: teamId,
        map_name: mapName,
      })).data,
    onSuccess: (data) => qc.setQueryData(["veto", matchId], data),
  });
}

export function useSetLineup(matchId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ teamId, lineup }: { teamId: number; lineup: number[] }) =>
      (await api.post(`/matches/${matchId}/lineup`, { team_id: teamId, lineup })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["match", matchId] }),
  });
}

// ---------- Matches ----------

export function useMatches(filters: { team_id?: number; ladder_id?: number; status?: string } = {}) {
  return useQuery({
    queryKey: ["matches", filters],
    queryFn: async () =>
      (await api.get<Match[]>("/matches", { params: filters })).data,
  });
}

/** Matches involving any team the current user is on (server-side filtered). */
export function useMyMatches(enabled = true) {
  return useQuery({
    queryKey: ["matches", "mine"],
    queryFn: async () => (await api.get<Match[]>("/matches/mine")).data,
    enabled,
  });
}

export function useMatch(id: number) {
  return useQuery({
    queryKey: ["match", id],
    queryFn: async () =>
      (
        await api.get<
          Match & { results: MatchResult[]; disputes: unknown[]; players: MatchPlayer[] }
        >(`/matches/${id}`)
      ).data,
    enabled: !!id,
  });
}

export function useChallenge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: ChallengeBody) =>
      (await api.post<Match>("/matches/challenge", body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["matches"] }),
  });
}

export function useMatchAction(matchId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (action: "accept" | "decline" | "cancel") =>
      (await api.post(`/matches/${matchId}/${action}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["match", matchId] });
      qc.invalidateQueries({ queryKey: ["matches"] });
    },
  });
}

export function useAnalyzeScoreboard(matchId: number) {
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return (await api.post<ScoreboardAnalysis>(`/matches/${matchId}/analyze-result`, form))
        .data;
    },
  });
}

export function useSubmitResult(matchId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: SubmitResultBody) =>
      (await api.post(`/matches/${matchId}/submit-result`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["match", matchId] });
      qc.invalidateQueries({ queryKey: ["matches"] });
    },
  });
}

export function useDispute(matchId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { reason: string; proof_url?: string }) =>
      (await api.post(`/matches/${matchId}/dispute`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["match", matchId] }),
  });
}

// ---------- Disputes v2 ----------

import type { Dispute, DisputeVoteTally } from "@shared/types";

export function useDisputeTicket(id: number) {
  return useQuery({
    queryKey: ["dispute", id],
    queryFn: async () =>
      (await api.get<Dispute & { tally: DisputeVoteTally }>(`/disputes/${id}`)).data,
    enabled: !!id,
    refetchInterval: 15_000,
  });
}

export function useDisputeActions(disputeId: number) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["dispute", disputeId] });
  return {
    vote: useMutation({
      mutationFn: async (teamId: number) =>
        (await api.post(`/disputes/${disputeId}/vote`, { team_id: teamId })).data,
      onSuccess: invalidate,
    }),
    respond: useMutation({
      mutationFn: async (body: { response: string; proof_url?: string }) =>
        (await api.post(`/disputes/${disputeId}/respond`, body)).data,
      onSuccess: invalidate,
    }),
  };
}

export function useAdminDisputes() {
  return useQuery({
    queryKey: ["admin", "disputes"],
    queryFn: async () => (await api.get<Dispute[]>("/admin/disputes")).data,
  });
}

export function useResolveDispute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      winnerTeamId,
      resolution,
      staffNotes,
    }: {
      id: number;
      winnerTeamId: number;
      resolution: string;
      staffNotes?: string;
    }) =>
      (
        await api.post(`/admin/disputes/${id}/resolve`, {
          winner_team_id: winnerTeamId,
          resolution,
          staff_notes: staffNotes,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "disputes"] });
      qc.invalidateQueries({ queryKey: ["matches"] });
    },
  });
}

// ---------- Team history (charts) ----------

import type { TeamHistoryPoint } from "@/components/charts";

export function useTeamHistory(teamId: number) {
  return useQuery({
    queryKey: ["team-history", teamId],
    queryFn: async () => (await api.get<TeamHistoryPoint[]>(`/teams/${teamId}/history`)).data,
    enabled: !!teamId,
  });
}

// ---------- Search & account actions ----------

interface SearchResults {
  teams: { id: number; name: string; tag: string; rating: number; wins: number; losses: number }[];
  users: { id: number; username: string; gamertag: string | null; xp: number }[];
}

export function useSearch(q: string) {
  return useQuery({
    queryKey: ["search", q],
    queryFn: async () => (await api.get<SearchResults>("/search", { params: { q } })).data,
    enabled: q.trim().length >= 2,
  });
}

export function useChangeUsername() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (username: string) =>
      (await api.post<{ username: string; cost: number }>("/users/me/username", { username })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["billing"] });
    },
  });
}

export function useResetRecord() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (teamId: number) =>
      (await api.post(`/teams/${teamId}/record-reset`)).data,
    onSuccess: (_d, teamId) => {
      qc.invalidateQueries({ queryKey: ["team", teamId] });
      qc.invalidateQueries({ queryKey: ["billing"] });
    },
  });
}

// ---------- Notifications ----------

export function useNotifications() {
  return useQuery({
    queryKey: ["notifications"],
    queryFn: async () =>
      (await api.get<{ unread: number; notifications: Notification[] }>("/notifications")).data,
    refetchInterval: 30_000,
  });
}

export function useReadNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id?: number) =>
      id
        ? api.post(`/notifications/read/${id}`)
        : api.post("/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}

// ---------- Leaderboards & progression ----------

import type { LeaderboardRow, PotwAward } from "@shared/types";

export function useLeaderboard(tab: string, seasonId?: number | null, page = 1) {
  return useQuery({
    queryKey: ["leaderboard", tab, seasonId ?? "active", page],
    queryFn: async () =>
      (
        await api.get<{ tab: string; page: number; rows: LeaderboardRow[] }>("/leaderboards", {
          params: { tab, page, ...(seasonId ? { season_id: seasonId } : {}) },
        })
      ).data,
  });
}

export function usePotw() {
  return useQuery({
    queryKey: ["potw"],
    queryFn: async () =>
      (await api.get<PotwAward[]>("/leaderboards/player-of-the-week")).data,
  });
}

export interface PotwStanding {
  user_id: number;
  username: string;
  gamertag: string | null;
  avatar_url: string | null;
  wins: number;
}

/** Live top-3 win standings for the week in progress. */
export function usePotwCurrent() {
  return useQuery({
    queryKey: ["potw", "current"],
    queryFn: async () =>
      (await api.get<PotwStanding[]>("/leaderboards/player-of-the-week/current")).data,
  });
}

export function usePinTrophy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userTrophyId: number) =>
      (await api.post(`/users/me/trophies/${userTrophyId}/pin`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["user"] });
    },
  });
}

export function useEquipBadge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ badgeId, slot }: { badgeId: number; slot: number | null }) =>
      (await api.post(`/users/me/badges/${badgeId}/equip`, { slot })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["user"] });
    },
  });
}

// ---------- Economy: billing, credits, presets, xp events ----------

import type {
  ActiveXpEvent,
  CreditTransaction,
  MatchPreset,
  PremiumStatus,
  XpEvent,
} from "@shared/types";

interface BillingStatus {
  premium: PremiumStatus;
  credits: number;
  transactions: CreditTransaction[];
  liveBilling: boolean;
}

export function useBilling() {
  return useQuery({
    queryKey: ["billing"],
    queryFn: async () => (await api.get<BillingStatus>("/billing/status")).data,
  });
}

export function useBillingActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["billing"] });
    qc.invalidateQueries({ queryKey: ["me"] });
  };
  return {
    checkout: useMutation({
      mutationFn: async (credits: number) => (await api.post("/billing/checkout", { credits })).data,
      onSuccess: invalidate,
    }),
    subscribe: useMutation({
      mutationFn: async (plan: "monthly" | "quarterly") =>
        (await api.post("/billing/subscribe", { plan })).data,
      onSuccess: invalidate,
    }),
    cancel: useMutation({
      mutationFn: async () => (await api.post("/billing/cancel")).data,
      onSuccess: invalidate,
    }),
    activateDoubleXp: useMutation({
      mutationFn: async () => (await api.post("/xp-events/double-xp")).data,
      onSuccess: invalidate,
    }),
  };
}

export function useActiveXpEvent() {
  return useQuery({
    queryKey: ["xp-event", "active"],
    queryFn: async () => (await api.get<ActiveXpEvent>("/xp-events/active")).data,
    refetchInterval: 60_000,
  });
}

export function usePresets() {
  return useQuery({
    queryKey: ["presets"],
    queryFn: async () => (await api.get<MatchPreset[]>("/presets")).data,
  });
}

export function usePresetActions() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["presets"] });
  return {
    create: useMutation({
      mutationFn: async (body: Partial<MatchPreset> & { name: string }) =>
        (await api.post("/presets", body)).data,
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: async (id: number) => (await api.delete(`/presets/${id}`)).data,
      onSuccess: invalidate,
    }),
  };
}

export function useAdminEvents() {
  return useQuery({
    queryKey: ["admin", "events"],
    queryFn: async () => (await api.get<XpEvent[]>("/admin/events")).data,
  });
}

export function useAdminEventActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin", "events"] });
    qc.invalidateQueries({ queryKey: ["xp-event", "active"] });
  };
  return {
    create: useMutation({
      mutationFn: async (body: {
        name: string;
        multiplier: number;
        starts_at: string;
        ends_at: string;
        is_site_wide?: boolean;
        ladder_id?: number | null;
      }) => (await api.post("/admin/events", body)).data,
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: async (id: number) => (await api.delete(`/admin/events/${id}`)).data,
      onSuccess: invalidate,
    }),
  };
}

// ---------- Stats ----------

export function useStats() {
  return useQuery({
    queryKey: ["stats"],
    queryFn: async () =>
      (await api.get<{ matches_played: number; teams_registered: number; active_ladders: number }>(
        "/stats"
      )).data,
  });
}
