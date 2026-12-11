import { describe, expect, it } from "vitest";
import type { DataClient } from "./data-client";
import { warmPrices } from "./warm-prices";

type Call = [string, ...unknown[]];

function stub(behaviour: { valuation?: () => Promise<unknown>; changes?: () => Promise<unknown> } = {}) {
  const calls: Call[] = [];
  const client = {
    getValuation: (id: string) => {
      calls.push(["valuation", id]);
      return behaviour.valuation?.() ?? Promise.resolve({});
    },
    getChanges: (id: string, range: string) => {
      calls.push(["changes", id, range]);
      return behaviour.changes?.() ?? Promise.resolve({ changes: {} });
    },
  } as unknown as DataClient;
  return { client, calls };
}

describe("warming the prices a screen is about to ask for", () => {
  it("issues the portfolio screen's own two requests", async () => {
    const { client, calls } = stub();
    await warmPrices(client, "p1", "1d");
    expect(calls).toEqual([["valuation", "p1"], ["changes", "p1", "1d"]]);
  });

  it("resolves quietly when everything refuses", async () => {
    // The launch path must never see a rejection from this: an unhandled one
    // during the entrance is the only way a warm could cost a cold start.
    const refusing = stub({
      valuation: () => Promise.reject(new Error("unreachable")),
      changes: () => Promise.reject(new Error("unreachable")),
    });
    await expect(warmPrices(refusing.client, "p1", "1d")).resolves.toBeUndefined();
  });

  it("does not let one failing leg cancel the other", async () => {
    const { client, calls } = stub({ valuation: () => Promise.reject(new Error("refused")) });
    await warmPrices(client, "p1", "1d");
    expect(calls).toContainEqual(["changes", "p1", "1d"]);
  });
});
