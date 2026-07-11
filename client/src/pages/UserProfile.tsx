import { Link, useParams } from "react-router-dom";
import { useUserProfile } from "@/api/hooks";
import { SectionLabel, Skeleton } from "@/components/primitives";
import { BadgeChip, RankBadge, TrophyChip } from "@/components/ProgressionBits";
import type { RankProgress, Team, User, UserBadge, UserTrophy } from "@shared/types";

type ProfileData = User & {
  teams: Team[];
  rank?: RankProgress;
  trophies?: UserTrophy[];
  badges?: UserBadge[];
};

export default function UserProfile() {
  const { id } = useParams();
  const { data, isLoading } = useUserProfile(Number(id));

  if (isLoading) return <Skeleton className="h-48" />;
  if (!data) return <div className="font-mono text-muted">User not found.</div>;

  const user = data as ProfileData;
  const equipped = (user.badges ?? []).filter((b) => b.equipped_slot != null);
  const pinned = (user.trophies ?? []).filter((t) => t.is_pinned);
  const wins = user.total_wins ?? 0;
  const losses = user.total_losses ?? 0;

  return (
    <div>
      {user.header_photo_url && (
        <div
          className="mb-6 h-32 w-full border border-line bg-surfaceAlt bg-cover bg-center md:h-48"
          style={{ backgroundImage: `url(${user.header_photo_url})` }}
        />
      )}
      <div className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <div className="relative h-16 w-16 border border-line bg-surfaceAlt">
            <div className="flex h-full w-full items-center justify-center font-mono text-xl text-accent">
              {user.username[0]?.toUpperCase()}
            </div>
            {user.avatar_url && (
              <img
                src={user.avatar_url}
                alt=""
                onError={(e) => e.currentTarget.remove()}
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
          </div>
          <div>
            <h1 className="font-mono text-2xl font-bold uppercase text-paper">{user.username}</h1>
            <div className="label mt-1">{user.gamertag ?? "no gamertag"}</div>
            <div className="mt-1 font-mono text-xs text-muted">
              <span className="text-status-completed">{wins}W</span> ·{" "}
              <span className="text-status-disputed">{losses}L</span> personal record
            </div>
            {equipped.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {equipped.map((b) => (
                  <BadgeChip key={b.id} badge={b} />
                ))}
              </div>
            )}
          </div>
        </div>
        <RankBadge rank={user.rank} />
      </div>

      {pinned.length > 0 && (
        <div className="mb-6">
          <div className="mb-3 flex items-center justify-between">
            <SectionLabel>Trophy Case</SectionLabel>
            <Link
              to={`/profile/${user.id}/trophies`}
              className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted hover:text-accent"
            >
              View all →
            </Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {pinned.map((t) => (
              <TrophyChip key={t.user_trophy_id} trophy={t} context={t.earned_context} />
            ))}
          </div>
        </div>
      )}

      <SectionLabel>Teams</SectionLabel>
      <div className="grid gap-2 md:grid-cols-2">
        {user.teams?.map((t) => (
          <Link key={t.id} to={`/teams/${t.id}`} className="card flex justify-between p-4 hover:border-accent">
            <span>
              <span className="font-mono text-accent">[{t.tag}]</span>{" "}
              <span className="text-paper">{t.name}</span>
            </span>
            <span className="font-mono text-xs text-muted">{t.rating}</span>
          </Link>
        ))}
        {(!user.teams || user.teams.length === 0) && (
          <div className="md:col-span-2 border border-line bg-surface px-4 py-8 text-center font-mono text-xs text-muted">
            Not on any teams.
          </div>
        )}
      </div>

      {(user.trophies?.length ?? 0) === 0 && (
        <div className="mt-6">
          <Link
            to={`/profile/${user.id}/trophies`}
            className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted hover:text-accent"
          >
            View trophy case →
          </Link>
        </div>
      )}
    </div>
  );
}
