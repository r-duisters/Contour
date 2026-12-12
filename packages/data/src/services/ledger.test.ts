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

  /**
   * A cold install opened before the phone has network: no spot rate, no
   * dated series, nothing held. `toDisplay` falls back to 1, so a stored row
   * is still the dollar figure it was written as — and reporting "EUR" over it
   * is this branch's own bug drawn the other way round, since one
   * `setDisplayCurrency` puts the ledger's sign in front of the valuation's
   * figures too.
   */
  it("reports USD when nothing could be converted, and EUR when every row was settled in euros anyway", async () => {
    const down = rejectWith(new Error("no signal"));
    const offline = () => FakeNet({ [LATEST]: down, [RANGE]: down });
    const euroBuy = {
      quantity: 0.06169212,
      price: 39924 * 1.0807,
      fee: 36.95 * 1.0807,
      nativeCurrency: "EUR",
      nativePrice: 39924,
      nativeFee: 36.95,
    };

    // A dollar-settled row has no rate to convert at, so the answer is dollars
    // and says so.
    const stored = await displayTransactions(eurStore([tx({ price: 40_000 })]), offline(), "p1");
    expect(stored.currency).toBe("USD");
    expect(stored.transactions[0].price).toBe(40_000);

    // A trade settled in euros took the native branch and consulted no rate,
    // so it is exact and the label stays EUR. Relabelling this would be its
    // own lie, which is why the question is asked per row.
    invalidate();
    const native = await displayTransactions(eurStore([tx(euroBuy)]), offline(), "p1");
    expect(native.currency).toBe("EUR");
    expect(native.transactions[0].quantity * native.transactions[0].price).toBeCloseTo(2462.996, 2);

    // One of each: no single sign is right for both, and the unconverted row
    // is the one that would be read as money it is not.
    invalidate();
    const mixed = await displayTransactions(
      eurStore([tx(euroBuy), tx({ price: 40_000, time: MAY_30 + 1000 })]), offline(), "p1",
    );
    expect(mixed.currency).toBe("USD");
  });

  it("still reports EUR when today's rate is missing but each row's own day is held", async () => {
    // The held series stops more than `rateOn`'s five days back, so
    // `displayContext` finds no rate for today while `ledgerRates` still
    // converts every row at the rate on its own date. Those figures are in
    // euros, and relabelling them USD would misreport right answers.
    const store = eurStore([tx({ price: 40_000, time: MAY_30 + 3_600_000 })]);
    const net = FakeNet({
      [LATEST]: rejectWith(new Error("no signal")),
      // A feed holding one old fixing and nothing recent: the window
      // `displayContext` asks for (the last ten days) comes back empty, while
      // the window `ledgerRates` asks for reaches back far enough to find it.
      [RANGE]: (url: string) => {
        const [, from, to] = /v1\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})/.exec(url)!;
        const held = ISO(MAY_30);
        return held >= from && held <= to ? range({ [MAY_30]: 0.9 }) : { rates: {} };
      },
    });

    const { currency, transactions } = await displayTransactions(store, net, "p1");

    expect(currency).toBe("EUR");
    expect(transactions[0].price).toBeCloseTo(36_000, 6);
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

  it("puts a dividend's amount in the display currency", async () => {
    /*
     * Issue #35. The amount a ledger row draws is `quantity * price`, and for
     * a cash row `quantity` is in the currency `symbol` names while `price` is
     * the rate that moves it. A dollar dividend of 3 shown in euros is 2.40 at
     * 0.8, and nothing converts the 3 — that is the balance, and it is still
     * three dollars.
     *
     * This failed as a blank, not a wrong figure: the stored price was zero,
     * so the product was zero and the row drew an em dash.
     */
    const store = eurStore([
      tx({
        symbol: "USD",
        assetType: "cash",
        side: "income",
        quantity: 3,
        price: 1,
        nativeCurrency: "USD",
        nativePrice: 1,
        sourceSymbol: "AAPL",
        time: MAY_30 + 5000,
      }),
    ]);
    const net = FakeNet({
      [LATEST]: { rates: { USD: 1.25 } },
      [RANGE]: range({ [MAY_30]: 0.8 }),
    });

    const { currency, transactions } = await displayTransactions(store, net, "p1");

    expect(currency).toBe("EUR");
    expect(transactions[0].quantity * transactions[0].price).toBeCloseTo(2.4, 10);
    expect(transactions[0].quantity).toBe(3);
  });

  it("throws NotFoundError for a portfolio that does not exist", async () => {
    const net = FakeNet({});
    await expect(displayTransactions(eurStore([]), net, "nope")).rejects.toBeInstanceOf(NotFoundError);
  });
});
