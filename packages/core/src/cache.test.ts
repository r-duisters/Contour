import { beforeEach, describe, expect, it, vi } from "vitest";
import { attachCacheStore, cacheSize, cached, detachCacheStore, flushCache, invalidate, peek, put, stale, NAME_TTL_MS, STALE_WINDOW_MS } from "./cache";

describe("cached, on a process that does not restart", () => {
  it("stays bounded as time-bucketed keys accumulate", async () => {
    // The server this was written for restarts; an Android process lives for
    // weeks, and every hour adds keys that can never be read again. Without a
    // bound this grows for as long as the app is installed.
    invalidate();
    for (let i = 0; i < 2_500; i++) await cached(`bucket:${i}`, 60_000, async () => i);
    expect(cacheSize()).toBeLessThanOrEqual(1000);
  });

  it("takes the entries closest to expiry, not whatever the Map iterates first", async () => {
    invalidate();
    // Written first, so insertion order would evict it — but it outlives
    // everything, which for time-bucketed keys is what "still wanted" means.
    await cached("long-lived", 600_000, async () => "fresh");
    for (let i = 0; i < 1_200; i++) await cached(`filler:${i}`, 60_000, async () => i);
    expect(await cached("long-lived", 600_000, async () => "recomputed")).toBe("fresh");
    expect(cacheSize()).toBeLessThanOrEqual(1000);
    invalidate();
  });
});

/**
 * A phone's process is killed whenever Android decides to, so every launch is
 * a cold start. Without this, each one re-fetched everything the last had —
 * including a three-year daily FX series, which is history and cannot change.
 */
describe("cached, across a restart", () => {
  const memory = () => {
    const held = new Map<string, string>();
    return {
      getItem: (k: string) => held.get(k) ?? null,
      setItem: (k: string, v: string) => { held.set(k, v); },
      removeItem: (k: string) => { held.delete(k); },
      held,
    };
  };

  it("answers from the previous run without asking again", async () => {
    const store = memory();
    invalidate();
    attachCacheStore(store);
    await cached("fx:2024", 60_000, async () => "rates");

    // A new process: the Map is empty and only the store survives.
    flushCache();
    detachCacheStore();
    invalidate();
    attachCacheStore(store);

    let asked = false;
    const value = await cached("fx:2024", 60_000, async () => { asked = true; return "refetched"; });
    expect(value).toBe("rates");
    expect(asked).toBe(false);
    detachCacheStore();
    invalidate();
  });

  it("does not resurrect an entry whose time was up", async () => {
    /*
     * A TTL means the same thing across a restart as within one; yesterday's
     * prices coming back to life *unlabelled* would be worse than an empty
     * cache. That guarantee is unchanged by #33 — what changed is that the
     * entry now survives hydration so `stale()` can reach it. `cached` must
     * still refuse it, which is what this asserts.
     *
     * It used to attach at `Date.now() + 60_000` and let hydration's expiry
     * filter stand in for time passing. Hydration no longer filters on expiry,
     * and `cached` reads the wall clock, so the entry has to be genuinely
     * lapsed against that clock instead.
     */
    const store = memory();
    invalidate();
    attachCacheStore(store);
    put("price:BTC", 100, 1_000, Date.now() - 60_000);
    flushCache();

    detachCacheStore();
    invalidate();
    attachCacheStore(store);

    let asked = false;
    const value = await cached("price:BTC", 1_000, async () => { asked = true; return 200; });
    expect(asked).toBe(true);
    expect(value).toBe(200);
    detachCacheStore();
    invalidate();
  });

  it("survives a store holding something it cannot read", async () => {
    const store = memory();
    store.setItem("contour:cache", "{not json");
    invalidate();
    expect(() => attachCacheStore(store)).not.toThrow();
    expect(await cached("k", 1_000, async () => "fresh")).toBe("fresh");
    detachCacheStore();
    invalidate();
  });
});

