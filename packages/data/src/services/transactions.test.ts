import { beforeEach, describe, expect, it } from "vitest";
import { invalidate } from "@/core/cache";
import { RequestFailedError } from "../errors";
import type { NewTransaction } from "../ports/store";
import { MemoryStore } from "../testing/memory-store";
import { FakeNet, rejectWith } from "../testing/fake-net";
import { addTransaction, updateTransaction } from "./transactions";

beforeEach(() => invalidate());

const DAY_MS = 86_400_000;
const TRADE = Date.parse("2024-03-01T12:00:00Z");

/** One daily bar per UTC day at a fixed close. */
function klines(close: number) {
  return (url: string) => {
    const p = new URL(url).searchParams;
    const from = Number(p.get("startTime")), to = Number(p.get("endTime"));
    const out: unknown[] = [];
    for (let t = Math.floor(from / DAY_MS) * DAY_MS; t <= to; t += DAY_MS) {
      out.push([t, "1", "1", "1", String(close), "1", t + DAY_MS - 1, "0", 0, "0", "0", "0"]);
    }
    return out;
  };
}

function base() {
  return {
    symbol: "ETH", assetType: "crypto" as const, side: "buy" as const,
    quantity: 2, price: 0, fee: 0, time: TRADE,
    nativeCurrency: null, nativePrice: null, nativeFee: null, note: null,
  };
}

describe("addTransaction", () => {
  it("converts a EUR price at that day's rate, keeping the native figures", async () => {
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    // EUR was worth 1.10 USD on the trade's date.
    const net = FakeNet({ "symbol=EURUSDT": klines(1.1) });

    const tx = await addTransaction(store, net, p.id, {
      ...base(), nativeCurrency: "EUR", nativePrice: 2000, nativeFee: 10,
    });

    expect(tx.price).toBeCloseTo(2200, 6);
    expect(tx.fee).toBeCloseTo(11, 6);
    expect(tx.nativePrice).toBe(2000);
    expect(tx.nativeCurrency).toBe("EUR");
  });

  /*
   * Issue #35. A cash row's `price` is per unit, so for money it is the
   * exchange rate — which makes `quantity * price` the amount in dollars,
   * exactly as it is for a share. `inUsd` used to return a cash row
   * untouched on the reasoning that "EUR 120 is EUR 120"; true of the
   * balance, and the balance is `quantity`, which nothing here moves.
   */
  it("values a EUR dividend per unit, leaving the amount alone", async () => {
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    const net = FakeNet({ "symbol=EURUSDT": klines(1.1) });

    const tx = await addTransaction(store, net, p.id, {
      symbol: "EUR", assetType: "cash" as const, side: "income" as const,
      quantity: 20, price: 0, fee: 0, time: TRADE,
      nativeCurrency: "EUR", nativePrice: 1, nativeFee: 3,
      sourceSymbol: "SHELL.AS", note: null,
    });

    expect(tx.price).toBeCloseTo(1.1, 10);
    expect(tx.quantity * tx.price).toBeCloseTo(22, 10);
    expect(tx.fee).toBeCloseTo(3.3, 10);
    // The euro balance is still twenty euros.
    expect(tx.quantity).toBe(20);
    expect(tx.nativePrice).toBe(1);
  });

  it("values a EUR deposit the same way", async () => {
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    const net = FakeNet({ "symbol=EURUSDT": klines(1.1) });

    const tx = await addTransaction(store, net, p.id, {
      symbol: "EUR", assetType: "cash" as const, side: "transfer_in" as const,
      quantity: 500, price: 0, fee: 0, time: TRADE,
      nativeCurrency: "EUR", nativePrice: 1, nativeFee: 0, note: null,
    });

    expect(tx.quantity * tx.price).toBeCloseTo(550, 10);
    expect(tx.quantity).toBe(500);
  });

  it("asks nobody about a dollar cash row", async () => {
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    const net = FakeNet({});

    const tx = await addTransaction(store, net, p.id, {
      symbol: "USD", assetType: "cash" as const, side: "income" as const,
      quantity: 3, price: 0, fee: 0, time: TRADE,
      nativeCurrency: "USD", nativePrice: 1, nativeFee: 0,
      sourceSymbol: "AAPL", note: null,
    });

    expect(tx.price).toBe(1);
    expect(net.calls).toHaveLength(0);
  });

  it("uses the trade's date, not today's", async () => {
    // The whole point of the conversion living here. A trade entered a week
    // late must not be priced at this morning's rate — and a test that scripts
    // one flat rate cannot tell the two apart, so this asserts the window.
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    const net = FakeNet({ "symbol=EURUSDT": klines(1.1) });

    await addTransaction(store, net, p.id, {
      ...base(), nativeCurrency: "EUR", nativePrice: 2000, nativeFee: 0,
    });

    const asked = new URL(net.calls.find((c) => c.url.includes("klines"))!.url);
    const from = Number(asked.searchParams.get("startTime"));
    const to = Number(asked.searchParams.get("endTime"));
    expect(from).toBeLessThanOrEqual(TRADE);
    expect(to).toBeGreaterThanOrEqual(TRADE);
    expect(to - TRADE).toBeLessThan(7 * DAY_MS); // not a window ending at now
  });

  it("leaves a USD-stable price alone and asks nothing", async () => {
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    const net = FakeNet({});   // any request at all throws

    const tx = await addTransaction(store, net, p.id, {
      ...base(), price: 3000, nativeCurrency: "USDT", nativePrice: 3000,
    });

    expect(tx.price).toBe(3000);
    expect(net.calls).toHaveLength(0);
  });

  it("refuses a currency with no rate, instead of storing a zero price", async () => {
    // This asserted the opposite until issue #28: the row was stored with
    // `price: 0`, on the reasoning that "the row can be repriced later, but
    // only if what was actually paid survives". What survives was never the
    // problem — `nativePrice` is still written. Nothing ever repriced it.
    // Nothing read it back into cost, nothing surfaced the zero, and because
    // holding values are recomputed live the portfolio screen looked right
    // while the stored cost was not. A zero cost basis reads as profit equal
    // to the whole position.
    //
    // A form can refuse. The person is in front of it and a connection fixes
    // it; a silently wrong cost basis is not fixed by anything.
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    const net = FakeNet({ "symbol=ZWLUSDT": [] });

    await expect(addTransaction(store, net, p.id, {
      ...base(), nativeCurrency: "ZWL", nativePrice: 500, nativeFee: 0,
    })).rejects.toThrow(/rate/i);

    expect((await store.portfolios.get(p.id))!.transactions).toEqual([]);
  });

  it("still refuses a portfolio that does not exist", async () => {
    const store = MemoryStore();
    const net = FakeNet({});
    await expect(addTransaction(store, net, "nope", base())).rejects.toThrow();
  });
});

