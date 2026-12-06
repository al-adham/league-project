import { useState } from "react";
import { useAdminSeasons, useSeasonAdminActions } from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { errMessage } from "@/api/client";
import { ErrorNote, Field, SectionLabel, Skeleton, Th } from "@/components/primitives";

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function AdminSeasons() {
  const user = useAuth((s) => s.user);
  const { data: seasons, isLoading } = useAdminSeasons();
  const { create, activate, lock, end } = useSeasonAdminActions();

  const [name, setName] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [lockAt, setLockAt] = useState("");
  const [activateNow, setActivateNow] = useState(true);
  const [err, setErr] = useState("");

  if (!user?.is_admin) {
    return (
      <div className="font-mono text-sm text-muted">
        Admin access required.
      </div>
    );
  }

  const toIso = (local: string) => (local ? new Date(local).toISOString() : undefined);

  const submit = async () => {
    setErr("");
    if (!name.trim() || !startsAt || !endsAt) {
      setErr("Name, start and end are required");
      return;
    }
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      setErr("End must be after start");
      return;
    }
    try {
      await create.mutateAsync({
        name,
        slug: slugify(name),
        starts_at: toIso(startsAt)!,
        ends_at: toIso(endsAt)!,
        roster_lock_at: toIso(lockAt),
        activate: activateNow,
      });
      setName("");
      setStartsAt("");
      setEndsAt("");
      setLockAt("");
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  return (
    <div>
      <div className="label mb-1">// Admin</div>
      <h1 className="mb-6 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        Season Manager
      </h1>

      <SectionLabel>Create Season</SectionLabel>
      <div className="card mb-8 grid gap-3 p-5 md:grid-cols-2">
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Fall 2026" />
          {name && <div className="mt-1 font-mono text-[10px] text-muted">slug: {slugify(name)}</div>}
        </Field>
        <Field label="Roster Lock (optional)">
          <input type="datetime-local" className="input" value={lockAt} onChange={(e) => setLockAt(e.target.value)} />
        </Field>
        <Field label="Starts At">
          <input type="datetime-local" className="input" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </Field>
        <Field label="Ends At">
          <input type="datetime-local" className="input" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-muted">
          <input type="checkbox" checked={activateNow} onChange={(e) => setActivateNow(e.target.checked)} />
          Activate immediately
        </label>
        <div className="flex items-end justify-end">
          <button
            className="btn btn-accent"
            disabled={!name || !startsAt || !endsAt || create.isPending}
            onClick={submit}
          >
            {create.isPending ? "Creating…" : "Create Season"}
          </button>
        </div>
        {err && <div className="md:col-span-2"><ErrorNote message={err} /></div>}
      </div>

      <SectionLabel>All Seasons</SectionLabel>
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-surface text-left">
                <Th>Name</Th>
                <Th>Window</Th>
                <Th>Lock</Th>
                <Th className="text-center">Active</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {(seasons ?? []).map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-3 py-2 font-bold text-paper">{s.name}</td>
                  <td className="px-3 py-2 text-[11px] text-muted">
                    {s.starts_at.slice(0, 10)} → {s.ends_at.slice(0, 10)}
                  </td>
                  <td className="px-3 py-2 text-[11px] text-muted">
                    {s.roster_lock_at ? s.roster_lock_at.slice(0, 10) : "—"}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {s.is_active ? <span className="text-accent">● YES</span> : <span className="text-muted">no</span>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      {!s.is_active && (
                        <button className="btn btn-ghost btn-sm" disabled={activate.isPending} onClick={() => activate.mutate(s.id)}>
                          <span>Activate</span>
                        </button>
                      )}
                      <button className="btn btn-ghost btn-sm" disabled={lock.isPending} onClick={() => lock.mutate(s.id)}>
                        <span>Lock Now</span>
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={end.isPending}
                        onClick={() => {
                          if (confirm(`End ${s.name}? This snapshots standings and resets ratings.`)) end.mutate(s.id);
                        }}
                      >
                        <span>End</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
