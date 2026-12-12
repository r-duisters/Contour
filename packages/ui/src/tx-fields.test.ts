import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TransactionDto } from "@/data/client/data-client";
import {
  derivedField, figurePatchFrom, priceCurrency, resolveTrade, toNewTx, txFieldsFrom,
  type TradeField, type TradeInput,
} from "./tx-fields";

describe("priceCurrency", () => {
  it("is the chosen quote for a coin", () => {
    expect(priceCurrency("ETH", "crypto", "EUR")).toBe("EUR");
  });

  it("guesses an equity's currency from its ticker when nothing was chosen", () => {
    expect(priceCurrency("ASML.AS", "equity", null)).toBe("EUR");
    expect(priceCurrency("AMD", "equity", null)).toBe("USD");
  });

  /**
   * This used to answer the venue's guess "whatever was chosen", on the
   * grounds that a listed security has no choice about the currency it trades
   * in. True of the security and false of this data: the venue is being
   * inferred from a string somebody typed, and a bare `ASML` is
   * indistinguishable from a US listing — so a euro figure was stored as a
   * dollar one, with the field read-only and no way to say otherwise. Roy's
   * decision, 2026-12-12: guess, and let it be adjusted.
   */
  it("prefers a currency that was actually chosen for an equity", () => {
    expect(priceCurrency("ASML", "equity", "EUR")).toBe("EUR");
    expect(priceCurrency("AMD", "equity", "GBP")).toBe("GBP");
  });

  it("still refuses a quote asset left over from a coin", () => {
    // USDT is a Binance quote, not a currency this app can display or
    // convert, so it cannot follow a switch from crypto to equity.
    expect(priceCurrency("ASML.AS", "equity", "USDT")).toBe("EUR");
    expect(priceCurrency("AMD", "equity", "USDT")).toBe("USD");
  });

  it("defaults a coin to USDT, which is what a price usually means", () => {
    expect(priceCurrency("ETH", "crypto", null)).toBe("USDT");
  });
});

describe("toNewTx", () => {
  const fields = {
    mode: "trade" as const, sourceSymbol: "",
    symbol: "eth", side: "buy" as const, quantity: "2", price: "2000",
    fee: "1.5", when: "2024-03-01T12:00", currency: "EUR",
  };

  it("carries the typed figure and the currency it was typed in", () => {
    const tx = toNewTx(fields)!;
    expect(tx).toMatchObject({
      symbol: "ETH", side: "buy", quantity: 2,
      nativeCurrency: "EUR", nativePrice: 2000, nativeFee: 1.5,
    });
  });

  it("does not convert — that is the service's job, on the trade's date", () => {
    // Two screens converting independently is how they come to disagree, and
    // a browser has no business knowing March's exchange rate.
    const tx = toNewTx(fields)!;
    expect(tx.price).toBe(2000);
    expect(tx.nativePrice).toBe(2000);
  });

  it("refuses a row that is not a transaction", () => {
    expect(toNewTx({ ...fields, quantity: "" })).toBeNull();
    expect(toNewTx({ ...fields, quantity: "0" })).toBeNull();
    expect(toNewTx({ ...fields, quantity: "-1" })).toBeNull();
    expect(toNewTx({ ...fields, price: "abc" })).toBeNull();
    expect(toNewTx({ ...fields, when: "" })).toBeNull();
  });

  it("treats an empty fee as zero, not as missing", () => {
    expect(toNewTx({ ...fields, fee: "" })!.fee).toBe(0);
  });
});