/**
 * The regression that made a portfolio screen render nothing but its
 * transaction count.
 *
 * `fetchEcbRates` caches a `Map<number, number>`, and plain JSON destroys a Map
 * more quietly than almost anything else: `JSON.stringify(new Map([[1, 2]]))`
 * is `"{}"`. After a restart the rates came back as an empty object with no
 * `.get`, so every valuation threw and the screen fell back to showing
 * nothing at all.
 */
describe("what survives being written down", () => {
  const memory = () => {
    const held = new Map<string, string>();
    return {
      getItem: (k: string) => held.get(k) ?? null,
      setItem: (k: string, v: string) => { held.set(k, v); },
      removeItem: (k: string) => { held.delete(k); },
      held,
    };
  };

  it("brings a Map back as a Map, with its entries", async () => {
    const store = memory();
    invalidate();
    attachCacheStore(store);
    await cached("ecb", 60_000, async () => new Map([[1, 0.9], [2, 0.91]]));

    flushCache();
    detachCacheStore();
    invalidate();
    attachCacheStore(store);

    const rates = await cached<Map<number, number>>("ecb", 60_000, async () => new Map());
    expect(rates).toBeInstanceOf(Map);
    expect(rates.get(2)).toBe(0.91);
    detachCacheStore();
    invalidate();
  });

  it("brings a Set back as a Set", async () => {
    const store = memory();
    invalidate();
    attachCacheStore(store);
    await cached("symbols", 60_000, async () => new Set(["BTCUSDT"]));

    flushCache();
    detachCacheStore();
    invalidate();
    attachCacheStore(store);

    const symbols = await cached<Set<string>>("symbols", 60_000, async () => new Set());
    expect(symbols).toBeInstanceOf(Set);
    expect(symbols.has("BTCUSDT")).toBe(true);
    detachCacheStore();
    invalidate();
  });

  it("throws away a blob written by an older version", async () => {
    // This is what heals a device that already holds one: version 1 stored a
    // Map as `{}`, and reading it back is what broke the valuation.
    const store = memory();
    store.setItem("contour:cache", JSON.stringify({ "ecb": { value: {}, expires: Date.now() + 60_000 } }));
    invalidate();
    attachCacheStore(store);

    let asked = false;
    const rates = await cached<Map<number, number>>("ecb", 60_000, async () => {
      asked = true;
      return new Map([[1, 0.9]]);
    });
    expect(asked).toBe(true);
    expect(rates).toBeInstanceOf(Map);
    detachCacheStore();
    invalidate();
  });
});

/**
 * The per-entry cap used to do the opposite of its job.
 *
 * At 256 KB it dropped exactly one thing: a full daily history, which is
 * 283,715 characters as `Bar[]` and costs four sequential requests to rebuild.
 * Cheap entries were kept and the single most expensive one was silently
 * discarded on every write, so the cache looked like it worked and did not
 * where it mattered.
 */
