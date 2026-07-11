import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useSearch } from "@/api/hooks";

/** Global search: teams by name/tag, users by username. */
export function SearchBox() {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const { data } = useSearch(q);
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = (path: string) => {
    setOpen(false);
    setQ("");
    navigate(path);
  };

  const hasResults = (data?.teams.length ?? 0) + (data?.users.length ?? 0) > 0;

  return (
    <div ref={ref} className="relative hidden md:block">
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="SEARCH"
        className="w-40 border-2 border-line bg-ink px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-paper placeholder:text-muted focus:border-accent focus:outline-none"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute right-0 z-50 mt-1 max-h-96 w-72 overflow-auto border-2 border-line bg-ink">
          {!hasResults ? (
            <div className="px-3 py-3 font-mono text-[10px] uppercase tracking-wider text-muted">
              No matches.
            </div>
          ) : (
            <>
              {(data?.teams.length ?? 0) > 0 && (
                <div>
                  <div className="border-b border-line bg-surface px-3 py-1 font-mono text-[9px] uppercase tracking-[0.3em] text-muted">
                    Teams
                  </div>
                  {data!.teams.map((t) => (
                    <button
                      key={`t${t.id}`}
                      onClick={() => go(`/teams/${t.id}`)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-accent/10"
                    >
                      <span className="font-mono text-xs">
                        <span className="text-accent">[{t.tag}]</span>{" "}
                        <span className="text-paper">{t.name}</span>
                      </span>
                      <span className="font-mono text-[10px] text-muted">
                        {t.rating} · {t.wins}-{t.losses}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {(data?.users.length ?? 0) > 0 && (
                <div>
                  <div className="border-b border-t border-line bg-surface px-3 py-1 font-mono text-[9px] uppercase tracking-[0.3em] text-muted">
                    Players
                  </div>
                  {data!.users.map((u) => (
                    <button
                      key={`u${u.id}`}
                      onClick={() => go(`/profile/${u.id}`)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-accent/10"
                    >
                      <span className="font-mono text-xs text-paper">{u.username}</span>
                      <span className="font-mono text-[10px] text-muted">{u.xp} XP</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
