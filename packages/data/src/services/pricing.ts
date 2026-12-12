import { cached, NAME_TTL_MS, peek, put, stale, STALE_WINDOW_MS } from "@/core/cache";
import type { EquityQuote } from "@/core/equity";
import { type DisplayCurrency, FIAT, needsRate } from "@/core/currencies";
import { rateOn } from "@/core/fx";
import { pricingPair } from "@/core/symbols";
import type { Net } from "../ports/net";
import type { Store } from "../ports/store";
import { fetchKlines, fetchKlinesRange, fetchDailyStats } from "../sources/binance";
import { makeEquitySource } from "../sources/equity";
import { fetchEcbRates, fetchLatestUsdPer } from "../sources/fx";

const DAY_MS = 86_400_000;

/**
 * The preamble six route handlers each opened with: read settings, pick the
 * display currency, price it against USD, and derive the conversion factor.
 * `fetchEquityPricesUsd` and `fetchCryptoPrevCloses` land here too (Task 4) —
 * their callers need this same context, so this file is a pricing service,
 * not a single-function wrapper around it.
 */
export type DisplayContext = {
  currency: DisplayCurrency;
  /** Multiply a USD figure by this to get the display currency. */
  toDisplay: number;
  /** USD per 1 unit of the display currency; 1 when displaying USD. */
  displayUsd: number;
  equityProvider: string;
  equityApiKey: string | null;
  /** See `Settings.privateCoinPrices`. Carried here so the pricing calls can read it. */
  privateCoinPrices: boolean;
};

/**
 * The part of the preamble that has nothing to do with the rate lookup.
 * `displayContext` builds on it for "latest"; Task 4's `snapshot` conversion
 * needs a point-in-time rate instead and can build a `displayContextAt(date)`
 * on the same settings read without re-copying it.
 *
 * Exported because `valuation` needs the two halves apart. This half is a
 * local read and answers in microseconds; the other half is a network request.
 * Taking them together forced every price request to queue behind an exchange
 * rate that none of them needs in order to be *sent* — which on a phone is a
 * round trip of blank screen for nothing. A caller that wants both still asks
 * for `displayContext` and is unaffected.
 */
export type DisplaySettings = {
  currency: DisplayCurrency;
  equityProvider: string;
  equityApiKey: string | null;
  privateCoinPrices: boolean;
};

/** What `fetchEquityPricesUsd` returns for one symbol. */
export type EquityPriced = { price: number; prevClose?: number; name?: string; instrumentType?: string };

/**
 * Keep each priced equity under its own key, and its name under a separate one
 * with a far longer life.
 *
 * A share price is worth remembering for a few days so an offline portfolio
 * can be drawn; a company name is worth remembering for months, because it does
 * not change and because arriving down a price channel is the only reason it
 * ever went missing (#33 symptom 2: `Apple Inc.` became `AAPL`).
 */
function rememberEquity(out: Record<string, EquityPriced>): Record<string, EquityPriced> {
  for (const [symbol, q] of Object.entries(out)) {
    const key = symbol.toUpperCase();
    put(`lasteq:${key}`, q, 30_000);
    if (q.name && q.name.trim()) put(`name:${key}`, q.name.trim(), NAME_TTL_MS);
  }
  return out;
}

/**
 * The last quote seen for an equity, however old. **Display only** — see
 * `lastKnownPrice` in `sources/binance.ts` for why nothing that decides
 * anything may read one.
 */
export function lastKnownEquity(symbol: string): { quote: EquityPriced; at: number } | undefined {
  const hit = stale<EquityPriced>(`lasteq:${symbol.toUpperCase()}`, STALE_WINDOW_MS);
  return hit ? { quote: hit.value, at: hit.at } : undefined;
}

/** A remembered company name, independent of whether a price arrived. */
export function rememberedName(symbol: string): string | undefined {
  return peek<string>(`name:${symbol.toUpperCase()}`);
}

export async function displaySettings(store: Store): Promise<DisplaySettings> {
  const settings = await store.settings.get();
  return {
    currency: settings.displayCurrency,
    equityProvider: settings.equityProvider,
    equityApiKey: settings.equityApiKey,
    privateCoinPrices: settings.privateCoinPrices,
  };
}

/**
 * `currency` per one USD on `at`, from the dated ECB series, or null when no
 * rate can be had.
 *
 * Shared by both contexts below rather than written twice, because the two
 * disagreeing is precisely the fault this exists to prevent. The ten-day
 * margin is `rateOn`'s weekend lookback; a failure is null rather than a
 * throw, since neither caller has anywhere to report one.
 */
async function datedToDisplay(
  net: Net,
  currency: DisplayCurrency,
  at: number,
): Promise<number | null> {
  if (currency === "USD") return 1;
  try {
    const rates = await fetchEcbRates(net, "USD", currency, at - 10 * DAY_MS, at + DAY_MS);
    return rateOn(rates, at);
  } catch {
    return null;
  }
}

