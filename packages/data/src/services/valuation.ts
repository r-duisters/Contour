import { assetName } from "@/core/asset-names";
import type { DisplayCurrency } from "@/core/currencies";
import { cached } from "@/core/cache";
import { cashBalances } from "@/core/cash";
import { toDisplayTxs, toUsdTxs } from "@/core/display-tx";
import {
  currencyEffect, portfolioCurrencyEffect,
  type CurrencyEffect, type PortfolioEffect,
} from "@/core/attribution";
import { currencyForTicker } from "@/core/equity";
import { rateOn } from "@/core/fx";
import {
  flowsByYear, incomeBySource, realisedByYear, tradeStats, type TradeStats,
} from "@/core/insights";
import { roundTrips, tripStats, type TripStats } from "@/core/round-trips";
import { computeHoldings, valueHoldings, type ValuedHolding } from "@/core/portfolio";
import { pricingPair } from "@/core/symbols";
import type { Net } from "../ports/net";
import type { Store, Transaction } from "../ports/store";
import { binanceRefusal, fetchKlinesRange, fetchPricesSafe, lastKnownPrice } from "../sources/binance";
import { makeEquitySource } from "../sources/equity";
import { fetchEcbRates } from "../sources/fx";
import { getPortfolio } from "./portfolios";
import {
  displayContext, displayContextAt, displayRate, displaySettings,
  fetchCrypto24hAgo, fetchEquityPricesUsd, lastKnownEquity, ledgerRates, rememberedName,
} from "./pricing";

const DAY_MS = 86_400_000;

export type DayChange = { abs: number; pct: number };

export type AssetRow = ValuedHolding & {
  assetType: "crypto" | "equity";
  name: string | null;
  dayChange: DayChange | null;
  /**
   * How much of this position's unrealised gain was the asset and how much was
   * the exchange rate. Null when the display currency is the dollar the rows
   * are stored in (nothing to attribute), when the rate history could not be
   * fetched, or when the position itself cannot carry the split — see
   * `packages/core/src/attribution.ts`.
   */
  fx: CurrencyEffect | null;
};

export type CashRow = {
  /**
   * A negative balance cannot be real money: it means the ledger records
   * withdrawals whose matching deposits are missing.
   */
  unreliable: boolean;
  symbol: string;
  name: string | null;
  assetType: "cash";
  quantity: number;
  avgCost: number;
  costBasis: number;
  realizedPnl: number;
  fees: number;
  /**
   * Always zero. Cash is money waiting, not money invested — and the ranking
   * that reads this field excludes cash anyway. Present so the row still
   * satisfies `Holding`.
   */
  invested: number;
  price: number;
  value: number;
  unrealizedPnl: number;
  dayChange: null;
};

export type Totals = {
  dayChange: { abs: number; pct: number; covered: number } | null;
  value: number;
  cash: number;
  invested: number;
  costBasis: number;
  unrealizedPnl: number;
  realizedPnl: number;
  fees: number;
  /** The same split as `AssetRow.fx`, summed over the positions that carry one. */
  fx: PortfolioEffect | null;
};

export type Valuation = {
  holdings: (AssetRow | CashRow)[];
  totals: Totals;
  currency: DisplayCurrency;
  /** Always 1: the figures above are already in `currency`. Kept for compatibility. */
  rate: number;
  /**
   * Present when holdings are unpriced because the price host refused this
   * network — a hotel or office IP Binance blocks (issue #23) — rather than
   * because an asset has no market. Optional, so an older cached response and
   * both builds degrade to drawing nothing; the screen turns it into one
   * amber sentence instead of letting missing prices read as missing assets.
   */
  priceFailure?: { status?: number };
  /**
   * When the prices above are not current: the moment the *oldest* of them was
   * fetched. Absent when every figure is fresh.
   *
   * Issue #33 — offline, every market-priced holding contributed zero and the
   * total silently became the cash sum. A holding is now valued from the last
   * quote seen for it, which makes the figure useful and makes saying so
   * mandatory: the screen draws "prices from <when>" whenever this is present.
   * The oldest rather than the newest, because one sentence covers the whole
   * screen and it must not claim more freshness than the worst row has.
   */
  pricesAsOf?: number;
};

