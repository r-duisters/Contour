import { describe, expect, it } from "vitest";
import { allocation, concentration, contributions, flowsByYear, tradeStats, realisedByYear, incomeBySource } from "./insights";
import type { Tx, ValuedHolding } from "./portfolio";

const DAY = 86_400_000;

function tx(partial: Partial<Tx> & Pick<Tx, "side" | "quantity" | "price">): Tx {
  return { symbol: "BTCUSDT", fee: 0, time: Date.UTC(2024, 0, 1), ...partial };
}

function holding(partial: Partial<ValuedHolding> & { symbol: string }): ValuedHolding {
  return {
    quantity: 1, avgCost: 0, costBasis: 0, realizedPnl: 0, fees: 0, invested: 0,
    price: null, value: null, unrealizedPnl: null, ...partial,
  };
}

describe("tradeStats", () => {
  it("counts sides and totals bought, sold and paid in fees", () => {
    const s = tradeStats([
      tx({ side: "buy", quantity: 1, price: 100, fee: 2 }),
      tx({ side: "buy", quantity: 1, price: 300, fee: 4 }),
      tx({ side: "sell", quantity: 1, price: 150, fee: 1 }),
      tx({ side: "transfer_in", quantity: 1, price: 0 }),
    ]);
    expect([s.trades, s.buys, s.sells, s.transfers]).toEqual([4, 2, 1, 1]);
    expect(s.totalBought).toBe(400);
    expect(s.totalSold).toBe(150);
    expect(s.fees).toBe(7);
    expect(s.avgBuySize).toBe(200);
    expect(s.feeRatePct).toBeCloseTo(1.75);
  });

  it("reports the first and last trade and how many assets were touched", () => {
    const s = tradeStats([
      tx({ side: "buy", quantity: 1, price: 1, time: 5 * DAY }),
      tx({ symbol: "ETHUSDT", side: "buy", quantity: 1, price: 1, time: DAY }),
    ]);
    expect(s.firstTrade).toBe(DAY);
    expect(s.lastTrade).toBe(5 * DAY);
    expect(s.assetsTraded).toBe(2);
  });

  it("finds the busiest year", () => {
    const s = tradeStats([
      tx({ side: "buy", quantity: 1, price: 1, time: Date.UTC(2021, 5, 1) }),
      tx({ side: "buy", quantity: 1, price: 1, time: Date.UTC(2023, 5, 1) }),
      tx({ side: "buy", quantity: 1, price: 1, time: Date.UTC(2023, 8, 1) }),
    ]);
    expect(s.busiestYear).toEqual({ year: 2023, trades: 2 });
  });

  it("handles an empty ledger without dividing by zero", () => {
    const s = tradeStats([]);
    expect(s.trades).toBe(0);
    expect(s.feeRatePct).toBeNull();
    expect(s.avgBuySize).toBeNull();
    expect(s.busiestYear).toBeNull();
  });
});

describe("flowsByYear", () => {
  it("nets purchases against sales per year, oldest first", () => {
    const rows = flowsByYear([
      tx({ side: "buy", quantity: 1, price: 1000, fee: 10, time: Date.UTC(2022, 1, 1) }),
      tx({ side: "sell", quantity: 1, price: 400, time: Date.UTC(2022, 6, 1) }),
      tx({ side: "buy", quantity: 1, price: 500, time: Date.UTC(2021, 1, 1) }),
    ]);
    expect(rows).toEqual([
      { year: 2021, net: 500 },
      { year: 2022, net: 610 },
    ]);
  });
});

describe("concentration", () => {
  it("measures the largest position and the herfindahl index", () => {
    const c = concentration([
      holding({ symbol: "A", value: 600 }),
      holding({ symbol: "B", value: 300 }),
      holding({ symbol: "C", value: 100 }),
    ]);
    expect(c.topShare).toBeCloseTo(60);
    expect(c.top3Share).toBeCloseTo(100);
    expect(c.herfindahl).toBeCloseTo(0.46); // .36 + .09 + .01
    expect(c.pricedCount).toBe(3);
  });

  it("ignores unpriced holdings and reports nulls when nothing is valued", () => {
    const c = concentration([holding({ symbol: "DEAD", value: null })]);
    expect(c.topShare).toBeNull();
    expect(c.pricedCount).toBe(0);
  });
});

describe("contributions", () => {
  it("ranks holdings by realized plus unrealized profit", () => {
    const rows = contributions([
      holding({ symbol: "WIN", realizedPnl: 100, unrealizedPnl: 400, costBasis: 1000, invested: 1000 }),
      holding({ symbol: "LOSS", realizedPnl: 0, unrealizedPnl: -200, costBasis: 500, invested: 500 }),
    ]);
    expect(rows.map((r) => r.symbol)).toEqual(["WIN", "LOSS"]);
    expect(rows[0]!.total).toBe(500);
    // 500 made on 1,000 put in. This asserted 40 while `pct` was
    // `unrealized / costBasis` — the same holding, with its £100 of realised
    // profit left out of its own return.
    expect(rows[0]!.pct).toBeCloseTo(50);
    expect(rows[1]!.total).toBe(-200);
  });
});

