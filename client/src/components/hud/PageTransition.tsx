import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { usePrefersReducedMotion } from "./motion";

/**
 * Full-screen wipe on route change: a panel slides in from the left in
 * bg-secondary, then slides out to the right (~300ms each). The panel stays
 * mounted off-screen so the slide-in actually animates. Disabled under
 * prefers-reduced-motion.
 */
export function PageTransition() {
  const location = useLocation();
  const reduced = usePrefersReducedMotion();
  // -100% = parked off left, 0 = covering, 100% = exited right
  const [x, setX] = useState(-100);
  const first = useRef(true);

  useEffect(() => {
    if (reduced) return;
    if (first.current) {
      first.current = false;
      return; // initial load is handled by the loader, not a wipe
    }
    setX(0); // slide in to cover
    const t1 = window.setTimeout(() => setX(100), 320); // slide out right
    const t2 = window.setTimeout(() => {
      // reset to the left without animating, ready for next navigation
      const el = document.getElementById("lp-wipe");
      if (el) el.style.transition = "none";
      setX(-100);
      requestAnimationFrame(() => {
        if (el) el.style.transition = "";
      });
    }, 660);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [location.pathname, reduced]);

  return (
    <div
      id="lp-wipe"
      className="pointer-events-none fixed inset-0 z-[9999] grid place-items-center bg-surface"
      style={{ transform: `translateX(${x}%)`, transition: "transform 0.3s steps(6)" }}
      aria-hidden
    >
      <div className="animate-flicker font-display text-2xl uppercase tracking-[0.3em] text-accent">
        // LOADING SECTOR
      </div>
    </div>
  );
}