/**
 * What a portfolio holds and what it is worth right now, in the display
 * currency.
 *
 * Everything is computed in that currency. Trades settled in it use the amount
 * actually paid; the rest convert from USD at the current rate. Re-converting a
 * 2017 EUR purchase through today's USD rate would misstate the cost basis,
 * which is what this avoids.
 *
 * The value series is deliberately not here: it needs full price history per
 * symbol and would otherwise hold the headline numbers hostage for seconds.
 * `series` fetches it separately.
 */
export async function valuation(store: Store, net: Net, id: string): Promise<Valuation> {
  const portfolio = await getPortfolio(store, id);
  // The local half of the display context. The rate half is a network request
  // and is asked for below, beside the prices rather than in front of them.
  const { currency, equityProvider, equityApiKey, privateCoinPrices } =
    await displaySettings(store);

  const assetRows = portfolio.transactions.filter((t) => t.assetType !== "cash");

  /*
   * The same positions costed in the currency they are stored in, and — the
   * reason it is computed here rather than after the rates arrive — the set of
   * symbols worth asking a price for.
   *
   * Nothing about *which* symbols are held, or how many units, depends on an
   * exchange rate: `toUsdTxs` and `toDisplayTxs` are both 1:1 maps that carry
   * `symbol`, `side`, `quantity` and `time` through untouched and differ only
   * in `price` and `fee`, and `computeHoldings`' quantity arithmetic reads
   * only quantities. Its closing filter can drop a row for a zero
   * `realizedPnl` or `fees`, which *are* rate-dependent — but only ever a row
   * whose quantity is already at zero, which `held` excludes anyway. So the
   * two agree on the held set exactly, and the price requests need not wait.
   */
  const usdHoldings = computeHoldings(toUsdTxs(assetRows));

  const equitySymbols = new Set(
    portfolio.transactions.filter((t) => t.assetType === "equity").map((t) => t.symbol),
  );
  const held = usdHoldings.filter((h) => h.quantity > 0).map((h) => h.symbol);
  const cryptoSymbols = held.filter((s) => !equitySymbols.has(s));
  const heldEquities = held.filter((s) => equitySymbols.has(s));

  // Asked for by pair, reported by asset: the store may hold either form while
  // the rename is pending, and Binance only knows the pair.
  const pairOf = new Map(cryptoSymbols.map((s) => [s, pricingPair(s)]));

  /*
   * Every crypto pair the ledger mentions, held or closed — deliberately a
   * superset of `pairOf`.
   *
   * `fetchDailyStats` caches by the exact set it was asked for, so two callers
   * wanting overlapping sets miss each other entirely (`binance.ts` says so in
   * as many words). `changes` asks for this set, so asking for the held subset
   * here meant the portfolio screen made the same request twice on every
   * refresh. Matching the sets makes the second one a cache hit, and the
   * closed pairs cost about 293 bytes each inside a request that was already
   * batched — no extra latency at all.
   */
  const dayStatPairs = [
    ...new Set(
      assetRows.filter((t) => !equitySymbols.has(t.symbol)).map((t) => pricingPair(t.symbol)),
    ),
  ];

  /*
   * One fan-out, not a queue.
   *
   * Only the first two of these feed anything below, and neither feeds the
   * other four: the rates *convert* prices that have already arrived. Run in
   * sequence — which is what this was — a phone paid two to four round trips
   * before Binance was asked anything, and the screen stayed blank for the sum
   * of every leg rather than the longest one.
   */
  const [
    { toDisplay, displayUsd },
    rates,
    cryptoPrices,
    equityPrices,
    cryptoDayAgo,
    cashHoldings,
  ] = await Promise.all([
    displayRate(net, currency),
    ledgerRates(net, currency, assetRows),
    // `privateCoinPrices` asks Binance for the whole board instead of for
    // these pairs, so the request names no portfolio. Off by default; see
    // `Settings.privateCoinPrices`. The equity call has no equivalent — Yahoo
    // publishes no endpoint that returns every share.
    fetchPricesSafe(net, [...pairOf.values()], privateCoinPrices),
    fetchEquityPricesUsd(net, heldEquities, equityProvider, equityApiKey),
    fetchCrypto24hAgo(net, dayStatPairs, privateCoinPrices),
    valueCash(net, portfolio.transactions, currency),
  ]);

  const txs = toDisplayTxs(assetRows, currency, toDisplay, rates);
  const holdings = computeHoldings(txs);

  // Dividing one cost basis by the other gives the rate each position was
  // acquired at, which is the only thing standing between "it went up 40%" and
  // "it went up 30% and the dollar did the rest".
  //
  // Only when `rates` is non-null: without dated rates the display cost was
  // struck at *today's* rate, which would make the acquisition rate today's
  // rate and the currency effect exactly zero — a confident wrong answer where
  // null is the true one.
  const usdCost = rates
    ? new Map(usdHoldings.map((h) => [h.symbol, h.costBasis]))
    : null;

  const prices: Record<string, number> = {};
  const prevCloses: Record<string, number> = {};
  for (const [symbol, pair] of pairOf) {
    const usd = cryptoPrices[pair];
    if (usd !== undefined) prices[symbol] = usd * toDisplay;
    const prev = cryptoDayAgo[pair];
    if (prev !== undefined) prevCloses[symbol] = prev * toDisplay;
  }
  for (const [sym, q] of Object.entries(equityPrices)) {
    prices[sym] = q.price * toDisplay;
    if (q.prevClose !== undefined) prevCloses[sym] = q.prevClose * toDisplay;
  }

  /*
   * Nothing answered for these, so fall back to the last quote seen (#33).
   *
   * A price that is merely old still values a portfolio; a price treated as
   * absent values it at zero, which is how the offline total became exactly
   * the cash sum. The fallback is display-only — `alert-pricing` deliberately
   * has none, because an alert must never fire on a figure this old.
   *
   * `prevCloses` is not filled from it. The day's change is a claim about
   * today, and a stale price cannot support one; `staleSymbols` drops it below
   * even where an hour-old daily-stats entry survived, which is why the bug
   * could show a confident "+0.11% today" beside prices that were not today's.
   */
  const staleSymbols = new Set<string>();
  let oldest: number | null = null;
  const note = (at: number) => { oldest = oldest === null ? at : Math.min(oldest, at); };
  for (const [symbol, pair] of pairOf) {
    if (prices[symbol] !== undefined) continue;
    const last = lastKnownPrice(pair);
    if (!last) continue;
    prices[symbol] = last.price * toDisplay;
    staleSymbols.add(symbol);
    note(last.at);
  }
  for (const sym of heldEquities) {
    if (prices[sym] !== undefined) continue;
    const last = lastKnownEquity(sym);
    if (!last) continue;
    prices[sym] = last.quote.price * toDisplay;
    staleSymbols.add(sym);
    note(last.at);
  }

  const valued: AssetRow[] = valueHoldings(holdings, prices).map((h) => {
    const prev = prevCloses[h.symbol];
    const dayChange = h.price !== null && prev !== undefined && prev > 0
      && !staleSymbols.has(h.symbol)
      ? { abs: (h.price - prev) * h.quantity, pct: ((h.price - prev) / prev) * 100 }
      : null;
    const assetType = equitySymbols.has(h.symbol) ? ("equity" as const) : ("crypto" as const);
    return {
      ...h,
      assetType,
      // A company name is static metadata that happens to arrive down a price
      // channel, so an unreachable host used to cost it: `Apple Inc.` became
      // `AAPL` (#33). `rememberedName` holds it for months, independently.
      name: assetName(
        h.symbol, assetType, equityPrices[h.symbol]?.name ?? rememberedName(h.symbol),
      ),
      // Carried for the allocation grouping only. Absent for crypto, and for
      // any equity provider that does not report it — those group as shares.
      instrumentType: equityPrices[h.symbol]?.instrumentType,
      dayChange,
      fx: usdCost
        ? currencyEffect(
            { value: h.value, costDisplay: h.costBasis, costUsd: usdCost.get(h.symbol) ?? 0 },
            toDisplay,
          )
        : null,
    };
  });

  // Day change covers only holdings with a comparison price; its base is their
  // value alone, so the percentage is not diluted by unpriced assets.
  //
  // The aggregate deliberately blends two bases: a rolling 24 hours for coins,
  // the previous session close for shares. They cannot be reconciled — a
  // market that shuts has no price a day ago — and no screen renders this
  // total today, so nothing currently labels it. Anything that starts to must
  // say which window it means, or say that it means both.
  /*
   * A failed USD/display rate leaves every other figure in USD, and the label
   * below follows it. Cash bypassed that rate entirely: `currentCashRates`
   * answers 1 for the display currency itself, without a request, so the euro
   * balance stayed in euros while the holdings beside it were dollars — and
   * the total added the two together under a label saying USD. A total in no
   * currency at all, which is worse than a total that is short.
   *
   * The row is still reported, because it is real money and names its own
   * currency; it is left out of the arithmetic, which is what `unreliable`
   * already means for a cash row here.
   */
  const cashRows = displayUsd > 0
    ? cashHoldings
    : cashHoldings.map((h) => (h.symbol === "USD" ? h : { ...h, unreliable: true }));

  const all = [...valued, ...cashRows];
  const withDay = valued.filter((h) => h.dayChange !== null && h.quantity > 0);
  const dayAbs = sum(withDay.map((h) => h.dayChange!.abs));
  const dayBase = sum(withDay.map((h) => (h.value ?? 0) - h.dayChange!.abs));

  const cashValue = sum(cashRows.filter((h) => !h.unreliable).map((h) => h.value));
  const totals: Totals = {
    dayChange: withDay.length > 0
      ? { abs: dayAbs, pct: dayBase > 0 ? (dayAbs / dayBase) * 100 : 0, covered: withDay.length }
      : null,
    // Cash counts towards what the portfolio is worth, never towards its P&L.
    value: sum(valued.map((h) => h.value ?? 0)) + cashValue,
    cash: cashValue,
    invested: sum(valued.map((h) => h.value ?? 0)),
    costBasis: sum(valued.filter((h) => h.quantity > 0).map((h) => h.costBasis)),
    unrealizedPnl: sum(valued.map((h) => h.unrealizedPnl ?? 0)),
    realizedPnl: sum(valued.map((h) => h.realizedPnl)),
    fees: sum(valued.map((h) => h.fees)),
    fx: usdCost
      ? portfolioCurrencyEffect(
          valued.map((h) => ({
            value: h.value,
            costDisplay: h.costBasis,
            costUsd: usdCost.get(h.symbol) ?? 0,
          })),
          toDisplay,
        )
      : null,
  };

  // Only blamed on the network when the network was in fact refused just now
  // *and* something is actually unpriced — a delisted coin on a healthy
  // network keeps reading as what it is.
  const refusal = valued.some((h) => h.quantity > 0 && h.value === null)
    ? binanceRefusal()
    : null;

  return {
    holdings: all,
    totals,
    // A failed rate lookup leaves the figures in USD, so the label has to follow.
    // `displayContext` keeps `currency` as the raw setting because it also
    // decides which stored trades count as natively priced; only the label the
    // caller sees is relabelled here.
    currency: displayUsd > 0 ? currency : "USD",
    rate: 1,
    ...(refusal ? { priceFailure: { status: refusal.status } } : {}),
    ...(oldest !== null ? { pricesAsOf: oldest } : {}),
  };
}

