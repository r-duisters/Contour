import { describe, expect, it } from "vitest";
import { EXAMPLE_PORTFOLIO_NAME, exampleRows } from "@/core/example-portfolio";
import type { DataClient, PortfolioRef, PortfolioSummary } from "./data-client";
import { seedExamplePortfolio } from "./seed-example";

/**
 * A stub of the four methods the seeder uses, not a real client.
 *
 * What is under test is the seeder's own decisions — does it reuse an existing
 * example, does it clean up after a failure — and those are decisions about
 * call order. Running them through `LocalClient` over `MemoryStore` would also
 * exercise the store, the services and the FX conversion, so a failure could
 * come from any of them and would prove less rather than more. The store and
 * the client each have their own contract suite already.
 */
function stubClient(options: { existing?: string[]; failOnRow?: number } = {}) {
  const calls: string[] = [];
  let next = 1;
  const portfolios: PortfolioSummary[] = (options.existing ?? []).map((name, i) => ({
    id: `existing-${i}`,
    name,
    createdAt: new Date(0).toISOString(),
    transactionCount: 0,
  }));
  const added: Array<{ portfolioId: string; symbol: string }> = [];

  const client = {
    async listPortfolios() {
      calls.push("listPortfolios");
      return portfolios.slice();
    },
    async createPortfolio(name: string): Promise<PortfolioRef> {
      calls.push(`createPortfolio:${name}`);
      const id = `new-${next++}`;
      portfolios.push({ id, name, createdAt: new Date(0).toISOString(), transactionCount: 0 });
      return { id, name, createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() };
    },
    async addTransaction(portfolioId: string, tx: { symbol: string }) {
      if (options.failOnRow != null && added.length === options.failOnRow) {
        throw new Error("the network went away");
      }
      added.push({ portfolioId, symbol: tx.symbol });
      return {} as never;
    },
    async deletePortfolio(id: string) {
      calls.push(`deletePortfolio:${id}`);
      const i = portfolios.findIndex((p) => p.id === id);
      if (i >= 0) portfolios.splice(i, 1);
    },
  } as unknown as DataClient;

  return { client, calls, added, portfolios };
}

describe("seeding the example portfolio", () => {
  it("creates one portfolio and fills it with every row", async () => {
    const h = stubClient();
    const ref = await seedExamplePortfolio(h.client);

    expect(ref.name).toBe(EXAMPLE_PORTFOLIO_NAME);
    expect(h.added).toHaveLength(exampleRows().length);
    expect(h.added.every((a) => a.portfolioId === ref.id)).toBe(true);
  });

  it("adds the rows in the order they are dated", async () => {
    const h = stubClient();
    await seedExamplePortfolio(h.client);
    expect(h.added.map((a) => a.symbol)).toEqual(exampleRows().map((r) => r.symbol));
  });

  /**
   * The wizard can be run again, and a button can be tapped twice. Either
   * producing a second example — or doubling the rows in the first — would be
   * worse than not offering it, because the figures would then be wrong in a
   * way that still looks plausible.
   */
  it("returns the existing example rather than making a second one", async () => {
    const h = stubClient({ existing: [EXAMPLE_PORTFOLIO_NAME] });
    const ref = await seedExamplePortfolio(h.client);

    expect(ref.id).toBe("existing-0");
    expect(h.added).toHaveLength(0);
    expect(h.calls.some((c) => c.startsWith("createPortfolio"))).toBe(false);
  });

  it("is not confused by a portfolio of the person's own", async () => {
    const h = stubClient({ existing: ["My portfolio", "Pensioen"] });
    const ref = await seedExamplePortfolio(h.client);
    expect(ref.name).toBe(EXAMPLE_PORTFOLIO_NAME);
    expect(h.added).toHaveLength(exampleRows().length);
  });

  /**
   * `addTransaction` converts the native price at the rate on the trade's own
   * date, which is a network call — so a seed can fail partway on a phone with
   * no signal. A portfolio holding four of nine rows is worse than none: its
   * totals are wrong and nothing says so. Roll it back and let the caller say
   * what happened.
   */
  it("leaves nothing behind when a row fails", async () => {
    const h = stubClient({ failOnRow: 4 });

    await expect(seedExamplePortfolio(h.client)).rejects.toThrow("the network went away");
    expect(h.calls.some((c) => c.startsWith("deletePortfolio:new-"))).toBe(true);
    expect(h.portfolios.map((p) => p.name)).not.toContain(EXAMPLE_PORTFOLIO_NAME);
  });

  /** A rollback that itself fails must not hide the reason the seed failed. */
  it("reports the original failure even if the cleanup fails", async () => {
    const h = stubClient({ failOnRow: 2 });
    (h.client as { deletePortfolio: (id: string) => Promise<void> }).deletePortfolio =
      async (_id: string) => {
        throw new Error("cleanup also failed");
      };
    await expect(seedExamplePortfolio(h.client)).rejects.toThrow("the network went away");
  });
});
