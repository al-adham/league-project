import { useEffect, useRef } from "react";

const TEAL = "#00FFD1";

/**
 * Crosshair cursor + trailing dot that lerps toward the pointer (~80ms lag).
 * Grows + rotates 45deg over clickable elements. Only active on fine-pointer,
 * motion-OK devices; otherwise it no-ops and the native cursor stays.
 */
export function CustomCursor() {
  const crossRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced) return;

    document.body.classList.add("cursor-on");
    const cross = crossRef.current!;
    const dot = dotRef.current!;

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let dx = mx;
    let dy = my;
    let raf = 0;

    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      cross.style.transform = `translate(${mx}px, ${my}px)`;
      const hot = !!(e.target as HTMLElement)?.closest(
        "a,button,[role='button'],input,select,label,.card"
      );
      document.body.classList.toggle("cursor-hot", hot);
      cross.style.setProperty("--cx", `${mx}px`);
      cross.style.setProperty("--cy", `${my}px`);
    };

    const loop = () => {
      dx += (mx - dx) * 0.18; // ~80ms lag lerp
      dy += (my - dy) * 0.18;
      dot.style.transform = `translate(${dx}px, ${dy}px)`;
      raf = requestAnimationFrame(loop);
    };

    window.addEventListener("mousemove", onMove);
    raf = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
      document.body.classList.remove("cursor-on", "cursor-hot");
    };
  }, []);

  return (
    <>
      <div ref={crossRef} className="cursor-cross" aria-hidden>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M8 0V5M8 11V16M0 8H5M11 8H16" stroke={TEAL} strokeWidth="1.5" />
          <circle cx="8" cy="8" r="2.5" stroke={TEAL} strokeWidth="1" />
        </svg>
      </div>
      <div ref={dotRef} className="cursor-dot" aria-hidden />
    </>
  );
}