describe("what is worth writing down", () => {
  const DAY = 86_400_000;
  const memory = () => {
    const held = new Map<string, string>();
    return {
      getItem: (k: string) => held.get(k) ?? null,
      setItem: (k: string, v: string) => { held.set(k, v); },
      removeItem: (k: string) => { held.delete(k); },
      held,
    };
  };
  /** As `fetchKlinesRange` caches them: full OHLCV, one per day since 2017. */
  const fullHistory = () =>
    Array.from({ length: 3299 }, (_, i) => ({
      t: 1483228800000 + i * DAY, o: 12345.67, h: 12456.78, l: 12234.56, c: 12345.67, v: 1234.5678,
    }));

  it("keeps a full daily history across a restart", async () => {
    const store = memory();
    invalidate();
    attachCacheStore(store);
    await cached("klines:BTCUSDT:1d", 900_000, async () => fullHistory());

    flushCache();
    detachCacheStore();
    invalidate();
    attachCacheStore(store);

    let refetched = false;
    const bars = await cached("klines:BTCUSDT:1d", 900_000, async () => {
      refetched = true;
      return fullHistory();
    });
    expect(refetched).toBe(false);
    expect(bars).toHaveLength(3299);
    detachCacheStore();
    invalidate();
  });

  it("stops at the budget rather than trusting the quota to hold", async () => {
    const store = memory();
    invalidate();
    attachCacheStore(store);
    for (let i = 0; i < 20; i++) {
      await cached(`klines:SYM${i}USDT:1d`, 900_000, async () => fullHistory());
    }
    flushCache();
    const written = store.getItem("contour:cache")!.length;
    expect(written).toBeLessThanOrEqual(3 * 1024 * 1024 + 200_000);
    // Something was kept, and something was left behind. Both matter: keeping
    // nothing would be a cache that does not work, keeping everything is how
    // a quota error takes the whole blob with it.
    const kept = Object.keys(JSON.parse(store.getItem("contour:cache")!).entries).length;
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(20);
    detachCacheStore();
    invalidate();
  });

  it("drops the blob rather than leaving half of one when storage refuses", async () => {
    // A stale entry that survives while its neighbours do not is worse than
    // starting cold: the two would disagree about the same moment.
    const store = { ...memory(), setItem: () => { throw new Error("QuotaExceededError"); } };
    let removed = false;
    const guarded = { ...store, removeItem: () => { removed = true; } };
    invalidate();
    attachCacheStore(guarded);
    await expect(cached("k", 900_000, async () => fullHistory())).resolves.toHaveLength(3299);
    flushCache();
    expect(removed).toBe(true);
    detachCacheStore();
    invalidate();
  });
});

/**
 * The bug the persisted cache had all along: it stored everything correctly
 * and then looked for it under a different name.
 *
 * The sources built keys as `<what>:<15-minute bucket>`. Reopen the app twenty
 * minutes later and the entry was still there, still unexpired — and invisible,
 * because the bucket had moved on. Freshness was expressed twice, and the key's
 * copy defeated the cache the TTL was keeping alive.
 */
describe("reopening the app later", () => {
  const memory = () => {
    const held = new Map<string, string>();
    return {
      getItem: (k: string) => held.get(k) ?? null,
      setItem: (k: string, v: string) => { held.set(k, v); },
      removeItem: (k: string) => { held.delete(k); },
      held,
    };
  };

  it("finds what the last run fetched, within its lifetime", async () => {
    const store = memory();
    invalidate();
    attachCacheStore(store);
    await cached("klines:BTCUSDT:1d:0", 900_000, async () => ["bars"]);
    flushCache();

    // A new process, ten minutes on: inside the TTL, so it must be a hit.
    detachCacheStore();
    invalidate();
    attachCacheStore(store, Date.now() + 10 * 60_000);

    let refetched = false;
    await cached("klines:BTCUSDT:1d:0", 900_000, async () => { refetched = true; return ["again"]; });
    expect(refetched).toBe(false);
    detachCacheStore();
    invalidate();
  });

  it("still refetches once the lifetime is up", async () => {
    /*
     * The TTL is the rule, and it keeps meaning the same thing across a
     * restart. Removing the bucket must not turn the cache into forever, and
     * neither must #33's stale window: the entry below is kept on the way in
     * and `cached` must still decline to serve it.
     *
     * Seeded through `put` at a past timestamp rather than by attaching at a
     * future one. Hydration no longer filters on expiry, so moving only that
     * clock proves nothing — `cached` compares against the wall clock, so the
     * entry has to be lapsed against the wall clock.
     */
    const store = memory();
    invalidate();
    attachCacheStore(store);
    put("klines:BTCUSDT:1d:0", ["bars"], 900_000, Date.now() - 20 * 60_000);
    flushCache();

    detachCacheStore();
    invalidate();
    attachCacheStore(store);

    let refetched = false;
    await cached("klines:BTCUSDT:1d:0", 900_000, async () => { refetched = true; return ["again"]; });
    expect(refetched).toBe(true);
    detachCacheStore();
    invalidate();
  });

  it("writes once for a burst, not once per entry", async () => {
    // `persist()` serialises the whole store, so a write per `set` cost 6.1 MB
    // of JSON during a startup to end up with 1 MB on disk.
    const store = memory();
    let writes = 0;
    const counting = { ...store, setItem: (k: string, v: string) => { writes += 1; store.setItem(k, v); } };
    invalidate();
    attachCacheStore(counting);
    for (let i = 0; i < 10; i++) await cached(`k${i}`, 900_000, async () => i);
    expect(writes).toBe(0);
    flushCache();
    expect(writes).toBe(1);
    detachCacheStore();
    invalidate();
  });
});