describe("allocation", () => {
  const mixed = [
    { ...holding({ symbol: "BTCUSDT", value: 600 }), assetType: "crypto" as const },
    { ...holding({ symbol: "ETHUSDT", value: 200 }), assetType: "crypto" as const },
    { ...holding({ symbol: "ASML.AS", value: 100 }), assetType: "equity" as const, instrumentType: "EQUITY" },
    { ...holding({ symbol: "EUDF.DE", value: 60 }), assetType: "equity" as const, instrumentType: "ETF" },
    { ...holding({ symbol: "EUR", value: 40 }), assetType: "cash" as const },
  ];

  it("separates funds from shares using the provider's instrument type", () => {
    const rows = allocation(mixed);
    expect(rows.map((r) => r.label)).toEqual(["Crypto", "Stocks", "ETFs", "Cash"]);
    expect(rows.map((r) => r.value)).toEqual([800, 100, 60, 40]);
  });

  it("shares are of the whole portfolio, and add up to it", () => {
    const rows = allocation(mixed);
    expect(rows.map((r) => r.share)).toEqual([80, 10, 6, 4]);
    expect(rows.reduce((a, r) => a + r.share, 0)).toBeCloseTo(100);
  });

  // A provider that does not report the type must not invent a fund.
  it("treats an equity of unknown type as a share", () => {
    const rows = allocation([
      { ...holding({ symbol: "AMD", value: 1 }), assetType: "equity" as const },
      { ...holding({ symbol: "GME", value: 1 }), assetType: "equity" as const, instrumentType: null },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.label).toBe("Stocks");
  });

  it("carries each class's own positions, largest first, shared against the whole", () => {
    const crypto = allocation(mixed)[0]!;
    expect(crypto.positions.map((p) => p.symbol)).toEqual(["BTCUSDT", "ETHUSDT"]);
    // 600 of a 1000 portfolio, not 75% of its own class.
    expect(crypto.positions[0]!.share).toBe(60);
  });

  it("leaves out classes and positions with no value", () => {
    const rows = allocation([
      { ...holding({ symbol: "BTCUSDT", value: 100 }), assetType: "crypto" as const },
      { ...holding({ symbol: "SUBUSDT", value: null }), assetType: "crypto" as const },
      { ...holding({ symbol: "AMD", value: 0 }), assetType: "equity" as const },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.positions.map((p) => p.symbol)).toEqual(["BTCUSDT"]);
  });

  it("is empty rather than dividing by zero when nothing is priced", () => {
    expect(allocation([{ ...holding({ symbol: "SUBUSDT", value: null }), assetType: "crypto" as const }]))
      .toEqual([]);
  });
});

describe("realisedByYear", () => {
  const buy = (symbol: string, time: number, quantity: number, price: number) =>
    ({ symbol, side: "buy" as const, quantity, price, fee: 0, time });
  const sell = (symbol: string, time: number, quantity: number, price: number, fee = 0) =>
    ({ symbol, side: "sell" as const, quantity, price, fee, time });
  const Y = (y: number) => Date.UTC(y, 5, 1);

  it("reports the profit a sale actually made, in the year it was made", () => {
    const out = realisedByYear([buy("BTC", Y(2020), 1, 10_000), sell("BTC", Y(2021), 1, 30_000)]);
    expect(out).toEqual([{ year: 2021, realised: 20_000 }]);
  });

  it("says nothing about years that only bought", () => {
    // A year of accumulation realised nothing. Reporting it as zero would put
    // a row on screen that reads like a flat year rather than a quiet one.
    const out = realisedByYear([buy("BTC", Y(2020), 1, 10_000)]);
    expect(out).toEqual([]);
  });

  it("separates the years, oldest first", () => {
    const out = realisedByYear([
      buy("BTC", Y(2019), 2, 1_000),
      sell("BTC", Y(2020), 1, 3_000),
      sell("BTC", Y(2021), 1, 500),
    ]);
    expect(out).toEqual([
      { year: 2020, realised: 2_000 },
      { year: 2021, realised: -500 },
    ]);
  });

  it("adds every asset's sales into the same year", () => {
    const out = realisedByYear([
      buy("BTC", Y(2020), 1, 1_000), sell("BTC", Y(2021), 1, 1_500),
      buy("ETH", Y(2020), 1, 100), sell("ETH", Y(2021), 1, 400),
    ]);
    expect(out).toEqual([{ year: 2021, realised: 800 }]);
  });

  it("nets the sale's fee out of the profit", () => {
    const out = realisedByYear([buy("BTC", Y(2020), 1, 1_000), sell("BTC", Y(2021), 1, 2_000, 50)]);
    expect(out).toEqual([{ year: 2021, realised: 950 }]);
  });

  it("replays each asset separately, so one asset's average cost never touches another's", () => {
    // Two assets at wildly different prices. Pooling them would value the ETH
    // sale against a basis that includes bitcoin.
    const out = realisedByYear([
      buy("BTC", Y(2020), 1, 50_000),
      buy("ETH", Y(2020), 1, 1_000),
      sell("ETH", Y(2021), 1, 2_000),
    ]);
    expect(out).toEqual([{ year: 2021, realised: 1_000 }]);
  });

  it("realises nothing for a transfer out — moving coins is not a disposal", () => {
    const out = realisedByYear([
      buy("BTC", Y(2020), 1, 1_000),
      { symbol: "BTC", side: "transfer_out" as const, quantity: 1, price: 9_000, fee: 0, time: Y(2021) },
    ]);
    expect(out).toEqual([]);
  });

  it("is empty for an empty ledger", () => {
    expect(realisedByYear([])).toEqual([]);
  });
});

describe("contributions — the percentage survives a sale", () => {
  it("reports a return on a position that is entirely closed", () => {
    // Bought for 100, sold for 150. The old formula divided the unrealised
    // gain by a cost basis of zero and answered null — so eleven closed
    // positions carrying real profit ranked with no percentage at all.
    const [c] = contributions([holding({
      symbol: "BTC", quantity: 0, costBasis: 0, invested: 100,
      realizedPnl: 50, unrealizedPnl: 0,
    })]);
    expect(c!.pct).toBeCloseTo(50, 6);
  });

  it("counts both halves for a position that was partly sold", () => {
    // 100 in; half sold for a 50 gain; the rest is worth 70 over its basis.
    const [c] = contributions([holding({
      symbol: "ETH", quantity: 0.5, costBasis: 50, invested: 100,
      realizedPnl: 50, unrealizedPnl: 70,
    })]);
    // 120 made on 100 put in. The old formula said 140% — the remaining
    // stake's return — and ignored the sale that made half the money.
    expect(c!.pct).toBeCloseTo(120, 6);
  });

  it("still answers for an ordinary untouched position", () => {
    const [c] = contributions([holding({
      symbol: "ADA", quantity: 10, costBasis: 100, invested: 100, unrealizedPnl: 25,
    })]);
    expect(c!.pct).toBeCloseTo(25, 6);
  });

  it("declines rather than guessing when an open position has no price", () => {
    // unrealizedPnl null means the feed failed. Treating it as zero would
    // report a loss the position has not made.
    const [c] = contributions([holding({
      symbol: "XMR", quantity: 5, costBasis: 100, invested: 100, unrealizedPnl: null,
    })]);
    expect(c!.pct).toBeNull();
  });

  it("declines when nothing was ever put in", () => {
    const [c] = contributions([holding({ symbol: "FREE", quantity: 1, invested: 0, unrealizedPnl: 5 })]);
    expect(c!.pct).toBeNull();
  });
});

describe("incomeBySource", () => {
  it("groups income by the security that paid it", () => {
    const txs = [
      { symbol: "EUR", side: "income" as const, quantity: 120, price: 1, fee: 0,
        time: 1, sourceSymbol: "SHELL.AS" },
      { symbol: "EUR", side: "income" as const, quantity: 80, price: 1, fee: 0,
        time: 2, sourceSymbol: "SHELL.AS" },
      { symbol: "EUR", side: "income" as const, quantity: 4.5, price: 1, fee: 0,
        time: 3, sourceSymbol: null },
    ];
    expect(incomeBySource(txs)).toEqual([
      { symbol: "SHELL.AS", total: 200 },
      { symbol: null, total: 4.5 },
    ]);
  });

  it("totals the amount in the display currency, not the row's own", () => {
    /*
     * Issue #35, and the half of it that showed as a wrong number rather than
     * a blank. The sample's two dividends are 20 EUR and 3 USD; summed as
     * bare quantities they read as 23 of whatever the display currency is.
     * Here the euro one carries its rate, so the total is 25 dollars.
     */
    const txs = [
      { symbol: "EUR", side: "income" as const, quantity: 20, price: 1.1, fee: 0,
        time: 1, sourceSymbol: "SHELL.AS" },
      { symbol: "USD", side: "income" as const, quantity: 3, price: 1, fee: 0,
        time: 2, sourceSymbol: "AAPL" },
    ];
    const total = incomeBySource(txs).reduce((a, r) => a + r.total, 0);
    expect(total).toBeCloseTo(25, 10);
  });

  it("keeps unattributed income last however large it is", () => {
    // Bank interest has no source. It belongs at the bottom of a list about
    // which holdings pay, not at the top because it happens to be biggest.
    const txs = [
      { symbol: "EUR", side: "income" as const, quantity: 5, price: 1, fee: 0,
        time: 1, sourceSymbol: "SHELL.AS" },
      { symbol: "EUR", side: "income" as const, quantity: 900, price: 1, fee: 0,
        time: 2, sourceSymbol: null },
    ];
    expect(incomeBySource(txs).map((r) => r.symbol)).toEqual(["SHELL.AS", null]);
  });

  it("ignores everything that is not income", () => {
    const txs = [
      { symbol: "ETH", side: "buy" as const, quantity: 2, price: 100, fee: 0, time: 1 },
      { symbol: "EUR", side: "transfer_in" as const, quantity: 500, price: 0, fee: 0, time: 2 },
    ];
    expect(incomeBySource(txs)).toEqual([]);
  });
});