/**
 * Today's rate from each held currency into the display currency.
 *
 * Exported because the value series has to convert cash exactly as this does,
 * or the line will not end on the figure printed above it. A currency whose
 * rate cannot be fetched is absent from the map rather than assumed to be 1 —
 * leaving it out understates the total, where guessing would misstate it.
 *
 * Today's rate, deliberately, even for a balance held years ago: the whole
 * value series is already reported in today's currency terms, and giving cash
 * a per-day rate while the holdings keep one would make the two halves of a
 * single line disagree about what a euro is.
 */
export async function currentCashRates(
  net: Net,
  currencies: string[],
  currency: DisplayCurrency,
): Promise<Map<string, number>> {
  // At once, not one after another. Each currency's lookup is independent of
  // every other's, and awaiting inside the loop made a portfolio holding
  // euros, pounds and dollars wait three round trips to learn three numbers
  // that were always going to be asked for.
  const found = await Promise.all(
    currencies.map(async (cur): Promise<readonly [string, number] | null> => {
      if (cur === currency) return [cur, 1] as const;
      try {
        const window = await fetchEcbRates(net, cur, currency, Date.now() - 10 * DAY_MS, Date.now());
        const r = rateOn(window, Date.now());
        return r ? ([cur, r] as const) : null;
      } catch {
        // leave it out rather than guess
        return null;
      }
    }),
  );
  return new Map(found.filter((e): e is readonly [string, number] => e !== null));
}