describe("updateTransaction", () => {
  /** A stored row, already converted, as `addTransaction` would have left it. */
  async function seeded(overrides: Partial<NewTransaction> = {}) {
    const store = MemoryStore();
    const p = await store.portfolios.create("Main");
    const row = await store.transactions.add(p.id, { ...base(), ...overrides });
    return { store, row };
  }

  it("reconverts price and fee at the rate on the row's own date", async () => {
    // EUR was worth 1.08 USD on the trade's date — not whatever it is worth
    // now, which is the whole reason this service takes a `Net`.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 39924.87, nativeFee: 36.95,
      price: 39924.87 * 1.08, fee: 36.95 * 1.08,
    });
    const net = FakeNet({ "symbol=EURUSDT": klines(1.08) });

    const updated = await updateTransaction(store, net, row.id, { nativePrice: 39000 });

    expect(updated.nativePrice).toBe(39000);
    expect(updated.price).toBeCloseTo(39000 * 1.08, 6);
    // The fee is not in the patch, so it keeps its euro figure — and its USD
    // side is reconverted from that, not left behind.
    expect(updated.nativeFee).toBe(36.95);
    expect(updated.fee).toBeCloseTo(36.95 * 1.08, 6);

    const stored = await store.transactions.get(row.id);
    expect(stored!.price).toBeCloseTo(39000 * 1.08, 6);
    expect(stored!.fee).toBeCloseTo(36.95 * 1.08, 6);
    expect(stored!.nativePrice).toBe(39000);
  });

  it("asks for the rate on the row's own date, not today's", async () => {
    // A flat scripted rate cannot tell the row's date from today's, so (as in
    // addTransaction's test above) this asserts the window that was requested.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 100, nativeFee: 1, price: 108, fee: 1.08,
    });
    const net = FakeNet({ "symbol=EURUSDT": klines(1.08) });

    await updateTransaction(store, net, row.id, { nativePrice: 90 });

    const asked = new URL(net.calls.find((c) => c.url.includes("klines"))!.url);
    const from = Number(asked.searchParams.get("startTime"));
    const to = Number(asked.searchParams.get("endTime"));
    expect(from).toBeLessThanOrEqual(TRADE);
    expect(to).toBeGreaterThanOrEqual(TRADE);
    expect(to - TRADE).toBeLessThan(7 * DAY_MS);
  });

  it("refuses a figure whose conversion overflows rather than writing Infinity", async () => {
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 100, nativeFee: 1, price: 108, fee: 1.08,
    });
    const net = FakeNet({ "symbol=EURUSDT": klines(1.08) });

    await expect(
      updateTransaction(store, net, row.id, { nativePrice: 1.7e308 }),
    ).rejects.toBeInstanceOf(RequestFailedError);
    await expect(
      updateTransaction(store, net, row.id, { nativeFee: 1.7e308 }),
    ).rejects.toBeInstanceOf(RequestFailedError);

    expect(await store.transactions.get(row.id)).toEqual(row);
  });

  it("rejects a patch naming an identity field", async () => {
    const { store, row } = await seeded({ nativeCurrency: "EUR", nativePrice: 100, nativeFee: 1 });
    const net = FakeNet({});   // any request at all throws

    await expect(
      updateTransaction(store, net, row.id, { assetType: "crypto" } as never),
    ).rejects.toThrow(/assetType/);

    expect(await store.transactions.get(row.id)).toEqual(row);
    expect(net.calls).toHaveLength(0);
  });

  it("does not zero the stored fee when the patch omits nativeFee", async () => {
    // August's fee erasure, which this service must not be able to repeat: a
    // patch that says nothing about the fee leaves the fee alone, on both sides.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 39924.87, nativeFee: 36.95,
      price: 39924.87 * 1.08, fee: 36.95 * 1.08, quantity: 2,
    });
    const net = FakeNet({ "symbol=EURUSDT": klines(1.08) });

    const updated = await updateTransaction(store, net, row.id, { quantity: 1 });

    expect(updated.quantity).toBe(1);
    expect(updated.nativeFee).toBe(36.95);
    expect(updated.fee).toBeCloseTo(36.95 * 1.08, 6);
    expect(updated.price).toBeCloseTo(39924.87 * 1.08, 6);
  });

  it("leaves the row untouched and throws when no rate can be had", async () => {
    // An add with no rate stores a zero price, because there is no good figure
    // to lose. An edit has one, so it must refuse rather than overwrite it.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 39924.87, nativeFee: 36.95,
      price: 43118.86, fee: 39.91,
    });
    const net = FakeNet({
      "symbol=EURUSDT": rejectWith(new Error("offline")),
      "api.frankfurter.dev": rejectWith(new Error("offline")),
    });
    const before = await store.transactions.get(row.id);

    const failure = await updateTransaction(store, net, row.id, { nativePrice: 39000 }).catch(
      (e: unknown) => e,
    );
    expect(failure).toBeInstanceOf(RequestFailedError);
    // The weaker of the two claims: a null rate can mean nothing answered *or*
    // that a feed answered with no quote for the date, and this cannot tell.
    expect((failure as RequestFailedError).kind).toBe("refused");

    expect(await store.transactions.get(row.id)).toEqual(before);
  });

  it("does not convert a cash row", async () => {
    // EUR 120 is EUR 120: its `nativePrice` of 1 states that, and multiplying
    // it by a rate would store a euro balance as a dollar one.
    const { store, row } = await seeded({
      symbol: "EUR", assetType: "cash", side: "buy", quantity: 120,
      price: 1, fee: 0, nativeCurrency: "EUR", nativePrice: 1, nativeFee: 0,
    });
    const net = FakeNet({});   // any request at all throws

    const updated = await updateTransaction(store, net, row.id, { quantity: 150 });

    expect(updated.quantity).toBe(150);
    expect(updated.price).toBe(1);
    expect(net.calls).toHaveLength(0);
  });

  it("keeps an income row's sourceSymbol when its quantity is patched", async () => {
    // A dividend's attribution is identity, not a figure, so nothing in a
    // figures-only patch may disturb it.
    const { store, row } = await seeded({
      symbol: "EUR", assetType: "cash", side: "income", quantity: 12,
      price: 1, fee: 0, nativeCurrency: "EUR", nativePrice: 1, nativeFee: 0,
      sourceSymbol: "SHELL.AS",
    });
    const net = FakeNet({});

    const updated = await updateTransaction(store, net, row.id, { quantity: 15 });

    expect(updated.quantity).toBe(15);
    expect(updated.sourceSymbol).toBe("SHELL.AS");
    expect(updated.side).toBe("income");
  });

  it("moves both sides of a USD row at a rate of one, asking nobody", async () => {
    // A null `nativeCurrency` means the figures were already USD, which is what
    // every manual entry meant before the native fields existed. Skipping the
    // conversion for such a row would write the new `nativePrice` and leave
    // `price` at the old one — the two-sides-disagreeing row this service
    // exists to prevent, arriving by the back door.
    const { store, row } = await seeded({
      price: 3000, fee: 2, nativeCurrency: null, nativePrice: 3000, nativeFee: 2,
    });
    const net = FakeNet({});   // any request at all throws

    const priced = await updateTransaction(store, net, row.id, { nativePrice: 2750 });
    expect(priced.nativePrice).toBe(2750);
    expect(priced.price).toBe(2750);

    const feed = await updateTransaction(store, net, row.id, { nativeFee: 5 });
    expect(feed.nativeFee).toBe(5);
    expect(feed.fee).toBe(5);
    // Still the patched price: the second edit reconverted from the merged row,
    // not from whatever the row held before the first one.
    expect(feed.price).toBe(2750);

    expect(net.calls).toHaveLength(0);
  });

  it("converts a fee edit on a row that has no native price", async () => {
    // The narrow form of the same bug: skipping the conversion because there is
    // no native *price* would write the new `nativeFee` and leave `fee` stale,
    // and `display-tx.ts` gates its native read on `nativePrice !== null`, so
    // every screen would keep showing the old USD fee. The edit would look
    // accepted and do nothing.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: null, nativeFee: null,
      price: 43000, fee: 1.5,
    });
    const net = FakeNet({ "symbol=EURUSDT": klines(1.08) });

    const updated = await updateTransaction(store, net, row.id, { nativeFee: 5 });

    expect(updated.nativeFee).toBe(5);
    expect(updated.fee).toBeCloseTo(5 * 1.08, 6);
    // The price has no native figure to be derived from, so it keeps the USD
    // one it had rather than being zeroed out of a missing `nativePrice`.
    expect(updated.price).toBe(43000);
  });

  it("refuses a fee edit it cannot convert, and leaves the row alone", async () => {
    // That branch now needs a rate, so it can refuse like any other — which is
    // the right outcome, not a regression.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: null, nativeFee: 1.5, price: 43000, fee: 1.62,
    });
    const net = FakeNet({
      "symbol=EURUSDT": rejectWith(new Error("offline")),
      "api.frankfurter.dev": rejectWith(new Error("offline")),
    });
    const before = await store.transactions.get(row.id);

    await expect(updateTransaction(store, net, row.id, { nativeFee: 5 })).rejects.toThrow(
      RequestFailedError,
    );

    expect(await store.transactions.get(row.id)).toEqual(before);
  });

  it("does not zero a stored USD fee on a row that has no native fee", async () => {
    // `(nativeFee ?? 0) * rate` would have written 0 here, erasing the only
    // record of a fee that was paid.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 100, nativeFee: null, price: 108, fee: 1.5,
    });
    const net = FakeNet({ "symbol=EURUSDT": klines(1.08) });

    const updated = await updateTransaction(store, net, row.id, { nativePrice: 200 });

    expect(updated.price).toBeCloseTo(200 * 1.08, 6);
    expect(updated.fee).toBe(1.5);
    expect(updated.nativeFee).toBe(null);
  });

  it("refuses a figure that is not a number a ledger can hold", async () => {
    // The route's Zod schema does not exist on the device: `LocalClient` calls
    // this service directly, so `NaN * rate` would write `NaN` into `price`.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 100, nativeFee: 1, price: 108, fee: 1.08,
    });
    const net = FakeNet({});   // any request at all throws

    await expect(updateTransaction(store, net, row.id, { nativePrice: NaN })).rejects.toThrow(
      /nativePrice/,
    );
    await expect(
      updateTransaction(store, net, row.id, { nativeFee: Infinity }),
    ).rejects.toThrow(/nativeFee/);
    await expect(updateTransaction(store, net, row.id, { nativePrice: -1 })).rejects.toThrow(
      /nativePrice/,
    );
    await expect(updateTransaction(store, net, row.id, { nativeFee: -0.01 })).rejects.toThrow(
      /nativeFee/,
    );
    // A row of none of something is not a transaction, so quantity is the one
    // figure that must be strictly positive.
    await expect(updateTransaction(store, net, row.id, { quantity: 0 })).rejects.toThrow(
      /quantity/,
    );
    await expect(updateTransaction(store, net, row.id, { quantity: -2 })).rejects.toThrow(
      /quantity/,
    );

    expect(await store.transactions.get(row.id)).toEqual(row);
    expect(net.calls).toHaveLength(0);
  });

  it("accepts a zero price, which a grant legitimately has", async () => {
    // The money rule is "not negative", not "positive": a share grant and a
    // no-cost transfer_in are both priced at nothing.
    const { store, row } = await seeded({
      nativeCurrency: "EUR", nativePrice: 100, nativeFee: 1, price: 108, fee: 1.08,
    });
    const net = FakeNet({ "symbol=EURUSDT": klines(1.08) });

    const updated = await updateTransaction(store, net, row.id, { nativePrice: 0, nativeFee: 0 });

    expect(updated.nativePrice).toBe(0);
    expect(updated.price).toBe(0);
    expect(updated.fee).toBe(0);
  });

  it("leaves price alone on a row that has no native figure at all", async () => {
    // Nothing to convert *from*: a null `nativePrice` after the merge means the
    // patch supplied none either, so the stored USD figures stand.
    const { store, row } = await seeded({ price: 3000, fee: 2, quantity: 2 });
    const net = FakeNet({});   // any request at all throws

    const updated = await updateTransaction(store, net, row.id, { quantity: 3 });

    expect(updated.quantity).toBe(3);
    expect(updated.price).toBe(3000);
    expect(updated.fee).toBe(2);
    expect(net.calls).toHaveLength(0);
  });
});