describe("cash and income", () => {
  it("builds a cash deposit from an amount and a currency", () => {
    const tx = toNewTx({
      mode: "cash", symbol: "EUR", side: "transfer_in", quantity: "500",
      price: "", fee: "", when: "2025-06-02T10:00", currency: "EUR", sourceSymbol: "",
    })!;
    expect(tx).toMatchObject({
      symbol: "EUR", assetType: "cash", side: "transfer_in", quantity: 500,
      price: 0, fee: 0, nativeCurrency: "EUR", nativePrice: 1, sourceSymbol: null,
    });
  });

  it("attributes income to its source security, uppercased", () => {
    const tx = toNewTx({
      mode: "cash", symbol: "EUR", side: "income", quantity: "120.50",
      price: "", fee: "", when: "2025-06-02T10:00", currency: "EUR",
      sourceSymbol: "shell.as",
    })!;
    expect(tx).toMatchObject({ side: "income", quantity: 120.5, sourceSymbol: "SHELL.AS" });
  });

  it("leaves the source null when none is given", () => {
    const tx = toNewTx({
      mode: "cash", symbol: "EUR", side: "income", quantity: "4.5",
      price: "", fee: "", when: "2025-06-02T10:00", currency: "EUR", sourceSymbol: "  ",
    })!;
    expect(tx!.sourceSymbol).toBeNull();
  });

  it("refuses a cash row with no currency, rather than inventing one", () => {
    expect(toNewTx({
      mode: "cash", symbol: "", side: "transfer_in", quantity: "500",
      price: "", fee: "", when: "2025-06-02T10:00", currency: null, sourceSymbol: "",
    })).toBeNull();
  });

  it("still builds a trade exactly as before", () => {
    // The regression guard: adding a mode must not change what the old one
    // produces.
    const before = toNewTx({
      mode: "trade", symbol: "ETH", side: "buy", quantity: "2", price: "2000",
      fee: "1", when: "2025-06-02T10:00", currency: "EUR", sourceSymbol: "",
    })!;
    expect(before).toMatchObject({
      symbol: "ETH", assetType: "crypto", price: 2000, nativePrice: 2000, sourceSymbol: null,
    });
  });
});