/** Cash balances: deposits and withdrawals, less what trades spent. */
async function valueCash(
  net: Net,
  transactions: Transaction[],
  currency: DisplayCurrency,
): Promise<CashRow[]> {
  const balances = cashBalances(transactions);
  const cashRates = await currentCashRates(net, Object.keys(balances), currency);
  return Object.entries(balances)
    .filter(([cur]) => cashRates.has(cur))
    .map(([cur, amount]) => {
      const value = amount * cashRates.get(cur)!;
      // Report a negative balance, but never let it subtract from the
      // portfolio's worth.
      const unreliable = amount < 0;
      return {
        unreliable,
        symbol: cur,
        name: assetName(cur, "cash"),
        assetType: "cash" as const,
        quantity: amount,
        avgCost: 1,
        costBasis: value,
        realizedPnl: 0,
        invested: 0,
        fees: 0,
        price: cashRates.get(cur)!,
        value,
        unrealizedPnl: 0,
        dayChange: null,
      };
    });
}

export type SnapshotRow = {
  symbol: string;
  assetType: "crypto" | "equity" | "cash";
  quantity: number;
  price: number | null;
  value: number | null;
};

export type Snapshot = {
  date: string;
  currency: DisplayCurrency;
  rows: SnapshotRow[];
  total: number;
  /** Absent — not zero — when the portfolio held nothing on the date. */
  unpriced?: number;
};