/**
 * When the write happens matters as much as how long it takes.
 *
 * It was scheduled on a zero timeout, which lands on the next tick — inside
 * the same frame as the render that caused it. Changing a chart's timeframe
 * writes a history entry, so the whole store was re-serialised while the chart
 * was still drawing, and the app went sluggish for exactly that long.
 */
describe("when the cache writes", () => {
  it("does not write during the interaction that filled it", () => {
    vi.useFakeTimers();
    try {
      invalidate();
      const writes: number[] = [];
      attachCacheStore({
        getItem: () => null,
        setItem: (_k, v) => writes.push(v.length),
        removeItem: () => {},
      });

      put("a", { n: 1 }, 60_000);
      put("b", { n: 2 }, 60_000);
      vi.advanceTimersByTime(50);
      expect(writes, "a write on the next tick is a write inside the frame").toEqual([]);

      vi.advanceTimersByTime(2_000);
      // One write for the burst, not one per entry.
      expect(writes).toHaveLength(1);
    } finally {
      detachCacheStore();
      vi.useRealTimers();
    }
  });

  it("still writes at once when asked to, since that is the last chance", () => {
    vi.useFakeTimers();
    try {
      invalidate();
      const writes: string[] = [];
      attachCacheStore({
        getItem: () => null,
        setItem: (_k, v) => writes.push(v),
        removeItem: () => {},
      });
      put("a", { n: 1 }, 60_000);
      // Android is about to take the process; the timer will never fire.
      flushCache();
      expect(writes).toHaveLength(1);

      // And the pending timer must not then write a second time.
      vi.advanceTimersByTime(5_000);
      expect(writes).toHaveLength(1);
    } finally {
      detachCacheStore();
      vi.useRealTimers();
    }
  });
});

/**
 * Issue #33. Offline, every market-priced holding fell to `—` and the
 * portfolio total became exactly the cash sum, because nothing in this file
 * could read a value whose TTL had lapsed.
 *
 * Three things had to change together, and each is pinned below. A TTL and a
 * max age are different questions: "is this fresh enough to show without
 * comment" is not "is this the best we have". `cached` still answers only the
 * first, deliberately — it is load-bearing for the chart and the FX series.
 */
