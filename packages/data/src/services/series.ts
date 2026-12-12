import { cached, peek, put } from "@/core/cache";
import { toDisplayTxs } from "@/core/display-tx";
import { cashBalancesOver } from "@/core/cash";
import { currencyForTicker } from "@/core/equity";
import { rateOn } from "@/core/fx";
import {
  flowsByBar, indexSeries, moneyWeightedReturn, simulateFlowsInto, timeWeightedSeries,
  type ReturnPoint,
} from "@/core/performance";
import { portfolioValueSeries } from "@/core/portfolio";
import type { RangeKey } from "@/core/ranges";
import type { Bar } from "@/core/types";
import type { Net } from "../ports/net";
import type { Store, Transaction, PortfolioWithTransactions } from "../ports/store";
import { pricingPair } from "@/core/symbols";
import { fetchKlines, fetchKlinesRange, fetchDailyStats } from "../sources/binance";
import { makeEquitySource } from "../sources/equity";
import { fetchEcbRates } from "../sources/fx";
import { getPortfolio } from "./portfolios";
import { displayContext, fetchEquityPricesUsd, ledgerRates } from "./pricing";
import { currentCashRates } from "./valuation";
import type { DisplayCurrency } from "@/core/currencies";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/**
 * The four endpoints that build a time window and walk it.
 *
 * ## What the three copies of the windowing helper actually agreed on
 *
 * `series` had `rangeWindow`, `changes` had `windowStart`, `history` had
 * `window_`. For the seven fixed keys — `1d` through `5y` — all three computed
 * the *same* boundary, to the millisecond. `all` is where they part: `series`
 * and `changes` anchor it to the portfolio's first transaction, while `history`
 * has no portfolio to anchor to and returns 0, meaning "everything the source
 * will give". That is the one parameter `windowStart` below takes, so the
 * agreement is shared and the disagreement is named at each call site rather
 * than reconciled into something neither endpoint did.
 *
 * The *granularity* decision is a genuine three-way disagreement and stays
 * three functions: `series` draws `1d` hourly and everything else daily,
 * `history` draws `1d` and `1w` hourly, and `changes` fetches hourly only for
 * `1d`. Folding those together would silently change at least two endpoints'
 * output. `yahooRange` is a fourth mapping — the equity provider's own
 * vocabulary — and is unrelated to the other three.
 */
function windowStart(range: RangeKey, allFrom: number): number {
  const now = Date.now();
  switch (range) {
    case "4h": return now - 4 * HOUR_MS;
    case "12h": return now - 12 * HOUR_MS;
    case "1d": return now - DAY_MS;
    case "1w": return now - 7 * DAY_MS;
    case "1m": return now - 31 * DAY_MS;
    case "ytd": return Date.UTC(new Date(now).getUTCFullYear(), 0, 1);
    case "1y": return now - 365 * DAY_MS;
    case "2y": return now - 2 * 365 * DAY_MS;
    case "5y": return now - 5 * 365 * DAY_MS;
    default: return allFrom;
  }
}

export type SeriesPoint = { t: number; value: number };

/**
 * How a sub-day window is drawn, or null for the daily ranges.
 *
 * The bar width follows the window so every intraday chart lands at a similar
 * point count: 24-ish bars, the density `1d` has always had. `limit` is the
 * window's bars plus a couple of spares, matching the 26 the hourly fetch has
 * always asked for. `equityInterval` is Yahoo's vocabulary for the same width
 * — Yahoo is the only provider with a `history` at all, and it passes the
 * string through.
 */
function intraday(range: RangeKey): {
  barMs: number; interval: "15m" | "30m" | "1h"; limit: number; equityInterval: string;
} | null {
  switch (range) {
    case "4h": return { barMs: 900_000, interval: "15m", limit: 18, equityInterval: "15m" };
    case "12h": return { barMs: 1_800_000, interval: "30m", limit: 26, equityInterval: "30m" };
    case "1d": return { barMs: HOUR_MS, interval: "1h", limit: 26, equityInterval: "60m" };
    default: return null;
  }
}

/**
 * What a portfolio was worth over a window, with the two return measures.
 *
 * A portfolio holding nothing priceable answers with the thin shape: there is
 * no window to report, and inventing a zeroed `change`/`twr`/`mwr` would put
 * figures on a chart that has no points.
 */
/**
 * How long a computed series is reused.
 *
 * The bars underneath were already cached; what was not was the work of
 * turning them into a chart — rebuilding a close-lookup map per symbol and
 * walking every bar — which is per-symbol and was repaid on every request. On
 * the live ledger that is 0.02s for one symbol against 0.29s for thirty-six.
 *
 * Five minutes matches the price caches, so the last point stays as fresh as
 * the figure printed above the chart.
 */
