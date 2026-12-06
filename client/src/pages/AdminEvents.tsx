import { useState } from "react";
import { useAdminEvents, useAdminEventActions } from "@/api/hooks";
import { useAuth } from "@/store/auth";
import { errMessage } from "@/api/client";
import { ErrorNote, Field, SectionLabel, Skeleton, Th } from "@/components/primitives";

export default function AdminEvents() {
  const user = useAuth((s) => s.user);
  const { data: events, isLoading } = useAdminEvents();
  const { create, remove } = useAdminEventActions();

  const [name, setName] = useState("");
  const [mult, setMult] = useState(2);
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [err, setErr] = useState("");

  if (!user?.is_admin)
    return <div className="font-mono text-sm text-muted">Admin access required.</div>;

  const submit = async () => {
    setErr("");
    // new Date("").toISOString() throws "Invalid time value" — validate first.
    if (!name.trim() || !starts || !ends) {
      setErr("Name, start and end are required");
      return;
    }
    if (new Date(ends).getTime() <= new Date(starts).getTime()) {
      setErr("End must be after start");
      return;
    }
    try {
      await create.mutateAsync({
        name,
        multiplier: mult,
        starts_at: new Date(starts).toISOString(),
        ends_at: new Date(ends).toISOString(),
        is_site_wide: true,
      });
      setName("");
      setStarts("");
      setEnds("");
    } catch (e) {
      setErr(errMessage(e));
    }
  };

  const now = Date.now();

  return (
    <div>
      <div className="label mb-1">// Admin</div>
      <h1 className="mb-6 font-mono text-3xl font-bold uppercase tracking-tight text-paper">
        XP Event Manager
      </h1>

      <SectionLabel>Schedule Double-XP Event</SectionLabel>
      <div className="card mb-8 grid gap-3 p-5 md:grid-cols-2">
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Double XP Weekend" />
        </Field>
        <Field label="Multiplier">
          <input type="number" step="0.5" min={1} max={10} className="input" value={mult} onChange={(e) => setMult(Number(e.target.value))} />
        </Field>
        <Field label="Starts At">
          <input type="datetime-local" className="input" value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
        <Field label="Ends At">
          <input type="datetime-local" className="input" value={ends} onChange={(e) => setEnds(e.target.value)} />
        </Field>
        {err && <div className="md:col-span-2"><ErrorNote message={err} /></div>}
        <div className="flex items-end justify-end md:col-span-2">
          <button className="btn btn-accent" disabled={!name || !starts || !ends || create.isPending} onClick={submit}>
            {create.isPending ? "Scheduling…" : "Schedule Event"}
          </button>
        </div>
      </div>

      <SectionLabel>Scheduled Events</SectionLabel>
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-surface text-left">
                <Th>Name</Th>
                <Th className="text-center">Mult</Th>
                <Th>Window</Th>
                <Th className="text-center">Status</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {(events ?? []).map((e) => {
                const live = new Date(e.starts_at).getTime() <= now && new Date(e.ends_at).getTime() >= now;
                return (
                  <tr key={e.id} className="border-t border-line">
                    <td className="px-3 py-2 font-bold text-paper">{e.name}</td>
                    <td className="px-3 py-2 text-center text-accent">{e.multiplier}×</td>
                    <td className="px-3 py-2 text-[11px] text-muted">
                      {new Date(e.starts_at).toLocaleString()} → {new Date(e.ends_at).toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {live ? <span className="text-accent">● LIVE</span> : <span className="text-muted">scheduled</span>}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button className="btn btn-danger btn-sm" onClick={() => remove.mutate(e.id)}>
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {(events ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-muted">No events scheduled.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
