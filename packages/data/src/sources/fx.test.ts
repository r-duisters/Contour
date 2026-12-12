import { beforeEach, describe, expect, it } from "vitest";
import { invalidate } from "@/core/cache";
import { FakeNet, rejectWith } from "../testing/fake-net";
import { fetchEcbRates, fetchLatestUsdPer } from "./fx";

/**
 * The widening FX store, `binance.test.ts`'s sibling. A published ECB rate
 * never changes, so the multi-year series a phone downloaded on every launch
 * — and again every hour — was immutable data on a schedule. What is pinned
 * here is the call log, because a store that refetches everything still
 * returns the right rates.
 */
describe("the widening FX store", () => {
  const DAY = 86_400_000;
  const FROM = Date.parse("2023-01-02T00:00:00Z"); // a Monday

  beforeEach(() => invalidate());

  /** Frankfurter's shape over a weekday grid: no rows on Saturday or Sunday. */
  function frankfurterNet(rate: (day: string) => number = () => 1.1) {
    return FakeNet({
      "api.frankfurter.dev": (url: string) => {
        const m = /v1\/(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})/.exec(url);
        const from = Date.parse(`${m![1]}T00:00:00Z`);
        const to = Date.parse(`${m![2]}T00:00:00Z`);
        const rates: Record<string, Record<string, number>> = {};
        for (let t = from; t <= to; t += DAY) {
          const day = new Date(t).toISOString().slice(0, 10);
          if (new Date(t).getUTCDay() % 6 !== 0) rates[day] = { USD: rate(day) };
        }
        return { rates };
      },
    });
  }

  it("answers a window it already holds without the network", async () => {
    const net = frankfurterNet();
    const to = FROM + 700 * DAY;
    const first = await fetchEcbRates(net, "EUR", "USD", FROM, to);
    expect(net.calls).toHaveLength(1);
    const again = await fetchEcbRates(net, "EUR", "USD", FROM, to);
    expect(net.calls).toHaveLength(1);
    expect(again).toEqual(first);
    // And a narrower window is a slice of the same entry, not a second key.
    const inner = await fetchEcbRates(net, "EUR", "USD", FROM + 100 * DAY, FROM + 130 * DAY);
    expect(net.calls).toHaveLength(1);
    expect(inner.size).toBeGreaterThan(0);
    for (const t of inner.keys()) {
      expect(t).toBeGreaterThanOrEqual(FROM + 100 * DAY);
      expect(t).toBeLessThanOrEqual(FROM + 130 * DAY);
    }
  });

  it("fetches only the missing days when asked past what it holds", async () => {
    const net = frankfurterNet();
    await fetchEcbRates(net, "EUR", "USD", FROM, FROM + 700 * DAY);
    const rates = await fetchEcbRates(net, "EUR", "USD", FROM, FROM + 730 * DAY);
    expect(net.calls).toHaveLength(2);
    // The tail request starts at the last published day it held, not at the
    // beginning of the series it would otherwise re-download.
    const tailFrom = Date.parse(`${/v1\/(\d{4}-\d{2}-\d{2})/.exec(net.calls[1]!.url)![1]}T00:00:00Z`);
    expect(tailFrom).toBeGreaterThanOrEqual(FROM + 695 * DAY);
    expect(rates.size).toBeGreaterThan(500);
  });

  it("widens once when asked for earlier days than it holds", async () => {
    const net = frankfurterNet();
    await fetchEcbRates(net, "EUR", "USD", FROM + 300 * DAY, FROM + 400 * DAY);
    const wide = await fetchEcbRates(net, "EUR", "USD", FROM, FROM + 400 * DAY);
    expect(net.calls).toHaveLength(2);
    expect(Math.min(...wide.keys())).toBeLessThan(FROM + 7 * DAY);
    await fetchEcbRates(net, "EUR", "USD", FROM, FROM + 400 * DAY);
    expect(net.calls).toHaveLength(2);
  });

  /** The feed is down: a transport failure, which arrives as a rejected promise. */
  const offlineNet = () =>
    FakeNet({ "api.frankfurter.dev": rejectWith(new Error("no signal")) });

  it("serves the rates it already holds when the refresh cannot reach the feed", async () => {
    const warm = frankfurterNet((day) => (day === "2023-01-04" ? 1.25 : 1.1));
    const held = await fetchEcbRates(warm, "EUR", "USD", FROM, FROM + 30 * DAY);
    expect(held.size).toBeGreaterThan(15);

    // Asking up to now makes the entry stale (its `until` is years old), so a
    // refresh is attempted — and fails. What is held still answers.
    const offline = offlineNet();
    const rates = await fetchEcbRates(offline, "EUR", "USD", FROM, Date.now());
    expect(offline.calls).toHaveLength(1);
    expect(rates.get(Date.parse("2023-01-04T00:00:00Z"))).toBe(1.25);
    expect(rates).toEqual(held);
  });

  it("still rejects when it holds nothing to serve", async () => {
    await expect(
      fetchEcbRates(offlineNet(), "EUR", "USD", FROM, Date.now()),
    ).rejects.toThrow("no signal");
  });

  it("still rejects when what it holds starts after the days asked for", async () => {
    // Covered on the right but not the left: serving this would silently answer
    // a question about early 2023 with rates from late 2023.
    await fetchEcbRates(frankfurterNet(), "EUR", "USD", FROM + 300 * DAY, FROM + 400 * DAY);
    await expect(
      fetchEcbRates(offlineNet(), "EUR", "USD", FROM, FROM + 400 * DAY),
    ).rejects.toThrow("no signal");
  });
});

/**
 * A rate that did not arrive is not a rate.
 *
 * `cached()` keeps whatever its function resolves with, and this lookup
 * answered `null` on any failure — so one unreachable moment was remembered
 * for the full hour, and persisted to `localStorage` on the way, surviving the
 * process. `displayRate` reads a zero from that as "no rate", which leaves
 * every figure in USD and relabels the whole page, and a phone whose network
 * was not up yet at launch therefore showed a euro portfolio in dollars until
 * the hour was out. Reported from the device on 2026-12-12.
 */
describe("a rate lookup that failed", () => {
  beforeEach(() => invalidate());

  it("is not remembered as though it were a rate", async () => {
    let attempts = 0;
    const net = FakeNet({
      "api.frankfurter.dev/v1/latest": () => {
        attempts += 1;
        return attempts === 1
          ? rejectWith(new Error("net::ERR_NAME_NOT_RESOLVED"))
          : { amount: 1, base: "EUR", rates: { USD: 1.082 } };
      },
    });

    expect(await fetchLatestUsdPer(net, "EUR")).toBeNull();
    // The second ask must reach the network again rather than read the first
    // ask's failure back out of the cache.
    expect(await fetchLatestUsdPer(net, "EUR")).toBeCloseTo(1.082, 6);
    expect(attempts).toBe(2);
  });

  it("still shares one in-flight request between concurrent callers", async () => {
    let attempts = 0;
    const net = FakeNet({
      "api.frankfurter.dev/v1/latest": () => {
        attempts += 1;
        return { amount: 1, base: "EUR", rates: { USD: 1.082 } };
      },
    });

    const both = await Promise.all([
      fetchLatestUsdPer(net, "EUR"),
      fetchLatestUsdPer(net, "EUR"),
    ]);

    expect(both).toEqual([1.082, 1.082]);
    expect(attempts).toBe(1);
  });
});