describe("resolveTrade", () => {
  const base: TradeInput = {
    quantity: "", price: "", amount: "", fee: "", feeIncluded: false,
    typed: ["quantity", "price", "amount"],
  };

  it("derives the quantity from an amount that includes the fee", () => {
    // 2500 paid, 50 of it fee: 2450 bought the coins, at 50000 each.
    const r = resolveTrade({ ...base, amount: "2500", price: "50000", fee: "50", feeIncluded: true }, "buy")!;
    expect(r.quantity).toBeCloseTo(0.049, 10);
    expect(r.net).toBeCloseTo(2450, 8);
    expect(r.total).toBeCloseTo(2500, 8);
    expect(r.amount).toBe(2500);
    expect(r.derived).toBe("quantity");
  });

  it("derives the quantity from an amount that excludes the fee", () => {
    const r = resolveTrade({ ...base, amount: "2500", price: "50000", fee: "50" }, "buy")!;
    expect(r.quantity).toBeCloseTo(0.05, 10);
    expect(r.net).toBeCloseTo(2500, 8);
    expect(r.total).toBeCloseTo(2550, 8);
  });

  it("derives the unit price from an amount and a quantity", () => {
    const r = resolveTrade({
      ...base, amount: "2500", quantity: "0.05", fee: "50", feeIncluded: true,
      typed: ["price", "amount", "quantity"],
    }, "buy")!;
    expect(r.price).toBeCloseTo(49000, 6);
    expect(r.derived).toBe("price");
  });

  it("derives the amount from a quantity and a price, fee included", () => {
    // Roy's trade: 0.06169212 x 39924 = 2462.99619888, plus 36.95 fee.
    const r = resolveTrade({
      ...base, quantity: "0.06169212", price: "39924", fee: "36.95", feeIncluded: true,
      typed: ["amount", "quantity", "price"],
    }, "buy")!;
    expect(r.net).toBeCloseTo(2462.99619888, 8);
    expect(r.amount).toBeCloseTo(2499.94619888, 8);
    expect(r.total).toBeCloseTo(2499.94619888, 8);
    expect(r.derived).toBe("amount");
  });

  it("adds the fee on top when the amount excludes it", () => {
    // The amount is what was typed; the total is what it cost.
    const r = resolveTrade({
      ...base, quantity: "0.06169212", price: "39924", fee: "36.95", feeIncluded: false,
      typed: ["amount", "quantity", "price"],
    }, "buy")!;
    expect(r.amount).toBeCloseTo(2462.99619888, 8);
    expect(r.total).toBeCloseTo(2499.94619888, 8);
  });

  it("subtracts a sell's fee from what it made", () => {
    const r = resolveTrade({
      ...base, quantity: "2", price: "1000", fee: "10", typed: ["amount", "quantity", "price"],
    }, "sell")!;
    expect(r.net).toBe(2000);
    expect(r.total).toBe(1990);
  });

  it("reads a sell's included amount as the proceeds after the fee", () => {
    const r = resolveTrade({
      ...base, amount: "1990", price: "1000", fee: "10", feeIncluded: true,
    }, "sell")!;
    expect(r.quantity).toBeCloseTo(2, 10);
    expect(r.total).toBeCloseTo(1990, 8);
  });

  it("makes the total equal the amount whenever the fee is included, buy or sell", () => {
    for (const side of ["buy", "sell"] as const) {
      for (const typed of [
        ["quantity", "price", "amount"], ["price", "amount", "quantity"], ["amount", "quantity", "price"],
      ] as TradeInput["typed"][]) {
        const r = resolveTrade({
          ...base, quantity: "2", price: "1000", amount: "2010", fee: "10", feeIncluded: true, typed,
        }, side)!;
        expect(r.total).toBeCloseTo(r.amount, 8);
      }
    }
  });

  it("resolves to nothing when the fee is larger than an amount that includes it", () => {
    expect(resolveTrade({ ...base, amount: "20", price: "39924", fee: "36.95", feeIncluded: true }, "buy")).toBeNull();
    // Equal leaves nothing to have bought anything with.
    expect(resolveTrade({ ...base, amount: "36.95", price: "39924", fee: "36.95", feeIncluded: true }, "buy")).toBeNull();
  });

  it("resolves to nothing on a zero or empty divisor", () => {
    expect(resolveTrade({ ...base, amount: "2500", price: "0" }, "buy")).toBeNull();
    expect(resolveTrade({
      ...base, amount: "2500", quantity: "0", typed: ["price", "amount", "quantity"],
    }, "buy")).toBeNull();
    expect(resolveTrade({ ...base, amount: "2500", price: "" }, "buy")).toBeNull();
  });

  it("resolves to nothing on non-numeric, negative or non-finite input", () => {
    expect(resolveTrade({ ...base, amount: "abc", price: "10" }, "buy")).toBeNull();
    expect(resolveTrade({ ...base, amount: "100", price: "-10" }, "buy")).toBeNull();
    expect(resolveTrade({ ...base, amount: "100", price: "10", fee: "-1" }, "buy")).toBeNull();
    expect(resolveTrade({ ...base, amount: "Infinity", price: "10" }, "buy")).toBeNull();
    expect(resolveTrade({ ...base, quantity: "1e999", price: "10", typed: ["amount", "quantity", "price"] }, "buy")).toBeNull();
  });

  it("derives the field edited longest ago", () => {
    // Same three values, three orders, three different derived fields.
    const v = { ...base, quantity: "1", price: "10", amount: "40" };
    const a = resolveTrade({ ...v, typed: ["quantity", "price", "amount"] }, "buy")!;
    expect(a.derived).toBe("quantity");
    expect(a.quantity).toBe(4);
    const b = resolveTrade({ ...v, typed: ["price", "amount", "quantity"] }, "buy")!;
    expect(b.derived).toBe("price");
    expect(b.price).toBe(40);
    const c = resolveTrade({ ...v, typed: ["amount", "quantity", "price"] }, "buy")!;
    expect(c.derived).toBe("amount");
    expect(c.amount).toBe(10);
  });

  it("counts a re-edited field from its latest edit, not its first", () => {
    // Quantity was typed first and again last, so price is the oldest edit.
    const v = { ...base, quantity: "1", price: "10", amount: "40" };
    const r = resolveTrade({ ...v, typed: ["quantity", "price", "amount", "quantity"] }, "buy")!;
    expect(r.derived).toBe("price");
    expect(r.quantity).toBe(1);
    expect(r.price).toBe(40);
    const r2 = resolveTrade({ ...v, typed: ["amount", "price", "amount", "price", "quantity"] }, "buy")!;
    expect(r2.derived).toBe("amount");
    expect(r2.amount).toBe(10);
    // The same field twice is one field, not two.
    expect(resolveTrade({ ...v, typed: ["price", "price"] }, "buy")).toBeNull();
  });

  it("resolves to nothing on a negative quantity or a non-positive amount", () => {
    expect(resolveTrade({ ...base, quantity: "-1", price: "10", typed: ["amount", "quantity", "price"] }, "buy")).toBeNull();
    expect(resolveTrade({ ...base, amount: "-100", price: "10" }, "buy")).toBeNull();
    expect(resolveTrade({ ...base, amount: "0", price: "10" }, "buy")).toBeNull();
  });

  it("resolves to nothing when a sell's fee swallows what it made", () => {
    const v = { ...base, quantity: "1", price: "10", feeIncluded: true, typed: ["amount", "quantity", "price"] as TradeInput["typed"] };
    expect(resolveTrade({ ...v, fee: "10" }, "sell")).toBeNull();
    expect(resolveTrade({ ...v, fee: "20" }, "sell")).toBeNull();
    expect(resolveTrade({ ...v, fee: "4" }, "sell")!.amount).toBe(6);
  });

  it("derives the missing one when only two have been typed", () => {
    const r = resolveTrade({ ...base, amount: "100", price: "10", typed: ["amount", "price"] }, "buy")!;
    expect(r.derived).toBe("quantity");
    expect(r.quantity).toBe(10);
    expect(resolveTrade({ ...base, amount: "100", typed: ["amount"] }, "buy")).toBeNull();
  });
});

