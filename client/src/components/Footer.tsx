import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/ladders", label: "Ladders" },
  { to: "/matches", label: "Matches" },
  { to: "/dashboard", label: "Dashboard" },
];

const SOCIALS = [
  { label: "Discord", glyph: "◇", href: "#" },
  { label: "X / Twitter", glyph: "✕", href: "#" },
  { label: "GitHub", glyph: "⌗", href: "#" },
  { label: "Twitch", glyph: "▷", href: "#" },
];

const LEGAL = [
  { to: "/terms", label: "Terms of Service" },
  { to: "/privacy", label: "Privacy Policy" },
  { to: "/refund-policy", label: "Refund Policy" },
];

/** Live HH:MM:SS uptime since first mount this session. */
function useUptime() {
  const [start] = useState(() => {
    const saved = Number(sessionStorage.getItem("lp_uptime_start"));
    if (saved) return saved;
    const now = Date.now();
    sessionStorage.setItem("lp_uptime_start", String(now));
    return now;
  });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const s = Math.floor((now - start) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function Footer() {
  const uptime = useUptime();
  const year = new Date().getFullYear();

  return (
    <footer className="relative z-10 mt-24 border-t-2 border-line bg-surfaceAlt" role="contentinfo">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 md:grid-cols-4 md:px-8">
        {/* Col 1 — Brand */}
        <div>
          <Link to="/" className="glitch-hover inline-flex items-center font-display text-lg font-bold uppercase tracking-[0.24em] text-paper">
            LEAGUEPLAY
          </Link>
          <p className="mt-3 max-w-[22ch] font-mono text-xs leading-relaxed text-muted">
            Competitive CoD ladders for the custom-client underground.
          </p>
          <div className="mt-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em] text-acid">
            <span className="status-dot" /> System Online
          </div>
        </div>

        {/* Col 2 — Navigation */}
        <nav aria-label="Footer">
          <div className="label mb-4 text-accent">// Navigation</div>
          <ul className="space-y-2">
            {NAV.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  className="nav-underline inline-block font-mono text-xs uppercase tracking-[0.15em] text-paper hover:text-accent"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {/* Col 3 — Connect */}
        <div>
          <div className="label mb-4 text-accent">// Connect</div>
          <ul className="space-y-2">
            {SOCIALS.map((s) => (
              <li key={s.label}>
                <a
                  href={s.href}
                  className="nav-underline inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.15em] text-paper hover:text-accent"
                >
                  <span className="grid h-5 w-5 place-items-center border border-line text-accent">
                    {s.glyph}
                  </span>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Col 4 — System */}
        <div>
          <div className="label mb-4 text-accent">// System</div>
          <dl className="space-y-2 font-mono text-xs uppercase tracking-[0.15em] text-muted">
            <div className="flex justify-between gap-3">
              <dt>Version</dt>
              <dd className="text-paper">v0.1.0</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Build</dt>
              <dd className="text-paper">MINIMAL</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Uptime</dt>
              <dd className="text-paper tabular-nums">{uptime}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Year</dt>
              <dd className="text-paper">{year}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 font-mono text-[10px] uppercase tracking-[0.18em] text-muted md:px-8">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {LEGAL.map((l) => (
              <Link key={l.to} to={l.to} className="hover:text-paper">
                {l.label}
              </Link>
            ))}
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <span>© {year} LEAGUEPLAY // All Rights Reserved</span>
            <span>Built on React · Vite · Express · MySQL</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
