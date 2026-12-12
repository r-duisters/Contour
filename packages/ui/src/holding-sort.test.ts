import { describe, expect, it } from "vitest";
import { compareHoldings, SORT_OPTIONS, type SortableHolding } from "./holding-sort";

/**
 * Issue #36. The holdings list draws each row's change over the selected
 * period; the control offered to sort by "gain %" and ordered by unrealised
 * gain on cost. Both are real figures and neither is wrong, but a column that
 * says one thing beside an order that follows another reads as broken: on the
 * sample portfolio NVIDIA's +49.6% sat below Microsoft's +6.0%.
 *
 * The figures below are the ones from the report, rounded to the row.
 */
const holding = (over: Partial<SortableHolding> & { symbol: string }): SortableHolding => ({
  quantity: 1,
  costBasis: 100,
  realizedPnl: 0,
  value: 100,
  unrealizedPnl: 0,
  ...over,
});

/** Microsoft and NVIDIA, where the two keys disagree. */
const MSFT = holding({ symbol: "MSFT", costBasis: 1000, unrealizedPnl: 60, value: 1060 });
const NVDA = holding({ symbol: "NVDA", costBasis: 988, unrealizedPnl: 33, realizedPnl: 698.3, value: 1021 });
const CHANGES = { MSFT: 6.0, NVDA: 49.6 };

describe("compareHoldings", () => {
  it("orders by the percentage the rows display", () => {
    const order = [MSFT, NVDA].sort(compareHoldings("change", CHANGES)).map((h) => h.symbol);
    expect(order).toEqual(["NVDA", "MSFT"]);
  });

  it("orders unrealised % by gain on cost, which is a different order", () => {
    // The pin on the whole issue: these two keys rank the same two holdings
    // the opposite way round. That is why one of them cannot be called "gain
    // %" while the other is on screen.
    const order = [NVDA, MSFT].sort(compareHoldings("pnlPct", CHANGES)).map((h) => h.symbol);
    expect(order).toEqual(["MSFT", "NVDA"]);
  });

  it("puts a holding with no period figure last", () => {
    // An asset held for less than the window has no change to compare, and
    // guessing zero for it would rank it above everything that fell.
    const order = [holding({ symbol: "NEW" }), MSFT]
      .sort(compareHoldings("change", CHANGES)).map((h) => h.symbol);
    expect(order).toEqual(["MSFT", "NEW"]);
  });

  it("puts an unpriced holding last rather than first", () => {
    const unpriced = holding({ symbol: "XYZ", value: null, unrealizedPnl: null });
    expect([unpriced, MSFT].sort(compareHoldings("value", CHANGES)).map((h) => h.symbol))
      .toEqual(["MSFT", "XYZ"]);
    expect([unpriced, MSFT].sort(compareHoldings("pnl", CHANGES)).map((h) => h.symbol))
      .toEqual(["MSFT", "XYZ"]);
  });

  it("still orders the keys it always did", () => {
    expect([MSFT, NVDA].sort(compareHoldings("realized", CHANGES)).map((h) => h.symbol))
      .toEqual(["NVDA", "MSFT"]);
    expect([NVDA, MSFT].sort(compareHoldings("symbol", CHANGES)).map((h) => h.symbol))
      .toEqual(["MSFT", "NVDA"]);
  });
});

describe("SORT_OPTIONS", () => {
  it("does not offer a figure called gain", () => {
    // The label is the whole fix for the mismatch: nothing on this list claims
    // to order a column the screen does not draw.
    expect(SORT_OPTIONS.some((o) => /gain/i.test(o.label))).toBe(false);
  });

  it("names the unrealised key for what it sorts on", () => {
    expect(SORT_OPTIONS.find((o) => o.key === "pnlPct")!.label).toBe("unrealised %");
  });

  it("offers the keys in the order the list is read", () => {
    // Value first because that is the default, then the two percentages a row
    // can show, then the money, then the two that are not about performance.
    expect(SORT_OPTIONS.map((o) => o.key)).toEqual(
      ["value", "change", "pnlPct", "pnl", "realized", "quantity", "symbol"],
    );
  });
});
