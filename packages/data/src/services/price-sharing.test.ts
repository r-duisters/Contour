import { beforeEach, describe, expect, it } from "vitest";
import { invalidate } from "@/core/cache";
import type { NewTransaction } from "../ports/store";
import { MemoryStore } from "../testing/memory-store";
import { FakeNet } from "../testing/fake-net";
import { valuation } from "./valuation";
import { changes } from "./series";

/**
 * What the portfolio screen costs when both of its requests run.
 *
 * `PortfolioScreen` calls `getValuation` and then `getChanges` on every open
 * and every refresh, and the two used to ask Binance for the rolling 24-hour
 * window separately: `fetchDailyStats` caches by the exact set of pairs it was
 * handed, so a set differing by one symbol shares nothing. On the real ledger
 * they always differed — the valuation asked for held pairs, `changes` asked
 * for every ledger symbol including the cash currencies — so the phone paid
 * for the same data twice on a screen whose whole complaint was latency.
 *
 * These are about request counts, not figures. The figures are pinned by
 * `valuation.test.ts` and `series.test.ts`.
 */
beforeEach(() => invalidate());

function tx(over: Partial<NewTransaction>): NewTransaction {
  return {
    symbol: "BTCUSDT",
    assetType: "crypto",
    side: "buy",
    quantity: 1,
    price: 1,
    fee: 0,
    time: Date.parse("2025-06-01T00:00:00Z"),
    nativeCurrency: null,
    nativePrice: null,
    nativeFee: null,
    note: null,
    ...over,
  };
}

function dailyStats(open24h: Record<string, number>) {
  return (url: string) => {
    const asked: string[] = JSON.parse(new URL(url).searchParams.get("symbols")!);
    return asked
      .filter((sym) => open24h[sym] !== undefined)
      .map((sym) => ({
        symbol: sym,
        openPrice: String(open24h[sym]),
        lastPrice: String(open24h[sym]! * 1.1),
      }));
  };
}

function ticker(prices: Record<string, number>) {
  return (url: string) => {
    const asked = JSON.parse(new URL(url).searchParams.get("symbols")!) as string[];
    return asked
      .filter((s) => prices[s] !== undefined)
      .map((s) => ({ symbol: s, price: String(prices[s]) }));
  };
}

/** A ledger with a closed position and a cash balance: both used to split the sets. */
function mixedStore() {
  return MemoryStore({
    settings: { displayCurrency: "USD" },
    portfolios: [{
      id: "p1",
      name: "Main",
      transactions: [
        tx({ symbol: "BTCUSDT", quantity: 1, price: 10_000 }),
        // Bought and sold: still in the ledger, no longer held.
        tx({ symbol: "SOLUSDT", quantity: 10, price: 100 }),
        tx({ symbol: "SOLUSDT", quantity: 10, price: 150, side: "sell" }),
        tx({
          symbol: "EUR", assetType: "cash", quantity: 400, price: 1,
          nativeCurrency: "EUR", nativePrice: 1,
        }),
      ],
    }],
  });
}

const ROUTES = {
  "api.binance.com/api/v3/ticker/price": ticker({ BTCUSDT: 20_000, SOLUSDT: 200 }),
  "api.binance.com/api/v3/ticker/24hr": dailyStats({ BTCUSDT: 19_000, SOLUSDT: 190 }),
  "api.binance.com/api/v3/klines": [],
};

describe("the portfolio screen's two requests share one day-stats call", () => {
  it("asks Binance for the rolling window once, not once per service", async () => {
    const store = mixedStore();
    const net = FakeNet(ROUTES);

    await valuation(store, net, "p1");
    await changes(store, net, "p1", "1d");

    const dayStatCalls = net.calls.filter((c) => c.url.includes("/ticker/24hr"));
    expect(dayStatCalls).toHaveLength(1);
  });

  it("names no cash currency in that request", async () => {
    const store = mixedStore();
    const net = FakeNet(ROUTES);

    await changes(store, net, "p1", "1d");

    const call = net.calls.find((c) => c.url.includes("/ticker/24hr"))!;
    const asked: string[] = JSON.parse(new URL(call.url).searchParams.get("symbols")!);
    // A euro balance has no 24-hour crypto return, and `EURUSDT` is a market
    // about the dollar rather than about this row.
    expect(asked).not.toContain("EURUSDT");
    expect([...asked].sort()).toEqual(["BTCUSDT", "SOLUSDT"]);
  });

  it("reports no period change for the cash row", async () => {
    const store = mixedStore();
    // `EURUSDT` *is* a Binance market and this fake answers for it, so the
    // only thing keeping it out of the result is not asking. Scripting it is
    // what makes this test discriminate: without it the row stayed bare
    // because the fake had no figure, not because the code declined to.
    const net = FakeNet({
      ...ROUTES,
      "api.binance.com/api/v3/ticker/24hr": dailyStats({
        BTCUSDT: 19_000, SOLUSDT: 190, EURUSDT: 1.1,
      }),
    });

    const out = await changes(store, net, "p1", "1d");

    expect(out.changes).not.toHaveProperty("EUR");
    expect(out.changes.BTCUSDT).toBeCloseTo(10, 8);
  });
});