/**
 * A rate that cannot be had is not a price of zero.
 *
 * `inUsd` used to return `{ price: 0, fee: 0 }` when `usdRateOn` came back
 * null, on the reasoning that the native figures survive on the row and the
 * importer produces the same shape. Issue #28 showed what that costs: nothing
 * in the app contradicts the zero, holding values are recomputed live so the
 * screen still looks right, and a zero cost basis reads as profit equal to the
 * entire position. Reconnecting never backfills it.
 *
 * A form is the one place where refusing is plainly better than guessing: the
 * person is standing in front of it and can try again. The importer keeps its
 * lenient behaviour, because losing somebody's real transaction is worse than
 * a flagged zero — `transfer.ts`'s `requireRates` is where that inverts.
 */
describe("a manual transaction whose rate cannot be found", () => {
  const eurBuy = {
    symbol: "ASML.AS", assetType: "equity" as const, side: "buy" as const,
    quantity: 3, price: 0, fee: 0,
    nativeCurrency: "EUR", nativePrice: 635, nativeFee: 0,
    time: Date.parse("2024-11-15T00:00:00Z"), note: null,
  };

  it("is refused rather than stored at no cost", async () => {
    const store = MemoryStore();
    const { id } = await store.portfolios.create("Mine");

    await expect(addTransaction(store, FakeNet({}), id, eurBuy)).rejects.toThrow(/rate/i);
  });

  it("writes nothing when it refuses", async () => {
    const store = MemoryStore();
    const { id } = await store.portfolios.create("Mine");

    await addTransaction(store, FakeNet({}), id, eurBuy).catch(() => undefined);
    expect((await store.portfolios.get(id))!.transactions).toEqual([]);
  });

  /** A dollar row needs no rate at all, and must not be caught by this. */
  it("still stores a USD row with no network", async () => {
    const store = MemoryStore();
    const { id } = await store.portfolios.create("Mine");

    const saved = await addTransaction(store, FakeNet({}), id, {
      ...eurBuy, nativeCurrency: "USD", nativePrice: 187.43,
    });
    expect(saved.price).toBe(187.43);
  });

  /*
   * A cash row is the exception to the refusal above, and the reason is what
   * the zero would say. On a trade a zero price is a *false* cost basis —
   * issue #28, a position reading as pure profit — so refusing beats guessing.
   * A cash row has no cost basis: its balance is `quantity` in its own
   * currency and is exact whatever the rate did. The missing rate withholds a
   * display figure rather than inventing a wrong one, and refusing to record
   * money that actually moved would be the larger harm.
   *
   * It does cost the ledger an amount on that row until the row is edited
   * while a rate is reachable.
   */
  it("still stores a cash row with no network, at no per-unit value", async () => {
    const store = MemoryStore();
    const { id } = await store.portfolios.create("Mine");

    const saved = await addTransaction(store, FakeNet({}), id, {
      symbol: "EUR", assetType: "cash" as const, side: "income" as const,
      quantity: 14.85, price: 0, fee: 0,
      nativeCurrency: "EUR", nativePrice: 1, nativeFee: 0,
      sourceSymbol: "SHELL.AS", time: Date.parse("2025-09-22T00:00:00Z"), note: null,
    });
    expect(saved.quantity).toBe(14.85);
    expect(saved.price).toBe(0);
  });
});

