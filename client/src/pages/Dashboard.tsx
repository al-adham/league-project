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
import { SectionLabel, Skeleton } from "@/components/primitives";

export default function Dashboard() {
  const user = useAuth((s) => s.user);
  const { data: me, isLoading } = useMe();
  const { data: invites } = useMyInvites();
  const { data: notifs } = useNotifications();
  const { data: matches } = useMyMatches();
  const respond = useRespondInvite();

  const upcoming = (matches ?? [])
    .filter((m) =>
      ["pending", "accepted", "in_progress", "awaiting_results"].includes(m.status)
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
            <Empty text="You're not on any team yet." />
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
          {(invites ?? []).length === 0 ? (
            <Empty text="No pending invites." />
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
                      onClick={() => respond.mutate({ id: inv.id, action: "accept" })}
                    >
                      Accept
                    </button>
                    <button
                      className="btn btn-ghost"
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
            <Empty text="No active matches." />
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
            <Empty text="No recent activity." />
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

function Empty({ text }: { text: string }) {
  return (
    <div className="border border-line bg-surface px-4 py-8 text-center font-mono text-xs text-muted">
      {text}
    </div>
  );
}