describe("toNewTx with an amount", () => {
  const f = {
    mode: "trade" as const, sourceSymbol: "", symbol: "btc", side: "buy" as const,
    quantity: "", price: "50000", amount: "2500", fee: "50", feeIncluded: true,
    typed: ["quantity", "price", "amount"] as ("quantity" | "price" | "amount")[],
    when: "2024-03-01T12:00", currency: "EUR",
  };

  it("stores the quantity the summary showed", () => {
    const tx = toNewTx(f)!;
    const r = resolveTrade({ ...f, typed: f.typed }, "buy")!;
    expect(tx.quantity).toBe(r.quantity);
    expect(tx.quantity).toBeCloseTo(0.049, 10);
    expect(tx.nativePrice).toBe(50000);
    expect(tx.price).toBe(tx.nativePrice);
    expect(tx.fee).toBe(50);
    expect(tx.nativeFee).toBe(50);
  });

  it("stores the price it derived, still unconverted", () => {
    const tx = toNewTx({ ...f, price: "", quantity: "0.05", typed: ["price", "amount", "quantity"] })!;
    expect(tx.price).toBeCloseTo(49000, 6);
    expect(tx.nativePrice).toBe(tx.price);
  });

  it("is null when the amount cannot be resolved", () => {
    expect(toNewTx({ ...f, amount: "20" })).toBeNull();
  });

  it("honours a typed quantity and price when all three are filled and nothing says what was typed last", () => {
    // 3000 / 50000 would be 0.06; the quantity typed is 2. The two fields that
    // have always existed win, and the amount is ignored.
    const tx = toNewTx({ ...f, quantity: "2", price: "50000", amount: "3000", typed: undefined })!;
    expect(tx.quantity).toBe(2);
    expect(tx.price).toBe(50000);
  });

  it("takes quantity and price literally when the edit order names fewer than two fields", () => {
    // An edit form may initialise `typed` empty; a stored row must stay saveable.
    for (const typed of [[], ["amount"], ["amount", "amount"]] as ("quantity" | "price" | "amount")[][]) {
      const tx = toNewTx({ ...f, quantity: "2", price: "50000", amount: "3000", typed })!;
      expect(tx.quantity).toBe(2);
      expect(tx.price).toBe(50000);
    }
  });

  it("ignores an empty amount, so quantity and price are taken as typed", () => {
    const tx = toNewTx({ ...f, amount: "", quantity: "2", price: "2000" })!;
    expect(tx).toMatchObject({ quantity: 2, price: 2000 });
  });
});

