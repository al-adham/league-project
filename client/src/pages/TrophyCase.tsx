import { Link, useParams } from "react-router-dom";
import { useEquipBadge, usePinTrophy, useUserProfile } from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { SectionLabel, Skeleton } from "@/components/primitives";
import { TrophyChip } from "@/components/ProgressionBits";
import type { User, UserBadge, UserTrophy } from "@shared/types";

export default function TrophyCase() {
  const { id } = useParams();
  const userId = Number(id);
  const me = useAuth((s) => s.user);
  const isMe = me?.id === userId;
  const { data, isLoading } = useUserProfile(userId);
  const pin = usePinTrophy();
  const equip = useEquipBadge();

  if (isLoading) return <Skeleton className="h-64" />;
  if (!data) return <div className="font-mono text-muted">User not found.</div>;

  const user = data as User & { trophies?: UserTrophy[]; badges?: UserBadge[] };
  const trophies = user.trophies ?? [];
  const badges = user.badges ?? [];
  const pinnedCount = trophies.filter((t) => t.is_pinned).length;

  return (
    <div>
      <Link
        to={`/profile/${userId}`}
        className="font-mono text-xs uppercase tracking-wider text-muted hover:text-accent"
      >
        ← {user.username}'s profile
      </Link>
      <h1 className="mb-6 mt-2 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        Trophy Case
      </h1>

      <SectionLabel>Trophies ({trophies.length})</SectionLabel>
      {trophies.length === 0 ? (
        <div className="border border-line bg-surface px-4 py-10 text-center font-mono text-xs text-muted">
          No trophies earned yet.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {trophies.map((t) => (
            <div key={t.user_trophy_id} className="relative">
              <TrophyChip trophy={t} context={t.earned_context} />
              {isMe && (
                <button
                  onClick={() => pin.mutate(t.user_trophy_id)}
                  disabled={pin.isPending || (!t.is_pinned && pinnedCount >= 3)}
                  className={`mt-1 w-full border px-2 py-1 font-mono text-[10px] uppercase tracking-wider ${
                    t.is_pinned
                      ? "border-accent text-accent"
                      : "border-line text-muted hover:border-accent disabled:opacity-40"
                  }`}
                >
                  {t.is_pinned ? "★ Pinned" : "Pin"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-8">
        <SectionLabel>Badges ({badges.length})</SectionLabel>
        {badges.length === 0 ? (
          <div className="border border-line bg-surface px-4 py-10 text-center font-mono text-xs text-muted">
            No badges earned yet.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {badges.map((b) => (
              <div key={b.id} className="card p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm text-paper">◆ {b.name}</span>
                  {b.equipped_slot != null && (
                    <span className="font-mono text-[10px] text-accent">SLOT {b.equipped_slot}</span>
                  )}
                </div>
                {isMe && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        onClick={() => equip.mutate({ badgeId: b.id, slot: s })}
                        className={`h-6 w-6 border font-mono text-[10px] ${
                          b.equipped_slot === s
                            ? "border-accent bg-accent/20 text-accent"
                            : "border-line text-muted hover:border-accent"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                    <button
                      onClick={() => equip.mutate({ badgeId: b.id, slot: null })}
                      className="border border-line px-2 font-mono text-[10px] text-muted hover:border-orange hover:text-orange"
                    >
                      clear
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
