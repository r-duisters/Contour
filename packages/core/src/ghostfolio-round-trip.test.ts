import { describe, expect, it } from "vitest";
import { ghostfolioCsv, type ExportTx } from "./export";
import { parseDeltaCsv } from "./delta-csv";

/**
 * Contour writes Ghostfolio's import columns and, until this suite existed,
 * could not read them back: `mapHeader` is built around Delta's vocabulary
 * (base/quote amount and currency) and matches none of `Symbol`, `Quantity`,
 * `UnitPrice` or `Currency`. The export was one-way by construction.
 *
 * The round trip is the test worth having rather than four header assertions,
 * because the trap here is not recognition, it is arithmetic: Ghostfolio's
 * `UnitPrice` is per unit and Delta's quote amount is a total, so an alias
 * that wires one to the other understates every cost basis by a factor of the
 * quantity. That is bug #35's shape — a number that imports cleanly and is
 * wrong — and only comparing the figures on both sides catches it.
 */
const DAY = 86_400_000;

function tx(partial: Partial<ExportTx> & Pick<ExportTx, "symbol" | "side">): ExportTx {
  return {
    assetType: "crypto", quantity: 1, price: 100, fee: 0, time: DAY,
    nativeCurrency: "USD", nativePrice: 100, note: null, ...partial,
  };
}

describe("a ledger survives the trip out to Ghostfolio and back", () => {
  it("keeps the quantity and the unit price of a buy", () => {
    const csv = ghostfolioCsv([tx({ symbol: "BTC", side: "buy", quantity: 0.5, price: 42_000 })], "USD");
    const { rows, skipped } = parseDeltaCsv(csv);

    expect(skipped).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ symbol: "BTC", side: "buy", quantity: 0.5, price: 42_000 });
  });

  it("does not multiply the unit price by the quantity, or divide by it", () => {
    // The whole point of the suite: 3 × 250 must come back as 3 and 250,
    // never as 3 and 750 (total read as unit) or 3 and 83.33 (unit read as total).
    const csv = ghostfolioCsv([tx({ symbol: "ETH", side: "buy", quantity: 3, price: 250 })], "USD");
    const { rows } = parseDeltaCsv(csv);

    expect(rows[0]?.quantity).toBe(3);
    expect(rows[0]?.price).toBe(250);
  });

  it("brings a sell back as a sell", () => {
    const csv = ghostfolioCsv([tx({ symbol: "SOL", side: "sell", quantity: 10, price: 20 })], "USD");
    const { rows } = parseDeltaCsv(csv);

    expect(rows[0]).toMatchObject({ symbol: "SOL", side: "sell", quantity: 10, price: 20 });
  });

  it("carries the fee across", () => {
    const csv = ghostfolioCsv([tx({ symbol: "BTC", side: "buy", quantity: 1, price: 100, fee: 1.25 })], "USD");
    const { rows } = parseDeltaCsv(csv);

    expect(rows[0]?.fee).toBe(1.25);
  });

  it("brings a dividend back as income attributed to the security that paid it", () => {
    // ghostfolioCsv collapses an income row: the security goes in Symbol, the
    // cash amount in UnitPrice, Quantity is 1. Every figure survives, so the
    // row is reconstructible even though the shape is not Contour's.
    const csv = ghostfolioCsv([tx({
      symbol: "USD", assetType: "cash", side: "income",
      quantity: 50, price: 1, sourceSymbol: "AAPL",
    })], "USD");
    const { rows, skipped } = parseDeltaCsv(csv);

    expect(skipped).toEqual([]);
    expect(rows[0]).toMatchObject({
      side: "income", assetType: "cash", quantity: 50, sourceSymbol: "AAPL",
    });
  });
});