const SERIES_TTL_MS = 300_000;

export type Series =
  | { series: SeriesPoint[]; currency: DisplayCurrency; range: RangeKey }
  | {
      series: SeriesPoint[];
      currency: DisplayCurrency;
      range: RangeKey;
      change: { abs: number; pct: number | null } | null;
      twr: { points: ReturnPoint[]; totalPct: number | null };
      mwr: { annualPct: number | null; investedNet: number; closing: number };
      windowFrom: number;
      barMs: number;
    };

/**
 * Portfolio value over time. Split out of `valuation` because it needs full
 * price history for every asset ever held — seconds of work that must not
 * delay the headline figures.
 */
export async function series(
  store: Store,
  net: Net,
  id: string,
  range: RangeKey,
): Promise<Series> {
  const portfolio = await getPortfolio(store, id);
  const ctx = await displayContext(store, net);
  // Both reads above are cheap and both feed the key, so they happen before
  // the cache rather than inside it: the answer depends on the display
  // currency, and on the ledger as it stands right now.
  return cached(
    `series:${id}:${range}:${ctx.currency}:${ledgerFingerprint(portfolio.transactions)}`,
    SERIES_TTL_MS,
    () => computeSeries(portfolio, ctx, net, range),
  );
}

/**
 * A cheap stand-in for "the ledger has not changed".
 *
 * `Portfolio.updatedAt` cannot do this job: it is Prisma's `@updatedAt` on the
 * portfolio row, and adding a transaction does not touch that row. Nor can a
 * count and a latest timestamp, because editing a price changes neither —
 * `Transaction` has no `updatedAt` of its own. So the fields that actually
 * move a line on the chart are folded in directly.
 *
 * A rolling 32-bit hash over a few hundred rows is tens of microseconds
 * against the ~300ms it guards, and a collision costs one stale chart for at
 * most the cache's lifetime.
 */