describe("serving a lapsed value when there is nothing better (#33)", () => {
  beforeEach(() => { detachCacheStore(); invalidate(); });

  it("hands back a value past its TTL, with the time it was written", () => {
    const t0 = 1_000_000;
    put("prices:BTC", { BTC: 50_000 }, 30_000, t0);
    // Thirty seconds and one millisecond later: `cached` would refetch.
    const got = stale<{ BTC: number }>("prices:BTC", 86_400_000, t0 + 30_001);
    expect(got?.value).toEqual({ BTC: 50_000 });
    expect(got?.at).toBe(t0);
  });

  it("refuses a value older than the caller's max age", () => {
    const t0 = 1_000_000;
    put("prices:BTC", { BTC: 50_000 }, 30_000, t0);
    expect(stale("prices:BTC", 60_000, t0 + 60_001)).toBeUndefined();
  });

  it("still hands back a value that has not lapsed at all", () => {
    const t0 = 1_000_000;
    put("k", 1, 30_000, t0);
    expect(stale<number>("k", 86_400_000, t0 + 10)?.value).toBe(1);
  });

  /**
   * `peek` keeps its old meaning. The chart asks "is a wider window already
   * in memory", and a lapsed window is not an answer to that.
   */
  it("leaves peek alone", () => {
    const t0 = 1_000_000;
    put("k", 1, 30_000, t0);
    expect(peek<number>("k", t0 + 30_001)).toBeUndefined();
  });

  /**
   * The one that actually fixed the bug. A 30s price TTL means a relaunch is
   * always past it, so hydration was throwing the price away before any
   * caller could ask. Expired is no longer the same as worthless.
   */
  it("keeps a lapsed entry across a restart", () => {
    const t0 = 1_000_000;
    const disk = new Map<string, string>();
    const host = {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => { disk.set(k, v); },
      removeItem: (k: string) => { disk.delete(k); },
    };
    attachCacheStore(host, t0);
    put("prices:BTC", { BTC: 50_000 }, 30_000, t0);
    flushCache();

    detachCacheStore();
    invalidate();
    // A new process, an hour later, with no network.
    attachCacheStore(host, t0 + 3_600_000);
    expect(stale<{ BTC: number }>("prices:BTC", 86_400_000, t0 + 3_600_000)?.value)
      .toEqual({ BTC: 50_000 });
  });

  it("drops an entry past the stale window on the way in", () => {
    const t0 = 1_000_000;
    const disk = new Map<string, string>();
    const host = {
      getItem: (k: string) => disk.get(k) ?? null,
      setItem: (k: string, v: string) => { disk.set(k, v); },
      removeItem: (k: string) => { disk.delete(k); },
    };
    attachCacheStore(host, t0);
    put("prices:BTC", { BTC: 50_000 }, 30_000, t0);
    flushCache();
    detachCacheStore();
    invalidate();
    attachCacheStore(host, t0 + STALE_WINDOW_MS + 1);
    expect(stale("prices:BTC", STALE_WINDOW_MS, t0 + STALE_WINDOW_MS + 1)).toBeUndefined();
  });

  /**
   * Eviction used to delete every expired entry whenever the cache grew past
   * its bound. That would have quietly undone all of the above under memory
   * pressure — the entries it took first are exactly the ones offline needs.
   */
  it("does not purge every lapsed entry the moment the cache overflows", () => {
    const t0 = 1_000_000;
    put("wanted", "keep", 30_000, t0);           // lapsed, but recent
    for (let i = 0; i < 1200; i++) put(`filler:${i}`, i, 600_000, t0 - 1_000_000);
    put("trigger", 1, 1000, t0);
    expect(stale<string>("wanted", STALE_WINDOW_MS, t0 + 40_000)?.value).toBe("keep");
  });
});

/**
 * A name has a six-month TTL and must survive a gap longer than the stale
 * window, or #33's second symptom comes back: every equity falling to its
 * ticker because the name arrived down a price channel.
 */
it("keeps an entry that is still inside its TTL, however old", () => {
  const t0 = 1_000_000;
  const disk = new Map<string, string>();
  const host = {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => { disk.set(k, v); },
    removeItem: (k: string) => { disk.delete(k); },
  };
  detachCacheStore(); invalidate();
  attachCacheStore(host, t0);
  put("name:AAPL", "Apple Inc.", NAME_TTL_MS, t0);
  put("prices:AAPL", 180, 30_000, t0);
  flushCache();
  detachCacheStore(); invalidate();

  // Thirty days later: past the stale window, well inside the name's TTL.
  attachCacheStore(host, t0 + 30 * 86_400_000);
  expect(peek<string>("name:AAPL", t0 + 30 * 86_400_000)).toBe("Apple Inc.");
  expect(stale("prices:AAPL", STALE_WINDOW_MS, t0 + 30 * 86_400_000)).toBeUndefined();
});
