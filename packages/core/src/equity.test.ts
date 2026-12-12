import { describe, expect, it } from "vitest";
import { DISPLAY_CURRENCIES } from "./currencies";
import { currencyForTicker, isEquityTicker } from "./equity";

/**
 * The guess the transaction form starts from. It is only a guess — see
 * `currencyForTicker` — but a wrong one silently stores a euro figure as a
 * dollar one, so the exchanges a person here actually holds are pinned.
 */
describe("currencyForTicker", () => {
  it("reads the euro exchanges, including the three that used to read as dollars", () => {
    expect(currencyForTicker("ASML.AS")).toBe("EUR");
    expect(currencyForTicker("SHELL.AS")).toBe("EUR");
    expect(currencyForTicker("SAP.DE")).toBe("EUR");
    expect(currencyForTicker("NOKIA.HE")).toBe("EUR");
    expect(currencyForTicker("RYA.IR")).toBe("EUR");
    expect(currencyForTicker("OPAP.AT")).toBe("EUR");
  });

  it("reads a suffix in either case", () => {
    expect(currencyForTicker("asml.as")).toBe("EUR");
  });

  it("answers USD for a bare ticker, which is the guess the form lets you change", () => {
    expect(currencyForTicker("AMD")).toBe("USD");
    expect(currencyForTicker("AAPL")).toBe("USD");
    // The case that cost Roy a wrong cost basis: a European holding typed
    // without its suffix is indistinguishable from a US one here.
    expect(currencyForTicker("ASML")).toBe("USD");
  });

  it("only ever names a currency the app can display", () => {
    // A currency with no display support has no rate either, so mapping one
    // would trade a wrong figure for an unconvertible one.
    const suffixes = [
      "AS", "PA", "DE", "F", "BR", "MI", "MC", "LS", "VI", "HE", "IR", "AT", "TL", "RG", "VS",
      "L", "SW", "ST", "OL", "CO", "IC", "WA", "PR", "BD", "RO", "IS",
      "TO", "SA", "MX", "AX", "NZ",
      "T", "HK", "SS", "SZ", "KS", "KQ", "SI", "NS", "BO", "JK", "KL", "BK", "TA", "JO",
    ];
    for (const suffix of suffixes) {
      expect(DISPLAY_CURRENCIES as readonly string[])
        .toContain(currencyForTicker(`TEST.${suffix}`));
    }
  });

  it("does not claim to know an exchange it has no entry for", () => {
    expect(currencyForTicker("2330.TW")).toBe("USD");
  });
});

describe("isEquityTicker", () => {
  it("needs a suffix, which is why the currency cannot be inferred without one", () => {
    expect(isEquityTicker("ASML.AS")).toBe(true);
    expect(isEquityTicker("AMD")).toBe(false);
  });
});
