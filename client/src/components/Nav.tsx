import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/store/auth";
import { useLogout, useMe } from "@/api/hooks";
import { NotificationBell } from "./NotificationBell";
import { SearchBox } from "./SearchBox";

const links = [
  { to: "/ladders", label: "Ladders" },
  { to: "/matches", label: "Matches" },
  { to: "/dashboard", label: "Dashboard" },
];

const standingsLinks = [
  { to: "/leaderboards", label: "Ranks" },
  { to: "/seasons", label: "Seasons" },
];

const adminLinks = [
  { to: "/admin/disputes", label: "Disputes" },
  { to: "/admin/seasons", label: "Seasons" },
  { to: "/admin/events", label: "Events" },
];

function Wordmark() {
  return (
    <Link
      to="/"
      className="glitch-hover font-display text-sm font-bold uppercase tracking-[0.24em] text-paper"
    >
      LEAGUEPLAY
    </Link>
  );
}

/** Reusable "label + dropdown of links" nav item — closes on route change or outside click. */
function NavDropdown({
  label,
  items,
  align = "left",
}: {
  label: string;
  items: { to: string; label: string }[];
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="px-3 py-2 font-mono text-xs uppercase tracking-[0.12em] text-muted transition-colors hover:text-paper"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {label} {open ? "–" : "+"}
      </button>
      {open && (
        <div
          className={`absolute z-50 mt-1 w-40 border border-line bg-ink ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {items.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `block px-3 py-2 font-mono text-xs uppercase tracking-[0.12em] hover:bg-surfaceAlt ${
                  isActive ? "text-paper" : "text-muted"
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileMenu({
  userId,
  username,
  isPremium,
}: {
  userId: number;
  username: string;
  isPremium?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const items = [
    { label: "View Profile", to: `/profile/${userId}` },
    { label: "Store", to: "/premium" },
    { label: "Account Settings", to: "/settings" },
  ];

  return (
    <div ref={ref} className="relative hidden sm:block">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 border border-line px-3 py-2 font-mono text-xs uppercase tracking-[0.12em] text-paper hover:border-paper"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {isPremium ? (
          <span title="Premium">♛</span>
        ) : (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" strokeLinecap="round" />
          </svg>
        )}
        {username}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1 w-44 border border-line bg-ink">
          {items.map((it) => (
            <Link
              key={it.to}
              to={it.to}
              className="block px-3 py-2 font-mono text-xs uppercase tracking-[0.12em] text-muted hover:bg-surfaceAlt hover:text-paper"
            >
              {it.label}
            </Link>
          ))}
          <button
            onClick={() => {
              logout.mutate();
              navigate("/");
            }}
            className="block w-full border-t border-line px-3 py-2 text-left font-mono text-xs uppercase tracking-[0.12em] text-muted hover:bg-surfaceAlt hover:text-orange"
          >
            Logout
          </button>
        </div>
      )}
    </div>
  );
}

export function Nav() {
  const user = useAuth((s) => s.user);
  const { data: me } = useMe(!!user);
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // "Teams" goes straight to your own team once you have one, otherwise to create-team.
  const teamsHref = me?.teams?.[0] ? `/teams/${me.teams[0].id}` : "/teams/create";
  const teamsActive = location.pathname.startsWith("/teams");

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-8">
        <Wordmark />

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `nav-underline px-3 py-2 font-mono text-xs uppercase tracking-[0.12em] transition-colors hover:text-paper ${
                  isActive ? "active text-paper" : "text-muted"
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
          <Link
            to={teamsHref}
            className={`nav-underline px-3 py-2 font-mono text-xs uppercase tracking-[0.12em] transition-colors hover:text-paper ${
              teamsActive ? "active text-paper" : "text-muted"
            }`}
          >
            Teams
          </Link>
          <NavDropdown label="Leaderboard" items={standingsLinks} />
          {me?.is_admin && <NavDropdown label="Admin" items={adminLinks} align="right" />}
        </nav>

        <div className="flex items-center gap-3">
          <SearchBox />
          {user ? (
            <>
              <NotificationBell />
              <ProfileMenu userId={user.id} username={user.username} isPremium={me?.is_premium} />
            </>
          ) : (
            <>
              <Link to="/login" className="hidden font-mono text-xs uppercase tracking-[0.12em] text-muted hover:text-paper md:inline-flex">
                Login
              </Link>
              <Link to="/register" className="btn btn-accent hidden md:inline-flex">
                <span>Sign Up</span>
              </Link>
            </>
          )}

          {/* hamburger */}
          <button
            onClick={() => setOpen(true)}
            className="grid h-9 w-9 place-items-center border border-line text-paper md:hidden"
            aria-label="Open menu"
            aria-expanded={open}
          >
            <span className="flex flex-col gap-1">
              <span className="block h-px w-4 bg-paper" />
              <span className="block h-px w-4 bg-paper" />
              <span className="block h-px w-4 bg-paper" />
            </span>
          </button>
        </div>
      </div>

      {/* Mobile full-screen takeover */}
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-ink md:hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-4">
            <Wordmark />
            <button
              onClick={() => setOpen(false)}
              className="grid h-9 w-9 place-items-center border border-line text-paper"
              aria-label="Close menu"
            >
              ✕
            </button>
          </div>
          <nav className="flex flex-1 flex-col justify-center gap-0 px-6">
            {[
              { to: "/", label: "Home" },
              ...links,
              { to: teamsHref, label: "Teams" },
              ...standingsLinks,
              ...(me?.is_admin ? adminLinks.map((a) => ({ to: a.to, label: `Admin · ${a.label}` })) : []),
            ].map((l) => (
              <NavLink
                key={l.to + l.label}
                to={l.to}
                className={({ isActive }) =>
                  `border-b border-line py-4 font-display text-2xl uppercase tracking-[0.05em] ${
                    isActive ? "text-paper" : "text-muted"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="grid grid-cols-2 gap-2 border-t border-line p-4">
            {user ? (
              <button
                onClick={() => {
                  logout.mutate();
                  setOpen(false);
                  navigate("/");
                }}
                className="btn btn-ghost col-span-2"
              >
                <span>Logout</span>
              </button>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost">
                  <span>Login</span>
                </Link>
                <Link to="/register" className="btn btn-accent">
                  <span>Sign Up</span>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