export function ledgerFingerprint(txs: readonly {
  id: string; quantity: number; price: number; fee: number; time: number;
  side: string; symbol: string; sourceSymbol?: string | null;
}[]): string {
  let h = txs.length;
  for (const t of txs) {
    // `id` alone would miss an edit; the rest are what the maths reads.
    const row = `${t.id}${t.symbol}${t.side}${t.quantity}${t.price}${t.fee}${t.time}${t.sourceSymbol ?? ""}`;
    for (let i = 0; i < row.length; i++) h = (Math.imul(h, 31) + row.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

async function computeSeries(
  portfolio: PortfolioWithTransactions,
  ctx: Awaited<ReturnType<typeof displayContext>>,
  net: Net,
  range: RangeKey,
): Promise<Series> {
  const { currency, toDisplay, displayUsd, equityProvider, equityApiKey } = ctx;
  // A failed EUR lookup leaves `toDisplay` at 1, so every figure below stays in
  // USD. The label has to follow, or the response reports dollars as euros.
  // `currency` itself stays the raw setting: it also decides which stored
  // trades count as natively priced. Same split as `valuation`.
  const label = displayUsd > 0 ? currency : "USD";

  // Cash is reported beside the portfolio, not inside it: it has no price
  // series, so counting deposits as money entering the invested pool would
  // charge the return for capital the chart never shows.
  const assetRows = portfolio.transactions.filter((t) => t.assetType !== "cash");
  const txs = toDisplayTxs(assetRows, currency, toDisplay, await ledgerRates(net, currency, assetRows));
  if (txs.length === 0) return { series: [], currency: label, range };

  const equitySymbols = new Set(
    portfolio.transactions.filter((t) => t.assetType === "equity").map((t) => t.symbol),
  );
  const firstTx = Math.min(...txs.map((t) => t.time));
  const windowFrom = windowStart(range, firstTx);
  const intra = intraday(range);
  const barMs = intra?.barMs ?? DAY_MS;
  // Prices must cover the window, but holdings must be reconstructed from the
  // very first transaction, so history always starts at firstTx for dailies.
  const from = barMs === DAY_MS ? firstTx : windowFrom;
  const symbols = [...new Set(txs.map((t) => t.symbol))];

  // Equity closes arrive in the venue's own currency; convert each day with
  // the ECB rate for that day so the history is not skewed by today's FX.
  const source = makeEquitySource(net, equityProvider, equityApiKey);
  const fxByCurrency = new Map<string, Map<number, number>>();
  for (const s of symbols) {
    if (!equitySymbols.has(s)) continue;
    const cur = currencyForTicker(s);
    if (cur === "USD" || fxByCurrency.has(cur)) continue;
    try {
      fxByCurrency.set(cur, await fetchEcbRates(net, cur, "USD", from, Date.now()));
    } catch {
      fxByCurrency.set(cur, new Map());
    }
  }

  const histories = await Promise.allSettled(
    symbols.map(async (s): Promise<Bar[]> => {
      if (!equitySymbols.has(s)) {
        // Binance prices the pair; the store may hold either form.
        const pair = pricingPair(s);
        return intra === null
          ? fetchKlinesRange(net, { symbol: pair, interval: "1d", from, to: Date.now() })
          : cached(`h1:${pair}:${intra.interval}:${Math.floor(Date.now() / 300_000)}`, 300_000, () =>
              fetchKlines(net, { symbol: pair, interval: intra.interval, limit: intra.limit }),
            );
      }
      const rows = await cached(
        `eqhist:${s}:${barMs}:${Math.floor(Date.now() / 3_600_000)}`,
        3_600_000,
        async () => (source.history
          ? await source.history(s, intra === null ? "10y" : "1d", intra === null ? "1d" : intra.equityInterval)
          : []),
      );
      const cur = currencyForTicker(s);
      const fx = fxByCurrency.get(cur);
      return rows.flatMap((r) => {
        const usd = cur === "USD" ? r.c : (() => {
          const rate = fx ? rateOn(fx, r.t) : null;
          return rate === null ? null : r.c * rate;
        })();
        if (usd === null) return [];
        // Snap to the bar grid so equity and crypto points line up.
        const slot = Math.floor(r.t / barMs) * barMs;
        return [{ t: slot, o: usd, h: usd, l: usd, c: usd, v: 0 }];
      });
    }),
  );

  const candles: Record<string, Bar[]> = {};
  histories.forEach((r, i) => {
    if (r.status === "fulfilled") candles[symbols[i]!] = r.value;
  });

  // Intraday: a market that is closed has no bars for the early part of the
  // window. Without a seed those holdings read as worthless until the open,
  // which would show up as a huge fake gain over the day.
  //
  // A market that has not opened *at all* today answers with no bars, and the
  // seeding below seeds from `bars[0]` — so there was nothing to seed from and
  // the holding contributed zero at every point of the window. Overnight in
  // Europe, with coins trading around the clock, that drew the crypto alone
  // under a total that counted the shares: reported from the device on
  // 2026-12-12 as a line 44% below the figure above it.
  //
  // The price comes from `fetchEquityPricesUsd`, which is what `valuation`
  // prices the total with. Same source, same ECB conversion, so the line ends
  // on the figure above it by construction rather than by coincidence — and
  // holding a shut market flat at its last close is not invented history: the
  // price genuinely did not move while the exchange was closed.
  if (barMs !== DAY_MS) {
    const shut = [...equitySymbols].filter((s) => (candles[s]?.length ?? 0) === 0);
    if (shut.length > 0) {
      const lastClose = await fetchEquityPricesUsd(net, shut, equityProvider, equityApiKey);
      const slot = Math.floor(windowFrom / barMs) * barMs;
      for (const s of shut) {
        const px = lastClose[s]?.price;
        if (px === undefined) continue;
        candles[s] = [{ t: slot, o: px, h: px, l: px, c: px, v: 0 }];
      }
    }
    for (const bars of Object.values(candles)) {
      const first = bars[0];
      if (first && first.t > windowFrom) {
        bars.unshift({ ...first, t: Math.floor(windowFrom / barMs) * barMs });
      }
    }
  }

  const assetPoints: SeriesPoint[] = portfolioValueSeries(txs, candles, barMs)
    .filter((p) => p.t >= windowFrom)
    .map((p) => ({ t: p.t, value: p.value * toDisplay }));

  // Cash rides on the drawn line and nowhere else.
  //
  // The line has to end where the figure printed above it sits — `BRAND.md`
  // requires it, and the two disagreed by the whole cash balance for as long
  // as this endpoint has existed. But the returns below must stay on the
  // holdings alone: TWR divides by a value whose flows it has been told
  // about, and those flows are the asset trades. Feeding it a series that
  // jumps on every deposit while withholding the deposit from `windowFlows`
  // would report funding the account as performance.
  // `label`, not `currency`: when the USD/display rate could not be fetched
  // the points above are dollars, and converting cash at the display
  // currency's own implicit rate of 1 would add euros to them — the figure
  // `valuation` now declines to add to its total for the same reason. Asking
  // for a rate into USD instead leaves an unobtainable one out, so the line
  // stays in one currency and still ends on the figure printed above it.
  const cash = await cashOver(net, portfolio.transactions, assetPoints.map((p) => p.t), label);
  const points: SeriesPoint[] = assetPoints.map((p, i) => ({
    t: p.t,
    value: p.value + (cash[i] ?? 0),
  }));

  // Baseline is the first point that actually holds something: the earliest
  // bars of an "all" window predate the first fill and are legitimately zero.
  const first = points.find((p) => p.value > 0)?.value ?? 0;
  const last = points[points.length - 1]?.value ?? 0;
  // Change over the window. Deposits inside it inflate this — it is portfolio
  // value movement, not a time-weighted return.
  // Over "all" the baseline is the first purchase, so a percentage would
  // report every later deposit as a gain. Report the absolute move only.
  const change = points.length >= 2 && first > 0
    ? {
        abs: last - first,
        pct: range === "all" ? null : ((last - first) / first) * 100,
      }
    : null;

  // Time-weighted return over the window: what one unit invested at the start
  // would have done, with deposits and withdrawals removed.
  const windowTxs = txs.filter((t) => t.time >= windowFrom);
  const windowFlows = flowsByBar(windowTxs, barMs);
  const twr = timeWeightedSeries(assetPoints, windowFlows);

  // Money-weighted return: annualised, and sensitive to when money went in.
  // The opening value counts as an investment made at the window's start.
  // Money-weighted return is measured on the holdings too, for the same reason
  // TWR is: its flow list is the asset trades, so its opening and closing
  // values must be of the same thing.
  const opening = assetPoints[0]?.value ?? 0;
  const closing = assetPoints[assetPoints.length - 1]?.value ?? 0;
  const closingAt = assetPoints[assetPoints.length - 1]?.t ?? Date.now();
  const cashFlows = [
    ...(opening > 0 ? [{ t: assetPoints[0]!.t, amount: opening }] : []),
    ...[...windowFlows.entries()]
      .filter(([t]) => t > (assetPoints[0]?.t ?? 0))
      .map(([t, amount]) => ({ t, amount })),
  ];
  const mwrPct = moneyWeightedReturn(cashFlows, closing, closingAt);
  const investedNet = cashFlows.reduce((a, f) => a + f.amount, 0);

  return {
    series: points,
    currency: label,
    range,
    change,
    twr: { points: twr.points, totalPct: twr.totalPct },
    mwr: { annualPct: mwrPct, investedNet, closing },
    windowFrom,
    barMs,
  };
}

export type Changes = { range: RangeKey; changes: Record<string, number> };

/**
 * Price change per held asset over the selected period, so a holding row can
 * say how the asset itself moved. This is the asset's price return, not the
 * position's — buying more mid-period does not flatter it.
 */
export async function changes(
  store: Store,
  net: Net,
  id: string,
  range: RangeKey,
): Promise<Changes> {
  const portfolio = await getPortfolio(store, id);
  if (portfolio.transactions.length === 0) return { range, changes: {} };

  // Every symbol the ledger mentions, cash included: a currency has no kline
  // and its lookup fails, which `allSettled` drops. Filtering cash out here
  // instead would be a behaviour change, not a tidy-up — a cash row whose
  // symbol is also a traded ticker would stop being asked about.
  const firstTx = Math.min(...portfolio.transactions.map((t) => t.time));
  const from = windowStart(range, firstTx);
  const equity = new Set(
    portfolio.transactions.filter((t) => t.assetType === "equity").map((t) => t.symbol),
  );
  const symbols = [...new Set(portfolio.transactions.map((t) => t.symbol))];

  const settings = await store.settings.get();
  const source = makeEquitySource(net, settings.equityProvider, settings.equityApiKey);
  const years = Math.max(1, Math.min(10, Math.ceil((Date.now() - from) / (365 * DAY_MS))));

  // A day's change for coins comes from one batched request against Binance's
  // own rolling window, for the same reason the header and the chart use it:
  // an hour-aligned basis measures 24 to 25 hours, and these percentages sit
  // beside the ones that do not. It is also one request for every holding
  // instead of one each.
  /*
   * The pairs this asks about are the ones `valuation` asks about, exactly.
   *
   * `fetchDailyStats` caches by the set it was handed, so a set that differs by
   * one symbol is a second request for overlapping data — and the portfolio
   * screen calls both services on every refresh. Two differences had to go:
   * `valuation` now asks for every crypto pair the ledger mentions rather than
   * only the held ones, and this drops the cash rows.
   *
   * Dropping cash is also the right answer on its own. `symbols` keeps cash
   * deliberately — see above, a currency that is also a traded ticker must
   * still be asked about — but a plain currency balance has no 24-hour crypto
   * return, and sending `EUR` through `pricingPair` asked Binance about
   * `EURUSDT` and then reported how the euro moved against the dollar as
   * though it were the row's own change.
   */
  const dayStatPairs = [
    ...new Set(
      portfolio.transactions
        .filter((t) => t.assetType !== "cash" && !equity.has(t.symbol))
        .map((t) => pricingPair(t.symbol)),
    ),
  ];
  const dayStats = range === "1d" ? await fetchDailyStats(net, dayStatPairs) : {};

  const results = await Promise.allSettled(
    symbols.map(async (symbol): Promise<[string, number] | null> => {
      if (range === "1d" && !equity.has(symbol)) {
        const stat = dayStats[pricingPair(symbol)];
        return stat ? [symbol, ((stat.last - stat.open24h) / stat.open24h) * 100] : null;
      }
      const closes = await cached(
        `chg:${symbol}:${range}:${Math.floor(Date.now() / 900_000)}`,
        900_000,
        async (): Promise<number[]> => {
          // The sub-day ranges draw a day's finest bars and cut the window
          // out; a share's day is Yahoo's "1d", however much of it the range
          // keeps.
          const intra = intraday(range);
          if (equity.has(symbol)) {
            if (!source.history) return [];
            const rows = await source.history(
              symbol,
              intra === null ? `${years}y` : "1d",
              intra === null ? "1d" : intra.equityInterval,
            );
            return rows.filter((r) => r.t >= from).map((r) => r.c);
          }
          // Crypto at "1d" never reaches here — it is answered above from the
          // batched rolling window.
          const pair = pricingPair(symbol);
          if (intra !== null) {
            const bars = await fetchKlines(net, {
              symbol: pair, interval: intra.interval, limit: intra.limit,
            });
            return bars.filter((b) => b.t >= from).map((b) => b.c);
          }
          const bars = await fetchKlinesRange(net, {
            symbol: pair, interval: "1d", from, to: Date.now(),
          });
          return bars.map((b) => b.c);
        },
      );
      const first = closes.find((c) => c > 0);
      const last = closes[closes.length - 1];
      if (first === undefined || last === undefined || first <= 0) return null;
      return [symbol, ((last - first) / first) * 100];
    }),
  );

  const out: Record<string, number> = {};
  for (const r of results) {
    if (r.status === "fulfilled" && r.value) out[r.value[0]] = r.value[1];
  }
  return { range, changes: out };
}

/** What a portfolio can be measured against. */
export const BENCHMARKS = {
  sp500: { label: "S&P 500", symbol: "^GSPC", kind: "equity" },
  aex: { label: "AEX", symbol: "^AEX", kind: "equity" },
  nasdaq: { label: "Nasdaq 100", symbol: "^NDX", kind: "equity" },
  world: { label: "MSCI World (IWDA)", symbol: "IWDA.AS", kind: "equity" },
  btc: { label: "Bitcoin", symbol: "BTCUSDT", kind: "crypto" },
  eth: { label: "Ethereum", symbol: "ETHUSDT", kind: "crypto" },
} as const;

export type BenchmarkKey = keyof typeof BENCHMARKS;

export type SameFlows = {
  finalValue: number;
  annualPct: number | null;
  series: SeriesPoint[];
};

export type Benchmark = {
  key: BenchmarkKey;
  label: string;
  points: ReturnPoint[];
  sameFlows?: SameFlows | null;
  /** Present only when the price feed failed; the caller draws nothing. */
  error?: string;
};

/**
 * A benchmark rebased to 100 at the start of the window, so it can be drawn
 * against a portfolio's time-weighted return index.
 *
 * It takes a window, not a range key: the caller is `series`' own answer, which
 * has already resolved the range into a `windowFrom` and a `barMs`. Handing it
 * a range key instead would have it re-derive a window from a clock that has
 * moved on since, and the two curves would no longer start on the same bar.
 */
export async function benchmark(
  store: Store,
  net: Net,
  opts: {
    key: BenchmarkKey;
    from: number;
    barMs?: number;
    /** When given, also simulate this portfolio's cash flows into the benchmark. */
    portfolioId?: string;
    /** Value already held when the window opened, treated as a day-one buy. */
    opening?: number;
  },
): Promise<Benchmark> {
  const { key, from, portfolioId, opening } = opts;
  const barMs = opts.barMs ?? DAY_MS;
  const bench = BENCHMARKS[key];

  try {
    const bars = await cached(
      `bench:${key}:${from}:${barMs}:${Math.floor(Date.now() / 900_000)}`,
      900_000,
      async () => {
        if (bench.kind === "crypto") {
          const raw = barMs === DAY_MS
            ? await fetchKlinesRange(net, { symbol: bench.symbol, interval: "1d", from, to: Date.now() })
            : await fetchKlines(net, { symbol: bench.symbol, interval: "1h", limit: 26 });
          return raw.map((b) => ({ t: Math.floor(b.t / barMs) * barMs, c: b.c }));
        }
        const settings = await store.settings.get();
        const source = makeEquitySource(net, settings.equityProvider, settings.equityApiKey);
        if (!source.history) return [];
        const years = Math.ceil((Date.now() - from) / (365 * DAY_MS));
        const range = barMs === DAY_MS ? `${Math.max(1, Math.min(10, years))}y` : "1d";
        const rows = await source.history(bench.symbol, range, barMs === DAY_MS ? "1d" : "60m");
        return rows
          .filter((r) => r.t >= from)
          .map((r) => ({ t: Math.floor(r.t / barMs) * barMs, c: r.c }));
      },
    );

    const sameFlows = portfolioId
      ? await simulateSameFlows(store, net, portfolioId, bars, from, barMs, opening ?? 0)
      : null;

    return { key, label: bench.label, points: indexSeries(bars), sameFlows };
  } catch (e) {
    return { key, label: bench.label, points: [], error: (e as Error).message };
  }
}

/**
 * Put the portfolio's own cash flows into the benchmark on the same days.
 * This is the fair long-horizon comparison: an index quote assumes a lump sum
 * on day one, which nobody actually did.
 */
async function simulateSameFlows(
  store: Store,
  net: Net,
  portfolioId: string,
  bars: { t: number; c: number }[],
  from: number,
  barMs: number,
  opening: number,
): Promise<SameFlows | null> {
  const portfolio = await store.portfolios.get(portfolioId);
  if (!portfolio || bars.length === 0) return null;

  const { currency, toDisplay } = await displayContext(store, net);
  // No relabel here, unlike `series` above: nothing in this response says what
  // currency its money figures are in. The caller draws them beside `series`
  // and takes the label from there, and a failed EUR lookup leaves both in
  // USD — so the two stay consistent. Adding a `currency` field would be a
  // new field on the wire, not the same fix.

  // Cash movements are not trades: buying euros is not investing them, and
  // counting a deposit as a benchmark purchase bought index units with money
  // that never left the bank.
  const benchRows = portfolio.transactions.filter((t) => t.assetType !== "cash" && t.time >= from);
  const txs = toDisplayTxs(benchRows, currency, toDisplay, await ledgerRates(net, currency, benchRows));

  const prices = new Map(bars.map((b) => [b.t, b.c]));
  const timeline = [...prices.keys()].sort((a, b) => a - b);
  if (timeline.length === 0) return null;

  // A window that opens mid-history starts with money already invested. Without
  // seeding it, the index is handed only the last year's deposits and compared
  // against a portfolio that had a decade's worth working for it.
  const flows = [
    ...(opening > 0 ? [{ t: timeline[0]!, amount: opening }] : []),
    ...[...flowsByBar(txs, barMs).entries()]
      .filter(([t]) => t > timeline[0]!)
      .map(([t, amount]) => ({ t, amount })),
  ];
  if (flows.length === 0) return null;
  const series = simulateFlowsInto(flows, prices, timeline);
  const finalValue = series[series.length - 1]?.value ?? 0;
  const annualPct = moneyWeightedReturn(flows, finalValue, timeline[timeline.length - 1] ?? Date.now());
  return { finalValue, annualPct, series };
}

/** Yahoo takes its own vocabulary for the same idea. */
function yahooRange(range: RangeKey): { range: string; interval: string } {
  switch (range) {
    case "4h": return { range: "1d", interval: "15m" };
    case "12h": return { range: "1d", interval: "30m" };
    case "1d": return { range: "1d", interval: "60m" };
    case "1w": return { range: "5d", interval: "60m" };
    case "1m": return { range: "1mo", interval: "1d" };
    case "ytd": return { range: "ytd", interval: "1d" };
    case "1y": return { range: "1y", interval: "1d" };
    case "2y": return { range: "2y", interval: "1d" };
    case "5y": return { range: "5y", interval: "1d" };
    default: return { range: "max", interval: "1wk" };
  }
}

export type History = {
  /** Closes in `currency`, converted from whatever the feed quoted. */
  bars: { t: number; c: number }[];
  range: RangeKey;
  /**
   * What `bars` are in. "USD" when a rate lookup failed, matching the
   * relabelling `series` already does — a figure whose currency could not be
   * established is reported as the dollars it is, never as the euros it is not.
   */
  currency: string;
  changePct: number | null;
  /**
   * The latest close in the asset's *own* quote currency — USDT for a coin,
   * the venue's currency for a share.
   *
   * The transaction form types a native price, so it cannot use `bars`: those
   * are in the display currency now, and offering "Use 2091" against a field
   * labelled USDT would be wrong by the exchange rate. Separate rather than
   * derived, because dividing back out by a rate is how a rounding error
   * becomes a stored price.
   */
  nativeClose: { value: number; currency: string } | null;
  /** Present only when the price feed failed. */
  error?: string;
};

/**
 * Price history for one holding over the chosen period.
 *
 * It takes a `Store` for one reason: which equity provider to ask is a
 * persisted setting. Nothing else here is read from disk, and no portfolio is
 * involved — a symbol is all it needs.
 */
/**
 * Every daily close from `from` to now, however many pages that takes.
 *
 * A year fits in one page; longer windows paginate, and `fetchKlinesRange`
 * walks them with a cursor. Split out so the widening cache above reads as one
 * decision rather than three.
 */
async function fetchDailyBars(
  net: Net, pair: string, from: number,
): Promise<{ t: number; c: number }[]> {
  if (Date.now() - from > 1000 * DAY_MS) {
    const raw = await fetchKlinesRange(net, {
      symbol: pair, interval: "1d", from, to: Date.now(),
    });
    return raw.map((b) => ({ t: b.t, c: b.c }));
  }
  const days = Math.ceil((Date.now() - from) / DAY_MS) + 1;
  const raw = await fetchKlines(net, {
    symbol: pair, interval: "1d", limit: Math.min(1000, days),
  });
  return raw.filter((b) => b.t >= from).map((b) => ({ t: b.t, c: b.c }));
}

export async function history(
  store: Store,
  net: Net,
  symbol: string,
  assetType: "crypto" | "equity",
  range: RangeKey,
): Promise<History> {
  try {
    const bars = await cached(
      `hist:${symbol}:${assetType}:${range}:${Math.floor(Date.now() / 900_000)}`,
      900_000,
      async (): Promise<{ t: number; c: number }[]> => {
        if (assetType === "equity") {
          const settings = await store.settings.get();
          const source = makeEquitySource(net, settings.equityProvider, settings.equityApiKey);
          if (!source.history) return [];
          const y = yahooRange(range);
          return source.history(symbol, y.range, y.interval);
        }

        // Crypto only: `pricingPair` cannot tell a coin from a ticker, and
        // would answer ASML.ASUSDT for an equity — a symbol that does not
        // exist, charting the holding as nothing.
        const pair = pricingPair(symbol);
        // "all" here means everything the source will give, not the portfolio's
        // first transaction: this endpoint knows nothing about a portfolio.
        const from = windowStart(range, 0);
        const intra = intraday(range);
        // Sub-day: the day's finest bars, cut to the window. 1d keeps its
        // rolling 25 hours unfiltered — the note under `changePct` below is
        // about exactly that window.
        if (intra !== null && range !== "1d") {
          const raw = await fetchKlines(net, { symbol: pair, interval: intra.interval, limit: intra.limit });
          return raw.filter((b) => b.t >= from).map((b) => ({ t: b.t, c: b.c }));
        }
        const hourly = range === "1d" || range === "1w";
        if (hourly) {
          const limit = range === "1d" ? 25 : 168;
          const raw = await fetchKlines(net, { symbol: pair, interval: "1h", limit });
          return raw.map((b) => ({ t: b.t, c: b.c }));
        }
        /*
         * Daily bars, and the widest window this pair has needed so far.
         *
         * Six of the eight ranges — 1m, ytd, 1y, 2y, 5y, all — are the same
         * daily bars from the same source and differ only in where they start,
         * so `all` contains every one of the others. They used to be six cache
         * keys and six fetches: moving 1M → 1Y → All cost three cold round
         * trips for data the first already held, and on a phone `all` alone is
         * four sequential requests and 107 KB.
         *
         * One entry per pair instead, widening as it is asked for more. A
         * narrower range is sliced out of it and costs nothing. This can never
         * be slower than fetching per range — the entry only exists because
         * some earlier range paid for it — and it is why the audit in #50
         * treats this as the change with no trade-off.
         */
        // No time bucket: the TTL is the freshness rule, and a bucket in the
        // key means a restart in the next quarter hour looks somewhere else.
        const widest = `histdaily:${pair}`;
        const held = peek<{ from: number; bars: { t: number; c: number }[] }>(widest);
        const wanted = from || Date.parse("2017-01-01");
        if (held && held.from <= wanted) {
          return held.bars.filter((b) => b.t >= from);
        }

        const bars = await fetchDailyBars(net, pair, wanted);
        put(widest, { from: wanted, bars }, 900_000);
        return bars.filter((b) => b.t >= from);
      },
    );

    // A day's percentage comes from Binance's own rolling window, not from the
    // bars. The oldest of 25 hourly bars closes at the top of the hour, so a
    // figure derived from it covers 24 to 25 hours depending on when it is
    // asked — 0.58 points adrift on ETHUSDT at 12:35 UTC on 2026-08-25. The
    // bars still draw the line; only the number moved.
    //
    // It matters that this is the same call the header reads: the two figures
    // sit inches apart on the asset page, and agreeing by coincidence is how
    // they came to disagree in the first place.
    /*
     * The bars arrive in whatever the feed quotes — USDT from Binance, the
     * venue's own currency from Yahoo — and this returned them untouched while
     * the screen formatted them with the display currency's symbol. Someone
     * reading in euros saw ETH at "€2,433" when the euro price was €2,091: the
     * dollar figure wearing a € sign, and off by exactly the exchange rate.
     * The tiles directly above the chart were converted, so the same asset
     * showed two different numbers a few pixels apart.
     *
     * Two legs, both borrowed from `series` rather than invented here, because
     * a second policy for the same question is how the two charts would come
     * to disagree: a share is brought to USD at the ECB rate *for each bar's
     * own day*, then the whole line is taken to the display currency at
     * today's rate. The second leg is a single rate on purpose — it is the
     * same choice the portfolio's value chart makes, and matching it matters
     * more than my preference.
     */
    const native = assetType === "equity" ? currencyForTicker(symbol) : "USDT";
    const nativeLast = bars.length > 0 ? bars[bars.length - 1]!.c : null;
    const nativeClose = nativeLast === null ? null : { value: nativeLast, currency: native };

    const ctx = await displayContext(store, net);
    const inUsd = await toUsdBars(net, bars, assetType === "equity" ? native : "USD");
    const shown = inUsd.map((b) => ({ t: b.t, c: b.c * ctx.toDisplay }));
    // `displayUsd === 0` is a failed rate lookup, which leaves `toDisplay` at
    // 1 — so the figures are still dollars and are labelled as such.
    const currency = ctx.displayUsd > 0 ? ctx.currency : "USD";

    if (range === "1d" && assetType === "crypto" && shown.length > 0) {
      const pair = pricingPair(symbol);
      const stat = (await fetchDailyStats(net, [pair]))[pair];
      if (stat) {
        return {
          bars: shown, range, currency, nativeClose,
          // A ratio, so the conversion cannot touch it.
          changePct: ((stat.last - stat.open24h) / stat.open24h) * 100,
        };
      }
    }

    const first = shown.find((b) => b.c > 0)?.c;
    const last = shown[shown.length - 1]?.c;
    const changePct = first && last ? ((last - first) / first) * 100 : null;
    return { bars: shown, range, currency, nativeClose, changePct };
  } catch (e) {
    return { bars: [], range, currency: "USD", nativeClose: null, changePct: null, error: (e as Error).message };
  }
}

/**
 * A line of closes brought to USD, each bar at the ECB rate for its own day.
 *
 * Today's rate applied to five years of history would restate every old price
 * at a rate nobody traded at. `series` converts equity closes exactly this way
 * for the portfolio chart; this is the same walk over one symbol.
 */
async function toUsdBars(
  net: Net,
  bars: { t: number; c: number }[],
  currency: string,
): Promise<{ t: number; c: number }[]> {
  if (currency === "USD" || currency === "USDT" || bars.length === 0) return bars;
  let fx: Map<number, number>;
  try {
    fx = await fetchEcbRates(net, currency, "USD", bars[0]!.t, Date.now());
  } catch {
    // No rates is not a reason to draw nothing: the line stays in its own
    // currency, and the label above says which. Wrong by a rate is worse than
    // absent, but absent is worse than honest.
    return bars;
  }
  return bars.flatMap((b) => {
    const rate = rateOn(fx, b.t);
    return rate === null ? [] : [{ t: b.t, c: b.c * rate }];
  });
}

/**
 * The portfolio's cash at each bar, in the display currency.
 *
 * Mirrors `valuation` exactly, and has to: the last point of the drawn line is
 * the figure printed above it, so any difference in how the two count cash
 * shows up as a chart that stops short of its own headline.
 *
 * That includes the awkward part. A currency whose balance is negative is left
 * out rather than allowed to subtract — `valuation` made that call, on the
 * grounds that an impossible balance should not reduce what the portfolio is
 * said to be worth. It hides a real problem, which is why `auditLedger` now
 * reports the same condition in plain words at import; but the chart's job is
 * to agree with the headline, not to disagree with it more accurately.
 */
async function cashOver(
  net: Net,
  transactions: Transaction[],
  times: number[],
  currency: DisplayCurrency,
): Promise<number[]> {
  if (times.length === 0) return [];
  const balances = cashBalancesOver(transactions, times);
  const currencies = [...new Set(balances.flatMap((b) => Object.keys(b)))];
  if (currencies.length === 0) return times.map(() => 0);

  const rates = await currentCashRates(net, currencies, currency);
  return balances.map((b) =>
    Object.entries(b).reduce((total, [cur, amount]) => {
      const rate = rates.get(cur);
      // Negative balances excluded, as above; an unpriced currency likewise.
      if (rate === undefined || amount <= 0) return total;
      return total + amount * rate;
    }, 0),
  );
}
