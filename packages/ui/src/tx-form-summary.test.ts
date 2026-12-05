import { describe, expect, it } from "vitest";
import { derivedField, resolveTrade, summaryLines, type TradeInput } from "./tx-fields";

const input: TradeInput = {
  quantity: "", price: "40000", amount: "2499.95", fee: "36.95",
  feeIncluded: true, typed: ["price", "amount"],
};

describe("summaryLines", () => {
  it("spells out the cost of a buy: the trade, the fee, and what left the account", () => {
    const r = resolveTrade(input, "buy")!;
    const lines = summaryLines(r, "buy");
    expect(lines.map((l) => l.label)).toEqual(["Amount", "Fee", "Total cost"]);
    expect(lines[0].value).toBeCloseTo(2463, 2);
    expect(lines[1].value).toBe(36.95);
    expect(lines[2].value).toBeCloseTo(2499.95, 2);
  });

  it("calls it proceeds for a sell", () => {
    const r = resolveTrade({ ...input, typed: ["quantity", "price"], quantity: "0.5", price: "40000", amount: "" }, "sell")!;
    const lines = summaryLines(r, "sell");
    expect(lines.map((l) => l.label)).toEqual(["Amount", "Fee", "Total proceeds"]);
    expect(lines[2].value).toBeCloseTo(20000 - 36.95, 6);
  });

  it("leaves the fee line out when there is none", () => {
    const r = resolveTrade({ ...input, fee: "", feeIncluded: false }, "buy")!;
    expect(summaryLines(r, "buy").map((l) => l.label)).toEqual(["Amount", "Total cost"]);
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
