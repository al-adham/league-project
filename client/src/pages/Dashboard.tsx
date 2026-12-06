import { Link } from "react-router-dom";
import {
  useMe,
  useMyInvites,
  useMyMatches,
  useNotifications,
  useRespondInvite,
} from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { MatchCard } from "@/components/MatchCard";
import { errMessage } from "@/api/client";
import { EmptyState, SectionLabel, Skeleton } from "@/components/primitives";

export default function Dashboard() {
  const user = useAuth((s) => s.user);
  const { data: me, isLoading } = useMe();
  const { data: invites } = useMyInvites();
  const { data: notifs } = useNotifications();
  const { data: matches } = useMyMatches();
  const respond = useRespondInvite();

  const upcoming = (matches ?? [])
    .filter((m) =>
      ["pending", "accepted", "in_progress", "awaiting_results", "disputed"].includes(m.status)
    )
    .slice(0, 5);

  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <SectionLabel>Dashboard</SectionLabel>
          <h1 className="font-mono text-2xl font-bold uppercase text-paper">
            {user?.username}
          </h1>
        </div>
        <Link to="/teams/create" className="btn btn-accent">
          + Create Team
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* My teams */}
        <section>
          <SectionLabel>My Teams</SectionLabel>
          {isLoading ? (
            <Skeleton className="h-24" />
          ) : (me?.teams ?? []).length === 0 ? (
            <EmptyState className="py-8">You're not on any team yet.</EmptyState>
          ) : (
            <div className="space-y-2">
              {me!.teams.map((t) => (
                <Link key={t.id} to={`/teams/${t.id}`} className="card flex items-center justify-between p-4 hover:border-accent">
                  <div>
                    <span className="font-mono text-accent">[{t.tag}]</span>{" "}
                    <span className="font-bold text-paper">{t.name}</span>
                  </div>
                  <div className="font-mono text-xs text-muted">
                    {t.wins}W-{t.losses}L · {t.rating}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Invites */}
        <section>
          <SectionLabel>Pending Invites</SectionLabel>
          {respond.isError && (
            <div className="mb-2 font-mono text-xs text-status-disputed">
              {errMessage(respond.error)}
            </div>
          )}
          {(invites ?? []).length === 0 ? (
            <EmptyState className="py-8">No pending invites.</EmptyState>
          ) : (
            <div className="space-y-2">
              {invites!.map((inv) => (
                <div key={inv.id} className="card flex items-center justify-between p-4">
                  <div>
                    <span className="font-mono text-accent">[{inv.team_tag}]</span>{" "}
                    <span className="text-paper">{inv.team_name}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="btn btn-accent"
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: inv.id, action: "accept" })}
                    >
                      Accept
                    </button>
                    <button
                      className="btn btn-ghost"
                      disabled={respond.isPending}
                      onClick={() => respond.mutate({ id: inv.id, action: "decline" })}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Active & upcoming matches */}
        <section>
          <SectionLabel>Active Matches</SectionLabel>
          {upcoming.length === 0 ? (
            <EmptyState className="py-8">No active matches.</EmptyState>
          ) : (
            <div className="space-y-2">
              {upcoming.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </div>
          )}
        </section>

        {/* Recent activity */}
        <section>
          <SectionLabel>Recent Activity</SectionLabel>
          {(notifs?.notifications ?? []).length === 0 ? (
            <EmptyState className="py-8">No recent activity.</EmptyState>
          ) : (
            <div className="card divide-y divide-line">
              {notifs!.notifications.slice(0, 6).map((n) => (
                <div key={n.id} className="px-4 py-3 text-sm">
                  <span className={n.is_read ? "text-muted" : "text-paper"}>{n.type.replace(/_/g, " ")}</span>
                  <div className="font-mono text-[10px] text-muted">
                    {new Date(n.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