/**
 * Every route that called this preamble picked `currency` from settings and
 * used it — unconditionally — to decide which stored transactions were
 * already priced in the display currency (`toDisplayTxs`'s native-currency
 * match). Only *after* that did three of the six routes relabel a failed EUR
 * lookup back to "USD" for the figure they returned to the caller. That
 * relabelling is response-shaping specific to each route, not part of this
 * shared preamble, so `currency` here stays the raw pick from settings even
 * when `displayUsd` is 0 — exactly what the routes being converted already do.
 *
 * **The dated series is the fallback when the spot lookup fails**, and that is
 * what makes the screen hold together with no signal. The two rate sources
 * keep their answers for different lengths of time: the spot rate for an hour
 * (`fetchLatestUsdPer`), the dated series for thirty days, served from what is
 * already held when the feed cannot be reached. Without this fallback, an hour
 * into an offline session the valuation had no rate and reported USD figures
 * while `ledgerRates` — which asks the dated series — still converted every
 * ledger row to euros. One module-level `setDisplayCurrency` draws the sign for
 * both, so whichever answer won, half the screen wore the wrong currency's
 * symbol. Converting through the same series instead means both halves move
 * together, and the figures are in the currency the person asked for rather
 * than dollars labelled as euros.
 *
 * `displayUsd` stays 0 only when *neither* source has anything — the residual
 * case the relabelling in `valuation` still exists for.
 */
export async function displayContext(store: Store, net: Net): Promise<DisplayContext> {
  const settings = await displaySettings(store);
  const rate = await displayRate(net, settings.currency);
  return { ...settings, ...rate };
}

/** What `displayContext` learns from the network, for a caller that wants only that. */
export type DisplayRate = {
  /** Multiply a USD figure by this to get the display currency. */
  toDisplay: number;
  /** USD per 1 unit of the display currency; 1 when displaying USD. */
  displayUsd: number;
};

/**
 * Today's rate between USD and the display currency: the network half of
 * `displayContext`, split out so it can be asked for *beside* the prices
 * rather than before them.
 *
 * Both halves of the fallback described above live here, because both are
 * network: the spot lookup, and the dated series when the spot lookup fails.
 * The order is unchanged — the dated series is consulted only once
 * `fetchLatestUsdPer` has already come back with nothing.
 */
export async function displayRate(net: Net, currency: DisplayCurrency): Promise<DisplayRate> {
  let displayUsd = (await fetchLatestUsdPer(net, currency)) ?? 0;
  let toDisplay = displayUsd > 0 ? 1 / displayUsd : 1;

  if (displayUsd <= 0) {
    const dated = await datedToDisplay(net, currency, Date.now());
    if (dated !== null && dated > 0) {
      toDisplay = dated;
      displayUsd = 1 / dated;
    }
  }

  return { toDisplay, displayUsd };
}

/**
 * The same context as `displayContext`, but for a past date: `snapshot` values
 * a portfolio as it stood on one day, and re-converting that day's figures at
 * today's rate would misstate them by however much the currency pair has moved
 * since. It shares `displaySettings` with the live variant so the two can never
 * disagree about which currency is being displayed.
 *
 * `toDisplay` falls back to **1**, not 0, when the rate lookup fails — the
 * behaviour of the route this replaces. Under a EUR display that silently
 * treats USD figures as euros, which is wrong but is what the endpoint does
 * today; changing it is a behaviour change, not a conversion.
 */
export type DatedDisplayContext = {
  currency: DisplayCurrency;
  /** Multiply a USD figure by this to get the display currency, as of `at`. */
  toDisplay: number;
  equityProvider: string;
  equityApiKey: string | null;
};

export async function displayContextAt(
  store: Store,
  net: Net,
  at: number,
): Promise<DatedDisplayContext> {
  const { currency, equityProvider, equityApiKey } = await displaySettings(store);
  const toDisplay = (await datedToDisplay(net, currency, at)) ?? 1;
  return { currency, toDisplay, equityProvider, equityApiKey };
}

/**
 * Every USD->display rate the ledger's own history needs, in one request.
 *
 * `toDisplayTxs` converts a trade at the rate on the day it happened, and the
 * days it needs run from the first transaction to now — so fetching them one
 * at a time would be one request per row. Frankfurter answers a range: nine
 * years of daily rates is about 70 KB and a third of a second, cached for an
 * hour like every other rate lookup here.
 *
 * Null means "convert at the current rate instead", and covers both the case
 * where there is nothing to convert (the display currency is the dollar the
 * figures are stored in) and the case where the feed could not be reached.
 * The ten-day margin before the first trade is `rateOn`'s weekend lookback:
 * a Saturday purchase reads back to the Friday fixing.
 */
export async function ledgerRates(
  net: Net,
  currency: DisplayCurrency,
  rows: { time: bigint | number }[],
): Promise<Map<number, number> | null> {
  if (currency === "USD" || rows.length === 0) return null;
  let from = Number.POSITIVE_INFINITY;
  for (const r of rows) {
    const t = Number(r.time);
    if (Number.isFinite(t) && t < from) from = t;
  }
  if (!Number.isFinite(from)) return null;
  try {
    return await fetchEcbRates(net, "USD", currency, from - 10 * DAY_MS, Date.now());
  } catch {
    return null;
  }
}

