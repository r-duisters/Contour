import { invalidate } from "@/core/cache";

/**
 * What "refresh" has to throw away, and what it must keep.
 *
 * Pulling a screen down re-ran every request — and got the same numbers back,
 * because nothing cleared the cache first. Prices are held for 30 seconds, the
 * rolling day figures for five minutes, a period change for fifteen: pull twice
 * inside half a minute and the second pull spent a second re-reading memory and
 * redrew exactly what was already there. The gesture said "get these again" and
 * could not.
 *
 * So the split is between **quoted figures** and **history**, not between old
 * and new:
 *
 * - A quote is a claim about *now*. Asking again is the point of the gesture,
 *   and the answer is a few hundred bytes.
 * - A bar that has closed is a fact about the past and cannot change. The daily
 *   history behind one chart is 283 KB (`packages/core/src/cache.ts` measured
 *   it), it is the single most expensive thing this app downloads, and the
 *   persisted cache exists precisely so a phone does not fetch it twice.
 *   Clearing it on a pull would make refreshing slower than not refreshing, on
 *   mobile data, to redraw an identical line.
 *
 * Every key in `packages/data/src/sources` and `services` is therefore one or
 * the other, and `live-prices.test.ts` fails if a new one is neither — a key
 * that nobody classified would otherwise quietly become unrefreshable.
 */

/**
 * Key prefixes a refresh drops: the live quotes, and the per-asset figures
 * computed straight from them.
 *
 * `usd-per:` is in the list because the exchange rate is now fetched *beside*
 * the prices rather than in front of them, so asking for it again costs no
 * wall-clock — and a refresh that renewed the prices while keeping an
 * hour-old rate would convert new figures at an old number.
 */
export const LIVE_PRICE_PREFIXES = [
  "prices:",            // Binance spot, by set and whole-board
  "daily:",             // the rolling 24-hour open and last
  "binance:ticker24h",  // the movers board's own 24-hour pull
  "quote1:",            // one index card's quote
  "coingecko:top:",     // the ranked crypto board
  "yahoo:screener:",    // the day's winners and losers
  "index:",             // an exchange's figures
  "indexmeta:",         // and its chart metadata
  "info:",              // an asset's background panel
  "chg:",               // price change per asset over the selected period
  "usd-per:",           // today's display-currency rate
] as const;

/**
 * Key prefixes a refresh keeps, each with the reason it is not a quote.
 *
 * Written out rather than left implicit: this is the half of the decision that
 * a future prefix is most likely to get wrong, and "everything not listed as
 * live" would silently sweep a megabyte of history into the gesture.
 */
export const DURABLE_PREFIXES: Readonly<Record<string, string>> = {
  "klinestore:": "closed candles; the past does not move, and the store grows by tail",
  "fxstore:": "dated ECB fixings; a published fixing is final",
  "histdaily:": "years of daily closes, 283 KB for one pair",
  "hist:": "per-asset history for a chart, bucketed so the newest bar arrives anyway",
  "eqhist:": "the same for a share, bucketed hourly",
  "bench:": "a benchmark's bars, bucketed every fifteen minutes",
  "h1:": "intraday bars, bucketed every five minutes",
  "series:": "derived from bars already held; recomputing asks nobody and answers the same",
  "snap-eq:": "prices on one named past day",
  /*
   * The last-known quote per asset, and the name that came with it (#33).
   *
   * These look like live prices and are the opposite: their only purpose is to
   * outlive the network, so a refresh must not take them. A successful fetch
   * overwrites each one anyway, which is what "refresh" means here — clearing
   * them would instead throw away the figures an offline launch draws from,
   * and a pull while offline would turn a labelled stale portfolio back into
   * the cash-only total this fixed.
   *
   * Named `lastpx:` rather than `price:` because `price:` is also a prefix of
   * the live `prices:all` and `prices:<set>` keys, which would have quietly
   * made the whole-board quote durable and unrefreshable.
   */
  "lastpx:": "last-known crypto quote; exists to survive a refresh, not to answer one",
  "lasteq:": "last-known equity quote; same",
  "name:": "a company name, which does not change and is not a quote",
  "snap-cx:": "prices on one named past day",
  "usdt-symbols": "which pairs exist, not what they cost",
  "quotes:": "which quote assets a base lists",
  "search:": "symbol search results, an identity lookup",
  "yahoo:session": "a cookie-and-crumb handshake; re-doing it invites a 429",
  "binance:host": "which host answered; cleared by its own ten-minute stickiness",
  "binance:refusal": "a refusal mark with its own two-minute life, cleared where it is set",
};

/**
 * Drop the live quotes, keep the history. What a refresh gesture means.
 *
 * Deliberately not wired into `useRefreshOnForeground`: coming back to the app
 * after a minute already finds the prices expired, and clearing everything on
 * every return would name the held tickers upstream more often than a person
 * asked — which `CLAUDE.md` is explicit is the one thing that leaves the phone.
 */
export function invalidateLivePrices(): void {
  for (const prefix of LIVE_PRICE_PREFIXES) invalidate(prefix);
}
