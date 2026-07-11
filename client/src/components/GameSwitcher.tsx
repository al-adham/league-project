import { GAMES, PLATFORMS, REGIONS, useGameFilter } from "@/store/gameFilter";
import { ChromaGrid, type ChromaItem } from "@/components/ChromaGrid";
import { gameArt, gameCode, gameGradient } from "@/components/GameIcon";

/**
 * Site-wide game / platform / region selector, styled as a quiet strip: bare
 * box-art cards (ChromaGrid grayscale wash + cursor color spotlight, white
 * ring on the selected title) over text-only platform/region toggles.
 * Team-size brackets (1v1–4v4) are browsed directly as ladder cards, not
 * filtered here. The selection persists and scopes the ladder catalog.
 */
export function GameSwitcher() {
  const { game, platform, region, set } = useGameFilter();

  const items: ChromaItem[] = GAMES.map((g) => ({
    image: gameArt(g.name),
    title: g.name,
    handle: gameCode(g.name),
    gradient: gameGradient(g.name),
    active: g.name === game,
    onClick: () => set({ game: g.name as typeof game }),
  }));

  return (
    <div className="border-b border-line bg-ink">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-6 md:px-8">
        <ChromaGrid items={items} radius={200} damping={0.45} fadeOut={0.6} ease="power3.out" className="gap-4" />
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-2">
          <Segment
            label="Platform"
            value={platform}
            options={PLATFORMS.map((p) => ({ value: p, label: p }))}
            onChange={(v) => set({ platform: v as typeof platform })}
          />
          <Segment
            label="Region"
            value={region}
            options={REGIONS.map((r) => ({ value: r, label: r }))}
            onChange={(v) => set({ region: v as typeof region })}
          />
        </div>
      </div>
    </div>
  );
}

function Segment({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-4">
      <span className="font-mono text-[9px] uppercase tracking-[0.25em] text-muted/70">
        {label}
      </span>
      <div className="flex gap-4">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              onClick={() => onChange(o.value)}
              className={`font-mono text-[11px] uppercase tracking-[0.15em] transition-colors ${
                active
                  ? "text-paper underline decoration-1 underline-offset-[6px]"
                  : "text-muted hover:text-paper"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
