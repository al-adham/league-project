import { useEffect, useRef, useState } from "react";
import { easeOutExpo, usePrefersReducedMotion } from "./motion";

interface Props {
  value: number;
  duration?: number;
  className?: string;
  /** pad to N digits, e.g. 2 -> "07" */
  pad?: number;
}

/**
 * Counts up from 0 to `value` with easeOutExpo when scrolled into view, via
 * requestAnimationFrame. Reduced-motion users get the final value immediately.
 */
export function Counter({ value, duration = 1200, className = "", pad = 0 }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([entry], obs) => {
        if (!entry.isIntersecting) return;
        obs.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / duration);
          setDisplay(Math.round(easeOutExpo(t) * value));
          if (t < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration, reduced]);

  const text = pad > 0 ? String(display).padStart(pad, "0") : String(display);
  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {text}
    </span>
  );
}