/**
 * What the portfolio held, and what it was worth, on one date.
 *
 * Dutch box 3 is assessed on wealth held at the start of the year, so the
 * figure needed each January is a valuation at a past date, not today's — which
 * is why this uses `displayContextAt` rather than `displayContext`.
 */
export async function snapshot(
  store: Store,
  net: Net,
  id: string,
  date: string,
): Promise<Snapshot> {
  const at = Date.parse(`${date}T00:00:00Z`);
  // The route rejects this with a 400 before ever getting here; the guard is
  // for the device build, which has no route in front of it.
  if (!Number.isFinite(at)) throw new RangeError(`unparseable date: ${date}`);
  const day = Math.floor(at / DAY_MS) * DAY_MS;

  const portfolio = await getPortfolio(store, id);
  const { currency, toDisplay, equityProvider, equityApiKey } =
    await displayContextAt(store, net, at);

  // Everything as it stood on the date: later transactions do not exist yet.
  const upTo = portfolio.transactions.filter((t) => Number(t.time) <= at + DAY_MS);
  if (upTo.length === 0) return { date, currency, rows: [], total: 0 };

  const assetRows = upTo.filter((t) => t.assetType !== "cash");
  const txs = toDisplayTxs(assetRows, currency, toDisplay, await ledgerRates(net, currency, assetRows));
  const holdings = computeHoldings(txs).filter((h) => h.quantity > 1e-12);
  const equity = new Set(upTo.filter((t) => t.assetType === "equity").map((t) => t.symbol));

  const source = makeEquitySource(net, equityProvider, equityApiKey);
  const fxCache = new Map<string, Map<number, number>>();

  const priced: SnapshotRow[] = await Promise.all(holdings.map(async (h) => {
    let price: number | null = null;
    try {
      if (equity.has(h.symbol)) {
        const years = Math.max(1, Math.min(10, Math.ceil((Date.now() - at) / (365 * DAY_MS)) + 1));
        const rows = await cached(`snap-eq:${h.symbol}:${years}`, 3_600_000, async () =>
          source.history ? await source.history(h.symbol, `${years}y`, "1d") : [],
        );
        const before = rows.filter((r) => r.t <= at + DAY_MS);
        const native = before[before.length - 1]?.c ?? null;
        const cur = currencyForTicker(h.symbol);
        if (native !== null) {
          if (cur === currency) price = native;
          else {
            if (!fxCache.has(cur)) {
              fxCache.set(cur, await fetchEcbRates(net, cur, currency, at - 10 * DAY_MS, at + DAY_MS)
                .catch(() => new Map<number, number>()));
            }
            const rate = rateOn(fxCache.get(cur)!, at);
            price = rate === null ? null : native * rate;
          }
        }
      } else {
        const bars = await cached(`snap-cx:${h.symbol}:${day}`, 3_600_000, () =>
          fetchKlinesRange(net, { symbol: h.symbol, interval: "1d", from: at - 7 * DAY_MS, to: at + DAY_MS }),
        );
        const usd = bars[bars.length - 1]?.c ?? null;
        price = usd === null ? null : usd * toDisplay;
      }
    } catch {
      price = null;
    }
    return {
      symbol: h.symbol,
      assetType: equity.has(h.symbol) ? ("equity" as const) : ("crypto" as const),
      quantity: h.quantity,
      price,
      value: price === null ? null : h.quantity * price,
    };
  }));

  // Cash as it stood on the date, converted at that date's rate.
  const balances = cashBalances(upTo);
  const cashRows: SnapshotRow[] = [];
  for (const [cur, amount] of Object.entries(balances)) {
    let rate = 1;
    if (cur !== currency) {
      if (!fxCache.has(cur)) {
        fxCache.set(cur, await fetchEcbRates(net, cur, currency, at - 10 * DAY_MS, at + DAY_MS)
          .catch(() => new Map<number, number>()));
      }
      const r = rateOn(fxCache.get(cur)!, at);
      if (r === null) continue;
      rate = r;
    }
    cashRows.push({
      symbol: cur, assetType: "cash", quantity: amount, price: rate, value: amount * rate,
    });
  }

  const rows = [...priced, ...cashRows].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  return {
    date,
    currency,
    rows,
    total: rows.reduce((a, r) => a + (r.value ?? 0), 0),
    unpriced: rows.filter((r) => r.value === null).length,
  };
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}

