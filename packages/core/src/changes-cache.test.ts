import { describe, expect, it } from "vitest";
import {
  CHANGES_MAX_AGE_MS, changesKey, readCachedChanges, usableChanges, writeCachedChanges,
} from "./changes-cache";
import type { KeyValueStore } from "./valuation-cache";

function memory(seed: Record<string, string> = {}) {
  const data = { ...seed };
  return {
    data,
    getItem: (k: string) => (k in data ? data[k]! : null),
    setItem: (k: string, v: string) => { data[k] = v; },
  };
}

/** A store that throws the way a browser in private mode does. */
const hostile: KeyValueStore = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("blocked"); },
};

describe("changes cache", () => {
  it("names an entry by portfolio and range", () => {
    expect(changesKey("p1", "1d")).toBe("changes:p1:1d");
  });

  it("round-trips the figures with the time they were fetched", () => {
    const store = memory();
    writeCachedChanges(store, "p1", "1d", { BTC: 1.5 }, 1000);
    expect(readCachedChanges(store, "p1", "1d")).toEqual({ at: 1000, changes: { BTC: 1.5 } });
  });

  it("does not share an entry between ranges or portfolios", () => {
    const store = memory();
    writeCachedChanges(store, "p1", "1d", { BTC: 1.5 }, 1000);
    expect(readCachedChanges(store, "p1", "1w")).toBeNull();
    expect(readCachedChanges(store, "p2", "1d")).toBeNull();
  });

  it("answers null for an absent entry", () => {
    expect(readCachedChanges(memory(), "p1", "1d")).toBeNull();
  });

  it("answers null rather than throwing on anything it cannot read", () => {
    for (const raw of ["not json", JSON.stringify({ at: "soon", changes: {} }), JSON.stringify({ at: 1 })]) {
      const store = memory({ [changesKey("p1", "1d")]: raw });
      expect(readCachedChanges(store, "p1", "1d")).toBeNull();
    }
    expect(readCachedChanges(hostile, "p1", "1d")).toBeNull();
  });

  it("treats blocked or full storage as no error at all", () => {
    expect(() => writeCachedChanges(hostile, "p1", "1d", { BTC: 1 }, 1000)).not.toThrow();
  });
});

describe("the age a figure may be drawn at", () => {
  it("draws a figure fetched now", () => {
    expect(usableChanges(1000, 1000)).toBe(true);
  });

  it("draws one up to, but not at, the ceiling", () => {
    expect(usableChanges(1000, 1000 + CHANGES_MAX_AGE_MS - 1)).toBe(true);
    expect(usableChanges(1000, 1000 + CHANGES_MAX_AGE_MS)).toBe(false);
  });

  it("does not trust a figure stamped in the future", () => {
    expect(usableChanges(2000, 1000)).toBe(false);
  });

  it("never draws a figure left over from the previous session", () => {
    expect(usableChanges(0, 8 * 60 * 60 * 1000)).toBe(false);
  });

  it("keeps the ceiling short enough that an overnight gap cannot pass", () => {
    // Roy chose "nothing at 1d rather than a figure against the wrong day".
    // This ceiling is what reaches that outcome, for every range rather than
    // one. Raising it reopens the question he answered.
    expect(CHANGES_MAX_AGE_MS).toBeLessThanOrEqual(900_000);
  });
});
