import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import axios from "axios";
import { useAuth } from "@/store/auth";
import { useRealtime } from "@/api/realtime";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";
import { LoadingScreen } from "@/components/hud/LoadingScreen";
import { ScrollProgress } from "@/components/hud/ScrollProgress";

import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Dashboard from "@/pages/Dashboard";
import Ladders from "@/pages/Ladders";
import LadderDetail from "@/pages/LadderDetail";
import Matches from "@/pages/Matches";
import MatchDetail from "@/pages/MatchDetail";
import TeamProfile from "@/pages/TeamProfile";
import CreateTeam from "@/pages/CreateTeam";
import UserProfile from "@/pages/UserProfile";
import Seasons from "@/pages/Seasons";
import AdminSeasons from "@/pages/AdminSeasons";
import MatchFinder from "@/pages/MatchFinder";
import VetoRoom from "@/pages/VetoRoom";
import Leaderboards from "@/pages/Leaderboards";
import TrophyCase from "@/pages/TrophyCase";
import Premium from "@/pages/Premium";
import Settings from "@/pages/Settings";
import AdminEvents from "@/pages/AdminEvents";
import AdminDisputes from "@/pages/AdminDisputes";
import DisputeDetail from "@/pages/DisputeDetail";
import NotFound from "@/pages/NotFound";
import Terms from "@/pages/legal/Terms";
import Privacy from "@/pages/legal/Privacy";
import RefundPolicy from "@/pages/legal/RefundPolicy";
import { StatusLine } from "@/components/StatusLine";
import { GameSwitcher } from "@/components/GameSwitcher";
import { ErrorBoundary } from "@/components/ErrorBoundary";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const user = useAuth((s) => s.user);
  const token = useAuth((s) => s.accessToken);
  const location = useLocation();
  if (!user && !token) return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
}

export default function App() {
  const { setAuth, clear, user } = useAuth();
  const [booting, setBooting] = useState(true);
  const { pathname } = useLocation();

  // Real-time push channel (no-op until authenticated).
  useRealtime();

  // On load, try to silently refresh the access token using the cookie.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await axios.post("/api/auth/refresh", null, { withCredentials: true });
        if (active) setAuth(res.data.accessToken, res.data.user);
      } catch (err) {
        // The refresh cookie is gone or expired: drop the persisted user too,
        // otherwise the UI shows a "logged in" user whose every request 401s.
        // A network/server error keeps the session to retry later.
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (active && (status === 401 || status === 403 || !user)) clear();
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (booting) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4">
        <div className="hud px-8 py-6">
          <div className="animate-flicker font-sans text-2xl font-bold uppercase tracking-[0.3em] text-accent">
            LEAGUE<span className="text-paper">PLAY</span>
          </div>
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.4em] text-muted">
          <span className="text-accent">▮</span> Initializing uplink…
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-ink">
      <LoadingScreen />
      <ScrollProgress />
      <Nav />
      <RoutedGameSwitcher />
      <StatusLine />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-10 md:px-8">
        <ErrorBoundary key={pathname}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/refund-policy" element={<RefundPolicy />} />
          <Route path="/ladders" element={<Ladders />} />
          <Route path="/ladders/:id" element={<LadderDetail />} />
          <Route path="/ladders/:id/finder" element={<MatchFinder />} />
          <Route path="/matches/:id" element={<MatchDetail />} />
          <Route
            path="/matches/:id/veto"
            element={
              <RequireAuth>
                <VetoRoom />
              </RequireAuth>
            }
          />
          <Route path="/teams/:id" element={<TeamProfile />} />
          <Route path="/profile/:id" element={<UserProfile />} />
          <Route path="/profile/:id/trophies" element={<TrophyCase />} />
          <Route path="/leaderboards" element={<Leaderboards />} />
          <Route
            path="/premium"
            element={
              <RequireAuth>
                <Premium />
              </RequireAuth>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireAuth>
                <Settings />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/events"
            element={
              <RequireAuth>
                <AdminEvents />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/disputes"
            element={
              <RequireAuth>
                <AdminDisputes />
              </RequireAuth>
            }
          />
          <Route path="/disputes/:id" element={<DisputeDetail />} />
          <Route path="/seasons" element={<Seasons />} />
          <Route
            path="/admin/seasons"
            element={
              <RequireAuth>
                <AdminSeasons />
              </RequireAuth>
            }
          />
          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <Dashboard />
              </RequireAuth>
            }
          />
          <Route
            path="/matches"
            element={
              <RequireAuth>
                <Matches />
              </RequireAuth>
            }
          />
          <Route
            path="/teams/create"
            element={
              <RequireAuth>
                <CreateTeam />
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}

// Game/platform/region filter only scopes the ladder catalog, so the switcher
// renders on the pages that consume it instead of site-wide.
function RoutedGameSwitcher() {
  const { pathname } = useLocation();
  if (pathname !== "/" && pathname !== "/ladders") return null;
  return <GameSwitcher />;
}