export type Insights = {
  currency: DisplayCurrency;
  stats: TradeStats;
  /** Money in and out per year. Not profit — see `realisedByYear`. */
  byYear: { year: number; net: number }[];
  /** Profit actually taken per year, average-cost basis. */
  realisedByYear: { year: number; realised: number }[];
  /**
   * Closed trades, matched FIFO so each one has a holding period. Never
   * totalled — the app states one realised figure and it is the average-cost
   * one. See `packages/core/src/round-trips.ts`.
   */
  trips: TripStats;
  /** What each holding has paid out; a null symbol is income with no source. */
  income: { symbol: string | null; total: number }[];
};

/**
 * Statistics derived from the transaction log alone — no market data, so this
 * answers instantly while the valuation and series calls are still running.
 *
 * It lives beside `valuation` and `snapshot` rather than in `portfolios.ts`
 * because it is the same kind of thing they are: one portfolio's figures,
 * already converted into the display currency. `portfolios.ts` is storage in,
 * storage out, and this needs a `Net` to price the currency.
 */
export async function insights(store: Store, net: Net, id: string): Promise<Insights> {
  const portfolio = await getPortfolio(store, id);
  const { currency, toDisplay, displayUsd } = await displayContext(store, net);

  // Moving euros between a bank and an exchange is not a trade, and counting
  // it as one inflated every figure here.
  const assetRows = portfolio.transactions.filter((t) => t.assetType !== "cash");
  const txs = toDisplayTxs(assetRows, currency, toDisplay, await ledgerRates(net, currency, assetRows));

  // The cash filter above stays: moving euros between a bank and an exchange
  // is not a trade, and counting it as one inflated every figure below. Income
  // is a cash row, so it is excluded by that filter and has to be converted
  // separately — the one question here that is *about* cash.
  const incomeRows = portfolio.transactions.filter((t) => t.side === "income");
  const incomeTxs = toDisplayTxs(
    incomeRows, currency, toDisplay, await ledgerRates(net, currency, incomeRows),
  );

  return {
    // Same relabelling as `valuation`: a failed EUR lookup leaves the figures
    // in USD, so the label has to follow. `displayContext` keeps `currency`
    // raw because it also decides which stored trades count as natively
    // priced.
    currency: displayUsd > 0 ? currency : "USD",
    stats: tradeStats(txs),
    byYear: flowsByYear(txs),
    realisedByYear: realisedByYear(txs),
    trips: tripStats(roundTrips(txs)),
    income: incomeBySource(incomeTxs),
  };
}
