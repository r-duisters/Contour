/**
 * The per-row change figures a screen last drew, so returning to the
 * portfolio opens on the numbers it was showing a moment ago.
 *
 * `PortfolioScreen` used to clear those figures before every fetch, and that
 * blank was a *correct* answer to a real hazard: a figure computed for one
 * window must never be read against another. The answer here is the key —
 * portfolio and range, like `seriesKey` — which lets the figures stay on
 * screen without that risk.
 *
 * `CHANGES_MAX_AGE_MS` is the second half. A change figure is a price
 * statement, and an old one is not a stale label but a wrong number: an
 * equity's day change is measured against the previous close, and a crypto
 * `1d` against a rolling 24 hours. Roy chose "nothing at 1d rather than a
 * figure against the wrong day" when asked; a ceiling of fifteen minutes
 * reaches that outcome at every range rather than one, because nothing
 * survives the hours a market is shut. **Raising the ceiling reopens the
 * question he answered**, which is why a test pins it.
 *
 * Fifteen minutes is not a new number: it is the horizon the data layer's own
 * `chg:` cache key already uses.
 *
 * Pure and over an injected store, for the reason the whole package is: the
 * APK has no `localStorage` and a hook that reached for the global could not
 * be tested in node.
 */

import type { KeyValueStore } from "./valuation-cache";
import type { RangeKey } from "./ranges";

/**
 * How old a figure may be and still be drawn.
 *
 * Pinned by `changes-cache.test.ts`. See the note above before changing it.
 */
export const CHANGES_MAX_AGE_MS = 900_000;

export type CachedChanges = {
  at: number;
  /** Change over the range, per asset symbol, exactly as a row reads it. */
  changes: Record<string, number>;
};

/** Unprefixed for the reason `valuationKey` gives: a cache key is not a preference. */
export function changesKey(portfolioId: string, range: RangeKey): string {
  return `changes:${portfolioId}:${range}`;
}

/**
 * The stored figures, or null — absent, unparseable, or shaped by an older
 * version. Every failure answers null: a cache that throws is worse than a
 * cache that misses, because the fetch behind it would have healed the miss.
 *
 * This does not consider the age. `usableChanges` decides that, because the
 * caller knows what time it is and this module does not reach for a clock.
 */
export function readCachedChanges(
  store: KeyValueStore, portfolioId: string, range: RangeKey,
): CachedChanges | null {
  try {
    const raw = store.getItem(changesKey(portfolioId, range));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedChanges;
    if (!parsed || typeof parsed.at !== "number" || !parsed.changes) return null;
    if (typeof parsed.changes !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Store the figures just fetched. Storage being full or blocked is not an error. */
export function writeCachedChanges(
  store: KeyValueStore, portfolioId: string, range: RangeKey,
  changes: Record<string, number>, at: number,
): void {
  try {
    store.setItem(changesKey(portfolioId, range), JSON.stringify({ at, changes }));
  } catch {
    // private mode, or the quota is gone: caching is an optimisation
  }
}

/**
 * Whether a figure fetched at `at` may still be drawn at `now`.
 *
 * A negative age is a clock that moved backwards — across a reboot, or a
 * device correcting its time — and a figure stamped in the future is not
 * evidence of anything, so it does not draw.
 */
export function usableChanges(at: number, now: number): boolean {
  const age = now - at;
  return age >= 0 && age < CHANGES_MAX_AGE_MS;
}
