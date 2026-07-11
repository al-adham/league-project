// Registry of known games. `img` is an optional real cover in /public/games;
// when absent we render a generated gradient tile with the short code so every
// game — current or future — gets an intentional-looking cover.
type GameMeta = { code: string; img?: string; hue: number };

const GAMES: Record<string, GameMeta> = {
  "Call of Duty: Black Ops": { code: "BO1", img: "/games/bo1.jpg", hue: 150 },
  "Call of Duty: Black Ops II": { code: "BO2", img: "/games/bo2.jpg", hue: 28 },
  "Call of Duty: BO2": { code: "BO2", img: "/games/bo2.jpg", hue: 28 },
  "Call of Duty: BOIII": { code: "BO3", hue: 205 },
  "Call of Duty: Black Ops III": { code: "BO3", hue: 205 },
  "Call of Duty: IW7x": { code: "IW", hue: 320 },
  "Call of Duty: Infinite Warfare": { code: "IW", hue: 320 },
};

function metaFor(game: string): GameMeta {
  if (GAMES[game]) return GAMES[game];
  // Derive a short code + stable hue from the name for unknown games.
  const code = game.replace(/[^A-Za-z0-9 ]/g, "").split(" ").slice(-1)[0].slice(0, 3).toUpperCase() || "?";
  let hue = 0;
  for (let i = 0; i < game.length; i++) hue = (hue + game.charCodeAt(i) * 7) % 360;
  return { code, hue };
}

/** Real cover-image URL for a game, or undefined if we only have a generated tile. */
export function gameArt(game: string): string | undefined {
  return metaFor(game).img;
}

/** CSS background for a game's generated (art-less) tile. */
export function gameGradient(game: string): string {
  const { hue } = metaFor(game);
  return `linear-gradient(140deg, hsl(${hue} 45% 22%), hsl(${hue} 55% 10%))`;
}

/** Short code for a game (BO1, BO2, …). */
export function gameCode(game: string): string {
  return metaFor(game).code;
}

/**
 * Cover art for a game. Real jpg if we have one, else a generated tile.
 * `bare` fills the box without the short-code label (for use as a background).
 */
export function GameIcon({
  game,
  className = "h-8 w-8",
  bare = false,
}: {
  game: string;
  className?: string;
  bare?: boolean;
}) {
  const meta = metaFor(game);
  if (meta.img) {
    return (
      <img
        src={meta.img}
        alt={game}
        className={`${className} shrink-0 ${bare ? "" : "border border-line"} bg-ink object-cover`}
      />
    );
  }
  return (
    <div
      className={`${className} grid shrink-0 place-items-center ${bare ? "" : "border border-line"}`}
      style={{ background: gameGradient(game) }}
      aria-label={game}
      role="img"
    >
      {!bare && (
        <span className="font-display text-lg font-bold uppercase tracking-tight text-white/90">
          {meta.code}
        </span>
      )}
    </div>
  );
}
