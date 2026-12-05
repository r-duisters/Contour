import { beforeEach, describe, expect, it } from "vitest";
import { invalidate } from "@/core/cache";
import { NotFoundError } from "../errors";
import type { NewTransaction } from "../ports/store";
import { MemoryStore } from "../testing/memory-store";
import { FakeNet, rejectWith } from "../testing/fake-net";
import { displayTransactions } from "./ledger";

const ISO = (t: number) => new Date(t).toISOString().slice(0, 10);

/** `fetchEcbRates` caches in a module-level store; without this, rates leak between tests. */
beforeEach(() => invalidate());

function tx(over: Partial<NewTransaction>): NewTransaction {
  return {
    symbol: "BTC",
    assetType: "crypto",
    side: "buy",
    quantity: 1,
    price: 1,
    fee: 0,
    time: Date.parse("2025-06-02T12:00:00Z"),
    nativeCurrency: null,
    nativePrice: null,
    nativeFee: null,
    note: null,
    ...over,
  };
}

function eurStore(transactions: NewTransaction[]) {
  return MemoryStore({
    portfolios: [{ id: "p1", name: "Main", transactions }],
    settings: { displayCurrency: "EUR" },
  });
}

/** What `displayContext` asks for: how many dollars one euro buys today. */
const LATEST = "v1/latest?base=EUR&symbols=USD";
/** What `ledgerRates` asks for: euros per dollar, one scripted rate per UTC day. */
const RANGE = "base=USD&symbols=EUR";
const range = (byDay: Record<number, number>) => ({
  rates: Object.fromEntries(Object.entries(byDay).map(([t, r]) => [ISO(Number(t)), { EUR: r }])),
});

const MAY_30 = Date.parse("2025-05-30T00:00:00Z");
const JUN_2 = Date.parse("2025-06-02T00:00:00Z");

describe("displayTransactions", () => {
  it("keeps what a trade settled in the display currency actually cost", async () => {
    // The reported bug, as inUsd stores it: USD price is 39924 * 1.0807, native is 39924.
    const store = eurStore([
      tx({
        quantity: 0.06169212,
        price: 39924 * 1.0807,
        fee: 36.95 * 1.0807,
        nativeCurrency: "EUR",
        nativePrice: 39924,
        nativeFee: 36.95,
      }),
    ]);
    const net = FakeNet({ [LATEST]: { rates: { USD: 1.0807 } }, [RANGE]: range({ [JUN_2]: 1 / 1.0807 }) });

    const { currency, transactions } = await displayTransactions(store, net, "p1");

    expect(currency).toBe("EUR");
    const [t] = transactions;
    expect(t.quantity * t.price).toBeCloseTo(2462.996, 2);
    expect(t.fee).toBeCloseTo(36.95, 2);
  });

  it("converts a dollar-settled trade at the rate on its own day", async () => {
    const rows = [
      tx({ price: 40_000, fee: 100, time: MAY_30 + 3_600_000 }),
      tx({ price: 40_000, fee: 100, time: JUN_2 + 3_600_000 }),
    ];
    const answer = async (laterRate: number, latest: number) => {
      invalidate();
      const net = FakeNet({
        [LATEST]: { rates: { USD: latest } },
        [RANGE]: range({ [MAY_30]: 0.9, [JUN_2]: laterRate }),
      });
      return (await displayTransactions(eurStore(rows), net, "p1")).transactions;
    };

    const [laterA, olderA] = await answer(0.8, 1 / 0.5);
    const [laterB, olderB] = await answer(0.7, 1 / 0.6);

    expect(olderA.price).toBeCloseTo(36_000, 6);
    expect(olderA.fee).toBeCloseTo(90, 6);
    expect(laterA.price).toBeCloseTo(32_000, 6);
    // Moving the later day's rate and today's rate moves the later row and nothing else.
    expect(laterB.price).toBeCloseTo(28_000, 6);
    expect(olderB.price).toBe(olderA.price);
    expect(olderB.fee).toBe(olderA.fee);
  });

  it("leaves a cash row's amount alone", async () => {
    const store = eurStore([
      tx({ symbol: "EUR", assetType: "cash", side: "buy", quantity: 120, price: 1, fee: 0 }),
    ]);
    const net = FakeNet({ [LATEST]: { rates: { USD: 1.25 } }, [RANGE]: range({ [JUN_2]: 0.8 }) });

    const { transactions } = await displayTransactions(store, net, "p1");

    expect(transactions).toHaveLength(1);
    expect(transactions[0].assetType).toBe("cash");
    expect(transactions[0].quantity).toBe(120);
  });

  it("is exact for a trade in the display currency when no rate can be had", async () => {
    const store = eurStore([
      tx({
        quantity: 0.06169212,
        price: 39924 * 1.0807,
        fee: 36.95 * 1.0807,
        nativeCurrency: "EUR",
        nativePrice: 39924,
        nativeFee: 36.95,
      }),
    ]);
    const down = rejectWith(new Error("frankfurter down"));
    const net = FakeNet({ [LATEST]: down, [RANGE]: down });

    const { transactions } = await displayTransactions(store, net, "p1");

    expect(transactions[0].quantity * transactions[0].price).toBeCloseTo(2462.996, 2);
    expect(transactions[0].fee).toBeCloseTo(36.95, 2);
  });

  it("answers newest first, as getPortfolio promises, carrying each row's own identity", async () => {
    const store = eurStore([
      tx({ symbol: "BTC", price: 100, time: MAY_30 + 1000 }),
      tx({ symbol: "ETH", price: 200, time: JUN_2 + 1000 }),
      tx({
        symbol: "EUR",
        assetType: "cash",
        side: "income",
        quantity: 5,
        price: 1,
        sourceSymbol: "SHEL.AS",
        time: MAY_30 + 5000,
      }),
    ]);
    const net = FakeNet({ [LATEST]: { rates: { USD: 1.25 } }, [RANGE]: range({ [MAY_30]: 0.8, [JUN_2]: 0.8 }) });

    const { transactions } = await displayTransactions(store, net, "p1");

    expect(transactions.map((t) => t.symbol)).toEqual(["ETH", "EUR", "BTC"]);
    // Prices prove each figure stayed with its own row through the reordering.
    expect(transactions[0].price).toBeCloseTo(160, 6);
    expect(transactions[2].price).toBeCloseTo(80, 6);
    expect(transactions[1]).toMatchObject({ assetType: "cash", side: "income", sourceSymbol: "SHEL.AS" });
    expect(transactions[0]).toMatchObject({ assetType: "crypto", sourceSymbol: null });
    expect(new Set(transactions.map((t) => t.id)).size).toBe(3);
    expect(transactions[0]).not.toHaveProperty("nativePrice");
    expect(transactions[0]).not.toHaveProperty("nativeCurrency");
  });

  it("throws NotFoundError for a portfolio that does not exist", async () => {
    const net = FakeNet({});
    await expect(displayTransactions(eurStore([]), net, "nope")).rejects.toBeInstanceOf(NotFoundError);
  });
});
