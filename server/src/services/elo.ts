const K = 32;

/** Expected score for `myRating` against `opponentRating`. */
export function expectedScore(myRating: number, opponentRating: number): number {
  return 1 / (1 + Math.pow(10, (opponentRating - myRating) / 400));
}

/**
 * New rating after a game.
 * actual = 1 for a win, 0 for a loss (0.5 for a draw, unused here).
 */
export function newRating(
  myRating: number,
  opponentRating: number,
  actual: 0 | 0.5 | 1
): number {
  const delta = K * (actual - expectedScore(myRating, opponentRating));
  return Math.round(myRating + delta);
}

/**
 * Compute both teams' new ratings given the winner.
 * Returns deltas too (signed integers) for display/notifications.
 */
export function computeEloUpdate(
  winnerRating: number,
  loserRating: number
): {
  winner: { rating: number; delta: number };
  loser: { rating: number; delta: number };
} {
  const newWinner = newRating(winnerRating, loserRating, 1);
  const newLoser = newRating(loserRating, winnerRating, 0);
  return {
    winner: { rating: newWinner, delta: newWinner - winnerRating },
    loser: { rating: newLoser, delta: newLoser - loserRating },
  };
}
