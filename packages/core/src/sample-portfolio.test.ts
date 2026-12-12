import { describe, expect, it } from "vitest";
import { parseDeltaCsv } from "./delta-csv";
import { SAMPLE_PORTFOLIO_CSV } from "./sample-portfolio";

/**
 * The sample ledger exists so somebody can see the app work without handing it
 * their real positions — a tester, or anyone deciding whether this is worth
 * installing. So the thing worth pinning is not its contents but that it
 * *imports cleanly*: a sample that half-parses would demonstrate the importer
 * failing, which is the opposite of the point.
 */
describe("the sample portfolio", () => {
  const parsed = parseDeltaCsv(SAMPLE_PORTFOLIO_CSV);

  it("imports with nothing skipped and nothing to warn about", () => {
    expect(parsed.skipped).toEqual([]);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.rows.length).toBeGreaterThanOrEqual(8);
  });

  it("shows each kind of row the app can hold", () => {
    const sides = new Set(parsed.rows.map((r) => r.side));
    const types = new Set(parsed.rows.map((r) => r.assetType));
    // A buy and a sell, so there is realised as well as unrealised P&L; a
    // dividend, so income has something to attribute; an arrival, covered
    // below, because a staking reward is not a purchase.
    expect(sides).toContain("buy");
    expect(sides).toContain("sell");
    expect(sides).toContain("income");
    expect(sides).toContain("transfer_in");
    expect(types).toContain("crypto");
    expect(types).toContain("cash");
    // Not `equity`, and that is the parser rather than the sample: it reads an
    // exchange suffix (`SHELL.AS`) and nothing else, so a US listing with no
    // suffix stays crypto until `reclassifyNonCoins` reads the venue at import
    // time. Delta's own `Base type` column says STOCK and is not consulted —
    // issue #4. `sample-import.test.ts` asserts the classification that
    // actually reaches a ledger.
    expect(parsed.rows.map((r) => r.symbol)).toContain("AAPL");
  });

  it("lands the staking reward as an arrival that carries a cost basis", () => {
    // Delta calls it STAKING and the parser calls it a delivery, but what
    // reaches the ledger is a `transfer_in` with a price — that price is the
    // whole difference between a reward the app can value and one recorded at
    // nothing, which is the bug that once held 21% of a real position at zero
    // cost. A sample that arrived priceless would demonstrate exactly that.
    const arrival = parsed.rows.find((r) => r.side === "transfer_in" && r.assetType === "crypto");
    expect(arrival).toBeDefined();
    expect(arrival!.nativePrice).toBe(3250);
  });

  it("attributes the dividend to the security that paid it", () => {
    const income = parsed.rows.filter((r) => r.side === "income");
    expect(income.length).toBeGreaterThan(0);
    for (const row of income) {
      expect(row.assetType).toBe("cash");
      expect(row.sourceSymbol).toBeTruthy();
    }
  });

  it("quotes in USD and EUR, and in nothing else", () => {
    // Two currencies on purpose, and the second one costs something: a
    // non-USD quote has to be converted at the rate on the trade's own date,
    // which means Binance or the ECB. That is a real dependency and
    // `sample-import.test.ts` pins what happens when neither answers.
    //
    // It is worth the cost because a portfolio priced only in dollars cannot
    // demonstrate the thing `attribution.ts` exists for — splitting a gain
    // into what the asset did and what the exchange rate did. With no foreign
    // holding that screen has nothing to say.
    const used = new Set(parsed.rows.map((r) => r.nativeCurrency).filter(Boolean));
    expect(used).toEqual(new Set(["USD", "EUR"]));
  });

  it("holds two Euronext listings, classified by their own suffix", () => {
    // `SHELL.AS` and `ASML.AS` carry an exchange suffix, so `isSecurityTicker`
    // settles them here in the parser — a different path from the US listings,
    // which stay crypto until the service reads the venue. Both paths in one
    // file is deliberate: they are the two ways a share can be recognised and
    // only one of them works offline.
    const dutch = parsed.rows.filter((r) => r.symbol.endsWith(".AS"));
    expect(dutch.map((r) => r.symbol)).toContain("SHELL.AS");
    expect(dutch.map((r) => r.symbol)).toContain("ASML.AS");
    for (const row of dutch) expect(row.assetType).toBe("equity");
  });

  it("pays a dividend with tax withheld from it", () => {
    // A Dutch dividend arrives net: the withholding is kept in `fee` and the
    // cash side credits the difference. It is the one income shape that is not
    // simply "money appeared", and a sample without it leaves the importer's
    // hardest cash row unexercised.
    const withheld = parsed.rows.find((r) => r.side === "income" && r.nativeCurrency === "EUR");
    expect(withheld).toBeDefined();
    // The three euro figures, each in its own place: the gross amount, the
    // withholding as typed, and the withholding queued for the same rate the
    // amount gets. `fee` is the converted one and is filled in at import.
    expect(withheld!.quantity).toBe(20);
    expect(withheld!.nativeFee).toBe(3);
    expect(withheld!.feeRaw).toEqual({ currency: "EUR", amount: 3 });
    expect(withheld!.fee).toBe(0);
    expect(withheld!.sourceSymbol).toBe("SHELL.AS");
  });

  it("holds assets rather than pricing pairs", () => {
    // `Transaction.symbol` is an asset — ETH, not ETHUSDT. A sample that got
    // this wrong would teach the wrong shape to every reader of it.
    for (const row of parsed.rows) {
      expect(row.symbol).not.toMatch(/USDT$/);
    }
  });

  it("is dated in the past, so there is a history to draw", () => {
    const now = Date.now();
    for (const row of parsed.rows) {
      expect(row.time).toBeLessThan(now);
      expect(Number.isFinite(row.time)).toBe(true);
    }
    // Spread over more than a year, or the insights screens have one point to
    // work with and the timeframe switcher nothing to switch between.
    const times = parsed.rows.map((r) => r.time);
    expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(365 * 86_400_000);
  });
});