/**
 * A row stored while the feed was up, edited after it went down.
 *
 * The client contract used to pin this and no longer can: the refusal moved to
 * where the row is first written, so an unconvertible row cannot be created
 * through a client at all, and `HttpClient`'s world is a canned server rather
 * than a service. Here the rate source can be taken away between the two
 * calls, which is the real sequence — somebody corrects a figure on a trade
 * they entered last month while their train is in a tunnel.
 */
describe("editing a stored row whose rate has since gone away", () => {
  const row = {
    symbol: "ASML.AS", assetType: "equity" as const, side: "buy" as const,
    quantity: 3, price: 0, fee: 0,
    nativeCurrency: "EUR", nativePrice: 635, nativeFee: 0,
    time: Date.parse("2024-11-15T00:00:00Z"), note: null,
  };

  /** A world that prices the euro, then one that does not. */
  const priced = () => FakeNet({
    "api.binance.com/api/v3/klines": (url: string) => {
      const q = new URL(url).searchParams;
      const step = 86_400_000;
      const first = Math.floor(Number(q.get("startTime") ?? 0) / step) * step;
      const out: unknown[][] = [];
      for (let t = first; out.length < 30; t += step) {
        out.push([t, "0", "0", "0", "1.05", "0", t + step - 1, "0", 0, "0", "0", "0"]);
      }
      return out;
    },
  });

  it("refuses the edit and leaves the figures alone", async () => {
    const store = MemoryStore();
    const { id } = await store.portfolios.create("Mine");
    const saved = await addTransaction(store, priced(), id, row);
    expect(saved.price).toBeCloseTo(635 * 1.05, 6);

    invalidate();
    const failure = await updateTransaction(store, FakeNet({}), saved.id, { nativePrice: 640 })
      .then(() => null, (e: unknown) => e);

    expect(failure).toBeTruthy();
    const after = (await store.portfolios.get(id))!.transactions[0]!;
    expect(after.nativePrice).toBe(635);
    expect(after.price).toBeCloseTo(635 * 1.05, 6);
  });
});
