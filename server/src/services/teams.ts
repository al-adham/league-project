import type { RowDataPacket } from "mysql2";
import { queryOne } from "../db/pool.js";
import type { Role } from "@shared/types.js";

interface MembershipRow extends RowDataPacket {
  role: Role;
}

/** Returns the user's role on the team, or null if not a member. */
export async function getMemberRole(
  teamId: number,
  userId: number
): Promise<Role | null> {
  const row = await queryOne<MembershipRow>(
    `SELECT role FROM team_members WHERE team_id = :teamId AND user_id = :userId`,
    { teamId, userId }
  );
  return row?.role ?? null;
}

/** True if user holds one of the given roles on the team. */
export async function hasTeamRole(
  teamId: number,
  userId: number,
  roles: Role[]
): Promise<boolean> {
  const role = await getMemberRole(teamId, userId);
  return role !== null && roles.includes(role);
}
