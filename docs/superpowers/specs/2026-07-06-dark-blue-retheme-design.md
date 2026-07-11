# Dark Blue Re-theme + Home Hero + Players of the Week

Date: 2026-07-06
Status: approved (user: "build")

## Goal

Site-wide dark theme with a near-black → deep-blue gradient background,
replacing the white/black minimalist palette. Same minimal structure and
typography; only the palette flips. Plus two Home-page additions agreed during
brainstorming: a box-art hero for the selected game, and a minimalist
"Players of the Week" top-3 row.

## Approach

The entire UI reads colors through Tailwind tokens (`ink`, `surface`,
`surfaceAlt`, `paper`, `muted`, `line`, `accent`, `status.*`), so the re-theme
is a token flip in `tailwind.config.js` plus follow-through in `index.css`
(body gradient, skeleton shimmer, `color-scheme`) and `charts.tsx` (data-viz
palette re-tuned for dark).

### Palette

| Token      | Old (light)  | New (dark)                          |
| ---------- | ------------ | ----------------------------------- |
| ink        | #FFFFFF      | #0A0E1A (near-black, blue undertone)|
| surface    | #FFFFFF      | #0E1526                             |
| surfaceAlt | #F6F6F5      | #131C33                             |
| paper      | #0A0A0A      | #F2F4F8 (near-white text)           |
| muted      | #8A8A87      | #8B94AD (cool gray-blue)            |
| line       | #E4E4E1      | #232D47                             |
| accent     | #0A0A0A      | #3B82F6 (electric blue)             |
| acid       | #1F7A4D      | #34D399 (win/live, brightened)      |
| orange     | #B23A20      | #F87171 (loss/danger, brightened)   |
| yellow     | #8A6D00      | #FBBF24 (pending, brightened)       |

Body background: fixed gradient `#0A0E1A → #0D1F4D` (top → bottom).
`color-scheme: dark` so native controls match.

### Home hero

Full-width section using the selected game's box art (`GAME_ICONS[game]`)
as a background with a dark gradient overlay for legibility. Headline = game
name, CTA = "Browse {code} Ladders →" linking to /ladders. When no game is
selected, falls back to the generic wordmark headline with a "Choose a game"
CTA. Art swaps live when the user changes game in the GameSwitcher.

### Players of the Week (top 3, live standings)

- New read-only service fn `topPlayersThisWeek(n=3)` in
  `server/src/services/potw.ts`, reusing the existing win-count SQL but
  `LIMIT n` and joining users for username/avatar. The persisted single-winner
  weekly award (trophy/XP/notification) is untouched.
- New route `GET /api/leaderboards/player-of-the-week/current` → top-3 array.
- Home renders a 3-column monochrome row: avatar (initial fallback), plain
  numeral rank badge, username, win count, View Profile ghost link. No credit
  amounts (awards haven't happened yet — showing them would be misleading).

## Out of scope

Tournaments / cash matches (CMG features not in this app), any structural
page redesigns, mobile nav changes.
