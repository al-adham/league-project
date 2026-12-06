import type { Team } from "@shared/types";

/**
 * Whether the current user can act for a team (challenge, accept, veto, post
 * availability). Mirrors the server's owner/captain check so the UI doesn't
 * offer actions that will only be rejected.
 */
export function canManageTeam(team: Pick<Team, "my_role">): boolean {
  return team.my_role === "owner" || team.my_role === "captain";
}