describe("editing a stored row", () => {
  const W = "2026-12-05T14:10";
  // Deliberately inconsistent: USD price 2700 against nativePrice 40525.5 and
  // this quantity. A bug that reads `price` instead of `nativePrice` fails loudly
  // against it. Do not "fix" the numbers.
  const base: TransactionDto = {
    id: "t1", portfolioId: "p1", symbol: "BTC", assetType: "crypto", side: "buy",
    quantity: 0.06169212, price: 2700, fee: 2.7, time: Date.UTC(2026, 11, 5, 13, 10),
    note: null, nativeCurrency: "EUR", nativePrice: 40525.5, nativeFee: 2.5, sourceSymbol: null,
  };
  const eurBuy = base;
  const grant: TransactionDto = {
    ...base, id: "t2", symbol: "ETH", side: "transfer_in", quantity: 3,
    price: 0, fee: 0, nativePrice: 0, nativeFee: 0, nativeCurrency: null,
  };
  const dividend: TransactionDto = {
    ...base, id: "t3", symbol: "EUR", assetType: "cash", side: "income", quantity: 120,
    price: 0, fee: 0, nativeCurrency: "EUR", nativePrice: 1, nativeFee: 0, sourceSymbol: "ASML.AS",
  };
  const deposit: TransactionDto = { ...dividend, id: "t4", side: "transfer_in", sourceSymbol: null };

  it("seeds a buy so the amount is the derived field", () => {
    const f = txFieldsFrom(eurBuy, W);
    expect(f.typed).toEqual(["quantity", "price"]);
    expect(derivedField(f.typed!)).toBe("amount");
    expect(f.amount).toBeUndefined();
  });

  it("seeds a sell the same way", () => {
    expect(txFieldsFrom({ ...eurBuy, side: "sell" }, W).typed).toEqual(["quantity", "price"]);
  });

  it("round-trips a stored row untouched", () => {
    const f = txFieldsFrom(eurBuy, W);
    expect(figurePatchFrom(f, eurBuy)).toBeNull();
    expect(toNewTx(f)!.quantity).toBe(eurBuy.quantity);
    expect(toNewTx(f)!.nativePrice).toBe(eurBuy.nativePrice);
  });

  it("derives the quantity when only the amount is edited", () => {
    const f = { ...txFieldsFrom(eurBuy, W), amount: "2500", typed: ["quantity", "price", "amount"] as TradeField[] };
    expect(toNewTx(f)!.quantity).toBeCloseTo(2500 / eurBuy.nativePrice!, 8);
  });

  it("saves a corrected amount: editing only the amount yields a quantity patch, not null", () => {
    // The fat-fingered figure is the flow this feature exists for. Were `typed`
    // seeded empty, `amount` would be ignored and this would silently be null.
    const seeded = txFieldsFrom(eurBuy, W);
    const f = { ...seeded, amount: "2500", typed: [...seeded.typed!, "amount" as TradeField] };
    const patch = figurePatchFrom(f, eurBuy)!;
    expect(patch).not.toBeNull();
    expect(Object.keys(patch)).toEqual(["quantity"]);
    expect(patch.quantity).toBeCloseTo(2500 / eurBuy.nativePrice!, 8);
  });

  it("patches only what changed", () => {
    expect(figurePatchFrom({ ...txFieldsFrom(eurBuy, W), fee: "40" }, eurBuy)).toEqual({ nativeFee: 40 });
    expect(figurePatchFrom({ ...txFieldsFrom(eurBuy, W), price: "41000" }, eurBuy)).toEqual({ nativePrice: 41000 });
    expect(figurePatchFrom({ ...txFieldsFrom(eurBuy, W), quantity: "0.07" }, eurBuy)).toEqual({ quantity: 0.07 });
  });

  it("seeds a zero-price transfer_in on the literal path and keeps it saveable", () => {
    const f = txFieldsFrom(grant, W);
    expect(f.typed).toEqual([]);
    expect(toNewTx(f)).not.toBeNull();
    expect(figurePatchFrom(f, grant)).toBeNull();
  });

  it("seeds a non-trade side on the literal path", () => {
    expect(txFieldsFrom({ ...eurBuy, side: "transfer_out" }, W).typed).toEqual([]);
  });

  it("seeds a cash row in cash mode with the currency and no price", () => {
    const f = txFieldsFrom(deposit, W);
    expect(f).toMatchObject({ mode: "cash", currency: "EUR", price: "", typed: [] });
  });

  it("an income row's patch names the quantity and nothing else", () => {
    const f = { ...txFieldsFrom(dividend, W), quantity: "150" };
    const patch = figurePatchFrom(f, dividend)!;
    expect(patch).toEqual({ quantity: 150 });
    expect(figurePatchFrom(txFieldsFrom(dividend, W), dividend)).toBeNull();
  });

  it("seeds an income row with its source, so the form can show it", () => {
    expect(txFieldsFrom(dividend, W).sourceSymbol).toBe("ASML.AS");
  });

  it("is null when the form no longer describes a transaction", () => {
    expect(figurePatchFrom({ ...txFieldsFrom(eurBuy, W), quantity: "" }, eurBuy)).toBeNull();
  });

  it("rejects nothing it should carry: a patch never names an identity field", () => {
    const f = { ...txFieldsFrom(eurBuy, W), symbol: "ETH", side: "sell" as const, fee: "40" };
    expect(figurePatchFrom(f, eurBuy)).toEqual({ nativeFee: 40 });
  });

  it("an untouched row seeded at lower precision than stored yields no patch", () => {
    const precise = { ...eurBuy, quantity: 0.123456789123, nativePrice: 1.0004, nativeFee: 0.12345 };
    const f = txFieldsFrom(precise, W);
    expect(f.price).toBe("1");
    expect(figurePatchFrom(f, precise)).toBeNull();
    // A fee-only save must not rewrite quantity or price with their rounded seeds.
    expect(figurePatchFrom({ ...f, fee: "9" }, precise)).toEqual({ nativeFee: 9 });
  });

  it("a genuine edit below display precision still yields a patch", () => {
    const precise = { ...eurBuy, nativePrice: 1.0004 };
    const f = { ...txFieldsFrom(precise, W), price: "1.0009" };
    expect(figurePatchFrom(f, precise)).toEqual({ nativePrice: 1.0009 });
  });

  it("refuses a patch whose mode disagrees with the row's kind", () => {
    expect(figurePatchFrom({ ...txFieldsFrom(eurBuy, W), mode: "cash", currency: "EUR" }, eurBuy)).toBeNull();
    expect(figurePatchFrom({ ...txFieldsFrom(deposit, W), mode: "trade" }, deposit)).toBeNull();
  });

  it("falls back to the USD figures for a row with no native ones", () => {
    const usd = { ...eurBuy, nativeCurrency: null, nativePrice: null, nativeFee: null, price: 2700, fee: 2.7 };
    const f = txFieldsFrom(usd, W);
    expect(f).toMatchObject({ price: "2700", fee: "2.7" });
    expect(figurePatchFrom(f, usd)).toBeNull();
    expect(figurePatchFrom({ ...f, price: "2800" }, usd)).toEqual({ nativePrice: 2800 });
  });
});

/**
 * The picker itself, read off the source.
 *
 * There is no component test stack here, and the decision worth protecting is
 * structural rather than behavioural: the price-currency control must be
 * reachable for a share or an ETF, not only for a coin. It was gated on
 * `kind === "crypto"` for as long as `priceCurrency` ignored what was chosen,
 * and re-adding that gate would silently restore a defect that cost a wrong
 * cost basis. Roy's decision, 2026-12-12.
 */
describe("the price-currency control in TxForm", () => {
  const source = readFileSync(
    new URL("./TxForm.tsx", import.meta.url),
    "utf8",
  );

  it("is not gated to crypto", () => {
    const select = source.slice(source.indexOf("const quoteSelect"));
    const upToSelect = select.slice(0, select.indexOf('aria-label="Price currency"'));
    expect(upToSelect).not.toContain('kind === "crypto"');
  });

  it("offers the displayable currencies when the holding is not a coin", () => {
    expect(source).toContain('kind === "crypto" ? quotes : DISPLAY_CURRENCIES');
  });
});