/**
 * Live equity quotes converted to USD via current ECB rates.
 *
 * Lifted from `valuation/route.ts`, but placed here rather than in the
 * valuation service: `benchmark`, `history`, `changes` and `series` all reach
 * for equity prices too, and a service-to-service import across domains is a
 * seam that only has to be untangled later.
 */
export async function fetchEquityPricesUsd(
  net: Net,
  symbols: string[],
  provider: string | null | undefined,
  apiKey: string | null | undefined,
): Promise<Record<string, { price: number; prevClose?: number; name?: string; instrumentType?: string }>> {
  if (symbols.length === 0) return {};
  const source = makeEquitySource(net, provider, apiKey);
  let quotes: Record<string, EquityQuote> = {};
  try {
    quotes = await source.quotes(symbols);
  } catch {
    // Unreachable, refused, or malformed — indistinguishable here, and all
    // three used to come out as "these shares have no price", which valuation
    // then read as "these shares are worth nothing" (#33). The caller fills
    // the gap from `lastKnownEquity` and says how old it is.
    return {};
  }
  const out: Record<string, { price: number; prevClose?: number; name?: string; instrumentType?: string }> = {};
  const fxCache = new Map<string, number | null>();
  for (const [symbol, q] of Object.entries(quotes)) {
    const cur = q.currency.toUpperCase();
    if (cur === "USD") { out[symbol] = { price: q.price, prevClose: q.prevClose, name: q.name, instrumentType: q.instrumentType }; continue; }
    // Some venues quote in minor units (GBp on LSE).
    const minor = cur === "GBP" && q.price > 1000 ? 100 : 1;
    const price = q.price / minor;
    if (!fxCache.has(cur)) {
      try {
        const rates = await fetchEcbRates(
          net, cur === "GBX" ? "GBP" : cur, "USD", Date.now() - 10 * DAY_MS, Date.now(),
        );
        fxCache.set(cur, rateOn(rates, Date.now()));
      } catch {
        fxCache.set(cur, null);
      }
    }
    const rate = fxCache.get(cur);
    if (rate) {
      out[symbol] = {
        price: price * rate,
        prevClose: q.prevClose !== undefined ? (q.prevClose / minor) * rate : undefined,
        name: q.name,
        instrumentType: q.instrumentType,
      };
    }
  }
  return rememberEquity(out);
}

/** Last fully closed daily candle per symbol — two bars each, fetched in parallel. */
/**
 * What each pair traded at a rolling twenty-four hours ago.
 *
 * A thin read of `fetchDailyStats`, which asks Binance for its own
 * rolling-window open rather than reconstructing one. The previous version
 * read 25 hourly klines per pair and took the oldest bar's close — hour-aligned,
 * so the window ran 24 to 25 hours, and 0.58 points adrift on ETHUSDT at 12:35
 * UTC on 2026-08-25.
 *
 * Crypto only, and that is not an oversight. Equities keep the previous
 * session close (`fetchEquityPricesUsd` carries the provider's own figure),
 * because a market that shuts has no price twenty-four hours ago: measured on
 * 2026-08-25 at 09:17 UTC, the nearest real AMD trade to "a day ago" was 62
 * hours old — the previous Friday — because the US session had not opened on
 * either day. A rolling window there would report three days and call it one.
 */
export async function fetchCrypto24hAgo(
  net: Net,
  symbols: string[],
  everything = false,
): Promise<Record<string, number>> {
  const stats = await fetchDailyStats(net, symbols, everything);
  return Object.fromEntries(Object.entries(stats).map(([pair, s]) => [pair, s.open24h]));
}

/**
 * USD per one unit of `currency` on a given date, or null when no rate can be
 * had. A stable answers 1 without asking anyone.
 *
 * One date, one currency — deliberately not the importer's shape. `transfer.ts`
 * fetches a range per currency across many rows, which is the right access
 * pattern there and the wrong one for a single manual entry. What the two share
 * is the classification in `@/core/currencies`, not the fetching: the rule for
 * *which* source answers must have one home, while *how much* is asked for at a
 * time is each caller's business.
 */
export async function usdRateOn(
  net: Net,
  currency: string,
  time: number,
): Promise<number | null> {
  const c = currency.toUpperCase();
  if (!needsRate(c)) return 1;

  const from = time - 5 * DAY_MS;
  const to = time + DAY_MS;

  // Binance first: it covers coin quotes, and for fiat it is the same series
  // the importer uses, so a hand entry and an import agree.
  try {
    const bars = await fetchKlinesRange(net, {
      symbol: pricingPair(c), interval: "1d", from, to,
    });
    const byDay = new Map(bars.map((b) => [b.t, b.c]));
    const hit = rateOn(byDay, time);
    if (hit !== null) return hit;
  } catch {
    // No Binance market for this currency; fall through to the ECB.
  }

  // EURUSDT only lists from late 2020, so an older fiat trade needs the ECB.
  if (FIAT.has(c)) {
    try {
      const ecb = await fetchEcbRates(net, c, "USD", from, to);
      return rateOn(ecb, time);
    } catch {
      // Unavailable; the caller stores the native figures and a zero price.
    }
  }
  return null;
}
