/**
 * Whether coming back to the app is worth a refetch.
 *
 * The gesture solves "refresh now"; this solves the other half, which is that
 * nothing in this app refetched prices on resume at all — open it after an
 * hour and the figures were as old as the last time you looked, with no way
 * to tell.
 *
 * The rule has to be a rule rather than "always", because `visibilitychange`
 * fires on every glance away: a notification pulled down, a switch to a
 * message and straight back. Refetching on each of those spends battery and
 * data, and every check names the tickers held to Binance and Yahoo — which
 * `CLAUDE.md` is explicit is the one thing that does leave the phone.
 */

/**
 * How long away counts as away.
 *
 * A minute is comfortably longer than a glance and comfortably shorter than
 * the half hour the background runner uses, so a person who returns to the
 * app deliberately sees fresh numbers without the app polling behind them.
 */
export const RESUME_AFTER_MS = 60_000;

/**
 * @param hiddenAt when the page was last hidden, or null if it has not been
 * @param now the current time
 */
export function shouldRefreshOnReturn(
  hiddenAt: number | null,
  now: number,
  after: number = RESUME_AFTER_MS,
): boolean {
  if (hiddenAt === null) return false;
  const away = now - hiddenAt;
  // A negative gap means the clock moved, not that the future was visited.
  // Treating it as "no time passed" is the safe read: the alternative is an
  // app that decides it has been away for minus an hour and never refreshes
  // again.
  if (away < 0) return false;
  return away >= after;
}
