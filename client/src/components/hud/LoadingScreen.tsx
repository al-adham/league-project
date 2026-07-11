import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "./motion";

const PHASES = ["INITIALIZING...", "LOADING ASSETS...", "ONLINE"];

/**
 * First-visit boot loader: hexagon spinner + glitchy progress bar with cycling
 * status text, then a glitch dissolve. Shows once per tab session.
 */
export function LoadingScreen() {
  const reduced = usePrefersReducedMotion();
  const [done, setDone] = useState(
    () => reduced || sessionStorage.getItem("lp_booted") === "1"
  );
  const [leaving, setLeaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (done) return;
    let raf = 0;
    const start = performance.now();
    const DURATION = 1500;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      // jittery progress for a corrupt-signal feel
      const jitter = t < 1 ? Math.random() * 6 : 0;
      setProgress(Math.min(100, Math.round(t * 100 + jitter)));
      setPhase(t < 0.4 ? 0 : t < 0.85 ? 1 : 2);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setLeaving(true);
        window.setTimeout(() => {
          sessionStorage.setItem("lp_booted", "1");
          setDone(true);
        }, 400);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [done]);

  if (done) return null;

  return (
    <div
      className={`fixed inset-0 z-[10001] flex flex-col items-center justify-center bg-ink ${
        leaving ? "animate-glitch opacity-0 transition-opacity duration-300" : ""
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="relative mb-8 grid place-items-center">
        <div className="hexspin" />
        <div className="hexspin-core" />
      </div>

      <div className="mb-3 font-display text-3xl uppercase tracking-[0.3em] text-accent">
        LEAGUE<span className="text-paper">PLAY</span>
      </div>

      <div className="h-2 w-64 border-2 border-line">
        <div
          className="h-full bg-accent"
          style={{ width: `${progress}%`, transition: "width 60ms steps(2)" }}
        />
      </div>

      <div className="mt-3 flex w-64 justify-between font-mono text-[10px] uppercase tracking-[0.3em] text-muted">
        <span className={phase === 2 ? "text-acid" : "animate-flicker"}>
          {PHASES[phase]}
        </span>
        <span className="text-accent">{progress}%</span>
      </div>
    </div>
  );
}
