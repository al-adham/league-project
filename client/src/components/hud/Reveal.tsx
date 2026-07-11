import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "./motion";

interface Props {
  children: React.ReactNode;
  className?: string;
  /** slide-in direction; defaults to up */
  from?: "up" | "left" | "right";
  /** stagger delay in ms (use index * 80 for lists) */
  delay?: number;
  as?: "div" | "section" | "li" | "tr";
}

/**
 * One-shot scroll reveal via IntersectionObserver. Translates in (Y40 / ±X48)
 * and fades, staggered by `delay`. Never re-animates once shown.
 */
export function Reveal({
  children,
  className = "",
  from = "up",
  delay = 0,
  as = "div",
}: Props) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) {
      setShown(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry], obs) => {
        if (entry.isIntersecting) {
          setShown(true);
          obs.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -10% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  const dir = from === "left" ? "from-left" : from === "right" ? "from-right" : "";
  const Tag = as as "div";
  return (
    <Tag
      ref={ref as React.Ref<HTMLDivElement>}
      className={`reveal ${dir} ${shown ? "in" : ""} ${className}`}
      style={{ transitionDelay: shown ? `${delay}ms` : "0ms" }}
    >
      {children}
    </Tag>
  );
}
