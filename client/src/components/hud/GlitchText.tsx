import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "./motion";

interface Props {
  text: string;
  as?: "span" | "h1" | "h2" | "h3";
  className?: string;
  /** Fire a random glitch every 8–15s (hero headings). Always glitches on hover. */
  auto?: boolean;
}

/**
 * Corrupt-signal glitch text: clip-path slice displacement + RGB channel split
 * via ::before/::after (driven by the `is-glitching` class). Honors
 * prefers-reduced-motion by rendering plain text.
 */
export function GlitchText({ text, as = "span", className = "", auto = false }: Props) {
  const ref = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced || !auto) return;
    let timer: number;
    const fire = () => {
      const el = ref.current;
      if (el) {
        el.classList.add("is-glitching");
        window.setTimeout(() => el.classList.remove("is-glitching"), 260);
      }
      timer = window.setTimeout(fire, 8000 + Math.random() * 7000);
    };
    timer = window.setTimeout(fire, 8000 + Math.random() * 7000);
    return () => window.clearTimeout(timer);
  }, [auto, reduced]);

  const onEnter = () => {
    if (reduced) return;
    const el = ref.current;
    if (!el) return;
    el.classList.add("is-glitching");
    window.setTimeout(() => el.classList.remove("is-glitching"), 260);
  };

  const Tag = as as "span";
  return (
    <Tag
      ref={ref as React.Ref<HTMLSpanElement>}
      data-text={text}
      onMouseEnter={onEnter}
      className={`glitch ${className}`}
    >
      {text}
    </Tag>
  );
}
