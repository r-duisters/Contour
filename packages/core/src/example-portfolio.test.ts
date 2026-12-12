import { describe, expect, it } from "vitest";
import { EXAMPLE_PORTFOLIO_NAME, exampleRows } from "./example-portfolio";

const rows = exampleRows();
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);

describe("the example portfolio's rows", () => {
  it("is the nine rows the plan tabulates", () => {
    expect(rows).toHaveLength(9);
  });

  it("is named so nobody mistakes it for their own", () => {
    expect(EXAMPLE_PORTFOLIO_NAME).toBe("Example portfolio");
  });

  it("is in ascending date order, so the history chart has a shape", () => {
    const times = rows.map((r) => r.time);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("dates every row to a real day", () => {
    expect(rows.map((r) => r.time)).toEqual([
      at("2024-05-15"), at("2024-05-15"), at("2024-05-15"),
      at("2024-11-15"), at("2024-11-15"),
      at("2025-03-14"), at("2025-03-14"),
      at("2025-09-15"),
      at("2025-09-22"),
    ]);
  });

  /**
   * A fee nobody chose is a number the demo has to explain. Zero throughout.
   */
  it("charges no fees", () => {
    expect(rows.every((r) => r.fee === 0)).toBe(true);
  });

  it("prices the two Amsterdam listings in euros", () => {
    const eur = rows.filter((r) => r.nativeCurrency === "EUR");
    expect(eur.map((r) => r.symbol)).toEqual(["ASML.AS", "SHELL.AS", "EUR"]);
  });

  it("carries the real closes, unrounded and untidied", () => {
    const priceOf = (symbol: string, side: string) =>
      rows.find((r) => r.symbol === symbol && r.side === side)?.nativePrice;
    expect(priceOf("BTC", "buy")).toBe(66274);
    expect(priceOf("AAPL", "buy")).toBe(187.43);
    expect(priceOf("NVDA", "buy")).toBe(91.36);
    expect(priceOf("ASML.AS", "buy")).toBe(635);
    expect(priceOf("SHELL.AS", "buy")).toBe(31.06);
    expect(priceOf("ETH", "buy")).toBe(2006);
    expect(priceOf("MSFT", "buy")).toBe(378.77);
    expect(priceOf("NVDA", "sell")).toBe(177.75);
  });

  /**
   * The partial sell is what gives Insights a realised figure *and* leaves a
   * live position, so both halves of that screen have something to draw. A
   * full exit would empty one of them.
   */
  it("sells part of one position and keeps the rest", () => {
    const sells = rows.filter((r) => r.side === "sell");
    expect(sells).toHaveLength(1);
    const sold = sells[0]!;
    const bought = rows.find((r) => r.symbol === sold.symbol && r.side === "buy")!;
    expect(sold.symbol).toBe("NVDA");
    expect(sold.quantity).toBeLessThan(bought.quantity);
  });

  /**
   * A dividend is a cash row attributed to the security that paid it, and it
   * must never touch that security's position — the one mistake in this area
   * worth guarding against, because both rows name the same company.
   */
  it("pays one dividend, attributed but not applied", () => {
    const income = rows.filter((r) => r.side === "income");
    expect(income).toHaveLength(1);
    expect(income[0]).toMatchObject({
      symbol: "EUR",
      assetType: "cash",
      nativeCurrency: "EUR",
      nativePrice: 1,
      sourceSymbol: "SHELL.AS",
    });
  });

  it("holds both kinds of asset, so the split is visible", () => {
    const kinds = new Set(rows.map((r) => r.assetType));
    expect(kinds).toEqual(new Set(["crypto", "equity", "cash"]));
  });

  /** NVIDIA replaced Anthropic, which is not a listed company. */
  it("names only assets that can actually be priced", () => {
    expect(new Set(rows.map((r) => r.symbol))).toEqual(
      new Set(["BTC", "ETH", "AAPL", "NVDA", "MSFT", "ASML.AS", "SHELL.AS", "EUR"]),
    );
  });
});
