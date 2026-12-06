import { describe, expect, it } from "vitest";
import type { Transaction } from "@/data/ports/store";
import { serializeTx, TxInput, TxPatch } from "./tx";

/**
 * `TxPatch` is figures only. It used to be a `.partial()` of `TxInput`, which
 * keeps defaults: a PATCH that only changed a price arrived carrying `fee: 0`
 * and silently erased the stored fee. The strict schema removes both that trap
 * and the identity fields, so an edit can only name a figure.
 */
describe("TxPatch", () => {
  it("stays empty for an empty body", () => {
    expect(TxPatch.parse({})).toEqual({});
  });

  it("carries only what was named, with no fee default", () => {
    const parsed = TxPatch.parse({ nativePrice: 5 });
    expect(parsed).toEqual({ nativePrice: 5 });
    expect("fee" in parsed).toBe(false);
  });

  it("accepts the three figures", () => {
    expect(TxPatch.parse({ quantity: 2, nativePrice: 5, nativeFee: 0 }))
      .toEqual({ quantity: 2, nativePrice: 5, nativeFee: 0 });
  });

  it("refuses an identity field rather than ignoring it", () => {
    expect(TxPatch.safeParse({ assetType: "crypto" }).success).toBe(false);
    expect(TxPatch.safeParse({ symbol: "ETH" }).success).toBe(false);
    expect(TxPatch.safeParse({ sourceSymbol: null }).success).toBe(false);
  });
});

describe("serializeTx", () => {
  const row: Transaction = {
    id: "t1", portfolioId: "p1", symbol: "SHELL.AS", assetType: "equity", side: "buy",
    quantity: 3, price: 30, fee: 1, time: 1_700_000_000_000, note: null,
    nativeCurrency: "EUR", nativePrice: 28, nativeFee: 0.9, sourceSymbol: null,
  };

  it("carries the native fee and the asset type", () => {
    expect(serializeTx(row)).toMatchObject({ nativeFee: 0.9, assetType: "equity" });
  });

  it("keeps a missing native fee null rather than zero", () => {
    expect(serializeTx({ ...row, nativeFee: null }).nativeFee).toBeNull();
  });
});

describe("TxInput", () => {
  it("keeps the fee default, because a created row needs a number", () => {
    const parsed = TxInput.parse({
      symbol: "BTC", side: "buy", quantity: 1, price: 100, time: 1_700_000_000_000,
    });
    expect(parsed.fee).toBe(0);
    // The asset type is not defaulted here: the POST route supplies "crypto"
    // itself, so a default would only serve to reach TxPatch.
    expect(parsed.assetType).toBeUndefined();
  });

  it("accepts income as a side", () => {
    expect(TxInput.parse({
      symbol: "EUR", side: "income", quantity: 120, price: 0,
      time: 1_700_000_000_000, assetType: "cash", sourceSymbol: "SHELL.AS",
    }).side).toBe("income");
  });
});
