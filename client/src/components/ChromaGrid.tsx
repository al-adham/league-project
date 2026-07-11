import { useEffect, useRef } from "react";
import { gsap } from "gsap";

export interface ChromaItem {
  image?: string;
  title: string;
  subtitle?: string;
  handle?: string;
  borderColor?: string;
  gradient?: string;
  url?: string;
  /** When set, clicking the card calls this instead of opening `url`. */
  onClick?: () => void;
  /** Keeps the colored border on when true (selected state). */
  active?: boolean;
}

interface ChromaGridProps {
  items: ChromaItem[];
  className?: string;
  radius?: number;
  damping?: number;
  fadeOut?: number;
  ease?: string;
}

/**
 * ReactBits ChromaGrid: cards sit under a grayscale wash that a
 * cursor-following radial mask cuts through, so color "follows" the pointer.
 * Ported to TS; cards select via `onClick` rather than opening links.
 */
export function ChromaGrid({
  items,
  className = "",
  radius = 300,
  damping = 0.45,
  fadeOut = 0.6,
  ease = "power3.out",
}: ChromaGridProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const setX = useRef<((v: number) => void) | null>(null);
  const setY = useRef<((v: number) => void) | null>(null);
  const pos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    setX.current = gsap.quickSetter(el, "--x", "px") as (v: number) => void;
    setY.current = gsap.quickSetter(el, "--y", "px") as (v: number) => void;
    const { width, height } = el.getBoundingClientRect();
    pos.current = { x: width / 2, y: height / 2 };
    setX.current(pos.current.x);
    setY.current(pos.current.y);
  }, []);

  function moveTo(x: number, y: number) {
    gsap.to(pos.current, {
      x,
      y,
      duration: damping,
      ease,
      onUpdate: () => {
        setX.current?.(pos.current.x);
        setY.current?.(pos.current.y);
      },
      overwrite: true,
    });
  }

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    const r = rootRef.current!.getBoundingClientRect();
    moveTo(e.clientX - r.left, e.clientY - r.top);
    gsap.to(fadeRef.current, { opacity: 0, duration: 0.25, overwrite: true });
  }

  function handleLeave() {
    gsap.to(fadeRef.current, { opacity: 1, duration: fadeOut, overwrite: true });
  }

  function handleCardMove(e: React.MouseEvent<HTMLElement>) {
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
    card.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
  }

  function handleCardClick(item: ChromaItem) {
    if (item.onClick) item.onClick();
    else if (item.url) window.open(item.url, "_blank", "noopener,noreferrer");
  }

  const maskStops = `radial-gradient(circle var(--r) at var(--x) var(--y),
    transparent 0%, transparent 15%, rgba(0,0,0,0.10) 30%, rgba(0,0,0,0.22) 45%,
    rgba(0,0,0,0.35) 60%, rgba(0,0,0,0.50) 75%, rgba(0,0,0,0.68) 88%, white 100%)`;
  const inverseMaskStops = `radial-gradient(circle var(--r) at var(--x) var(--y),
    white 0%, white 15%, rgba(255,255,255,0.90) 30%, rgba(255,255,255,0.78) 45%,
    rgba(255,255,255,0.65) 60%, rgba(255,255,255,0.50) 75%, rgba(255,255,255,0.32) 88%, transparent 100%)`;

  return (
    <div
      ref={rootRef}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`relative flex flex-wrap items-start justify-center gap-3 ${className}`}
      style={
        {
          "--r": `${radius}px`,
          "--x": "50%",
          "--y": "50%",
        } as React.CSSProperties
      }
    >
      {items.map((c, i) => (
        <article
          key={i}
          onMouseMove={handleCardMove}
          onClick={() => handleCardClick(c)}
          aria-pressed={c.active}
          role="button"
          className={`group relative w-36 cursor-pointer overflow-hidden transition-all duration-300 sm:w-44 ${
            c.active
              ? "ring-1 ring-white ring-offset-4 ring-offset-ink"
              : "opacity-70 ring-1 ring-white/10 hover:opacity-100 hover:ring-white/40"
          }`}
          style={
            {
              background: c.gradient ?? "#111",
              "--spotlight-color": "rgba(255,255,255,0.18)",
            } as React.CSSProperties
          }
        >
          <div
            className="pointer-events-none absolute inset-0 z-20 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
            style={{
              background:
                "radial-gradient(circle at var(--mouse-x) var(--mouse-y), var(--spotlight-color), transparent 70%)",
            }}
          />
          {c.image ? (
            <img
              src={c.image}
              alt={c.title}
              loading="lazy"
              className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="aspect-[16/10] w-full" aria-label={c.title} role="img" />
          )}
          {/* Hairline caption strip — code only, art speaks for itself. */}
          {c.handle && (
            <span className="absolute bottom-1.5 left-2 z-10 font-mono text-[9px] uppercase tracking-[0.25em] text-white/80 mix-blend-difference">
              {c.handle}
            </span>
          )}
        </article>
      ))}
      {/* Static grayscale wash; the cursor mask cuts a color hole through it. */}
      <div
        className="pointer-events-none absolute inset-0 z-30"
        style={{
          backdropFilter: "grayscale(1) brightness(0.78)",
          WebkitBackdropFilter: "grayscale(1) brightness(0.78)",
          background: "rgba(0,0,0,0.001)",
          maskImage: maskStops,
          WebkitMaskImage: maskStops,
        }}
      />
      {/* Fade layer: fully gray when idle, fades out while the pointer moves. */}
      <div
        ref={fadeRef}
        className="pointer-events-none absolute inset-0 z-40"
        style={{
          backdropFilter: "grayscale(1) brightness(0.78)",
          WebkitBackdropFilter: "grayscale(1) brightness(0.78)",
          background: "rgba(0,0,0,0.001)",
          maskImage: inverseMaskStops,
          WebkitMaskImage: inverseMaskStops,
          opacity: 1,
        }}
      />
    </div>
  );
}
