import { describe, expect, it } from "vitest";
import { TRADE_FIELDS, derivedField, resolveTrade, summaryLines, type TradeInput } from "./tx-fields";

const input: TradeInput = {
  quantity: "", price: "40000", amount: "2499.95", fee: "36.95",
  feeIncluded: true, typed: ["price", "amount"],
};

describe("summaryLines", () => {
  it("spells out the cost of a buy: the trade, the fee, and what left the account", () => {
    const r = resolveTrade(input, "buy")!;
    const lines = summaryLines(r, "buy");
    expect(lines.map((l) => l.label)).toEqual(["Trade value", "Fee", "Total cost"]);
    expect(lines[0].value).toBeCloseTo(2463, 2);
    expect(lines[1].value).toBe(36.95);
    expect(lines[2].value).toBeCloseTo(2499.95, 2);
  });

  it("calls it proceeds for a sell", () => {
    const r = resolveTrade({ ...input, typed: ["quantity", "price"], quantity: "0.5", price: "40000", amount: "" }, "sell")!;
    const lines = summaryLines(r, "sell");
    expect(lines.map((l) => l.label)).toEqual(["Trade value", "Fee", "Total proceeds"]);
    expect(lines[2].value).toBeCloseTo(20000 - 36.95, 6);
  });

  it("leaves the fee line out when there is none", () => {
    const r = resolveTrade({ ...input, fee: "", feeIncluded: false }, "buy")!;
    expect(summaryLines(r, "buy").map((l) => l.label)).toEqual(["Trade value", "Total cost"]);
  });
});

describe("derivedField", () => {
  it("is the field not among the last two typed, whatever the repeats", () => {
    expect(derivedField(["price", "amount"])).toBe("quantity");
    expect(derivedField(["quantity", "price", "quantity"])).toBe("amount");
  });
  it("is null until two different fields have been typed", () => {
    expect(derivedField([])).toBeNull();
    expect(derivedField(["price", "price"])).toBeNull();
  });
});

describe("the owner's trade", () => {
  it("keeps the unrounded trade value, not the truncated 2462.99", () => {
    // What the exchange reported: 0.06169212 BTC at 39924, 36.95 fee included.
    const r = resolveTrade({
      quantity: "0.06169212", price: "39924", amount: "", fee: "36.95",
      feeIncluded: true, typed: ["quantity", "price"],
    }, "buy")!;
    expect(r.derived).toBe("amount");
    expect(r.net).toBeCloseTo(2462.99619888, 8);
    expect(r.total).toBeCloseTo(2499.94619888, 8);
  });

  it("from the spent amount, the trade value is exactly amount minus fee", () => {
    const r = resolveTrade({
      quantity: "", price: "39924", amount: "2500", fee: "36.95",
      feeIncluded: true, typed: ["price", "amount"],
    }, "buy")!;
    expect(r.net).toBeCloseTo(2463.05, 8);
    expect(r.total).toBeCloseTo(2500, 8);
  });
});

describe("derivedField and resolveTrade", () => {
  it("name the same derived field for every pair", () => {
    const vals = { quantity: "0.5", price: "40000", amount: "20000" };
    for (const a of TRADE_FIELDS) for (const b of TRADE_FIELDS) {
      if (a === b) continue;
      const typed = [a, b];
      const r = resolveTrade({ ...vals, fee: "", feeIncluded: false, typed }, "buy")!;
      expect(r.derived).toBe(derivedField(typed));
    }
  });
});
