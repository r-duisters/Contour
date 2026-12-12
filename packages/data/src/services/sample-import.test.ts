import { beforeEach, describe, expect, it } from "vitest";
import { invalidate } from "@/core/cache";
import { SAMPLE_PORTFOLIO_CSV } from "@/core/sample-portfolio";
import { MemoryStore } from "../testing/memory-store";
import { FakeNet } from "../testing/fake-net";
import { importDelta } from "./transfer";

beforeEach(() => invalidate());

/**
 * The sample ledger, through the real importer.
 *
 * `sample-portfolio.test.ts` pins what the parser makes of the file; this pins
 * what reaches a store — which is a different question, because the service
 * reclassifies equities from the venue after the parser has run.
 *
 * **`FakeNet` with no routes is the point.** Every request fails, which is what
 * a phone in a tunnel looks like, and the import still has to land: the button
 * this feeds is the first thing a new person taps, and "try again with a better
 * connection" is not an answer a sample should ever give.
 */
describe("importing the sample portfolio", () => {
  const fresh = async () => {
    const store = MemoryStore();
    const { id } = await store.portfolios.create("Sample portfolio");
    /** Non-null because the id came from `create` one line above. */
    const rows = async () => (await store.portfolios.get(id))!.transactions;
    return { store, id, rows };
  };

  it("lands every row even with nothing reachable", async () => {
    const { store, id, rows } = await fresh();
    const report = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV);

    expect(report.skipped).toEqual([]);
    expect(report.imported).toBeGreaterThanOrEqual(8);
    const transactions = await rows();
    expect(transactions.length).toBe(report.imported);
  });

  it("says so when the euro trades could not be priced", async () => {
    // The cost of having euro holdings at all. With no rate source the three
    // EUR-quoted trades are written at price 0 — a zero cost basis, which is
    // the exact shape of the bug that once held a fifth of a real position at
    // no cost. The app does not hide it: each one is warned about, and the
    // figures a person typed survive in `nativePrice` either way.
    //
    // Pinned rather than fixed, because the alternative is refusing to import
    // a foreign trade until a network appears, which is worse.
    //
    // The fourth warning is the euro dividend. Its amount is the figure a
    // person reads off the row, and with no rate the ledger has none to draw —
    // issue #35 arriving by a different route, so the import says it. A euro
    // *deposit* stays silent: its balance is exact whatever the rate did.
    const { store, id, rows } = await fresh();
    const report = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV);

    expect(report.warnings.length).toBe(4);
    for (const w of report.warnings) expect(w.reason).toContain("EUR");
    expect(report.warnings.some((w) => /income/.test(w.reason))).toBe(true);

    const transactions = await rows();
    const shell = transactions.find((t: { symbol: string }) => t.symbol === "SHELL.AS")!;
    expect(shell.price).toBe(0);
    expect(shell.nativeCurrency).toBe("EUR");
    expect(shell.nativePrice).toBe(30.5);
  });

  it("reads the US listings as shares, from the venue", async () => {
    // The parser leaves `AAPL` as crypto because it carries no exchange suffix
    // (issue #4); the venue column says Nasdaq, and that is what settles it.
    // Getting this wrong is not cosmetic — an equity sent to Binance as
    // `AAPLUSDT` either prices as an unrelated token or not at all.
    const { store, id, rows } = await fresh();
    await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV);

    const transactions = await rows();
    const byKind = (symbol: string) =>
      transactions.find((t: { symbol: string }) => t.symbol === symbol)?.assetType;
    expect(byKind("AAPL")).toBe("equity");
    expect(byKind("MSFT")).toBe("equity");
    expect(byKind("BTC")).toBe("crypto");
    expect(byKind("SOL")).toBe("crypto");
  });

  it("prices the euro trades in dollars when a rate is available", async () => {
    // The path a person with a connection actually takes. One flat EURUSDT
    // close of 1.08 across the window, so the arithmetic is checkable by hand:
    // Shell at 1,830 EUR for 60 shares is 30.50 each, and 30.50 × 1.08 is
    // 32.94. That conversion is what gives `attribution.ts` something to split
    // — without it the euro holdings have no dollar cost to compare against.
    const DAY = 86_400_000;
    const start = Date.UTC(2024, 4, 1);
    const bars: unknown[] = [];
    for (let t = start; t <= Date.UTC(2026, 5, 1); t += DAY) {
      bars.push([t, "1.08", "1.08", "1.08", "1.08", "0"]);
    }

    const { store, id, rows } = await fresh();
    const report = await importDelta(
      store,
      FakeNet({ "api/v3/klines": bars }),
      id,
      SAMPLE_PORTFOLIO_CSV,
    );

    expect(report.warnings).toEqual([]);
    const transactions = await rows();
    const shell = transactions.find((t: { symbol: string }) => t.symbol === "SHELL.AS")!;
    expect(shell.price).toBeCloseTo(32.94, 2);
    // The typed figure is untouched by the conversion — that is the whole point
    // of keeping both.
    expect(shell.nativePrice).toBe(30.5);
    expect(shell.nativeCurrency).toBe("EUR");
  });

  it("adds nothing on a second tap", async () => {
    // The button is one tap with no confirmation, so somebody will press it
    // twice. The importer's own duplicate check is what makes that safe, and
    // this is the sample relying on it rather than on the person being careful.
    const { store, id, rows } = await fresh();
    const first = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV);
    const second = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV);

    expect(second.imported).toBe(0);
    const transactions = await rows();
    expect(transactions.length).toBe(first.imported);
  });
});

/**
 * Refusing a sample that cannot be priced — the decision above, reversed for
 * this one path.
 *
 * The test above pins the lenient behaviour and says why it was chosen:
 * refusing to import a foreign trade until a network appears is worse than
 * writing it at price 0, because what was typed survives in `nativePrice`.
 *
 * **The premise was false, and a real emulator run showed it** (issue #28).
 * Nothing surfaces the zero and nothing repairs it. Holding *values* are
 * recomputed live from quantity x price, so the portfolio screen looks correct;
 * only the stored cost is wrong, and a zero cost basis reads as profit equal to
 * the entire holding — "Shell plc $2,800" with no percentage beside it.
 * Reconnecting does not backfill, and a second load cannot either, because the
 * importer skips rows the portfolio already holds. The damage is permanent and
 * invisible, which is the one combination worse than an error message.
 *
 * So the sample refuses. It is invented data whose only purpose is to
 * demonstrate the app, "needs a connection the first time" is true and
 * survivable, and a demonstration that quietly lies about profit demonstrates
 * the wrong thing. A real file import keeps the lenient behaviour: there,
 * losing somebody's actual transaction is worse than a flagged zero, and they
 * still hold the file.
 */
describe("the sample refuses to load unpriced", () => {
  const fresh = async () => {
    const store = MemoryStore();
    const { id } = await store.portfolios.create("Sample portfolio");
    const rows = async () => (await store.portfolios.get(id))!.transactions;
    return { store, id, rows };
  };

  it("writes nothing at all when a row cannot be priced", async () => {
    const { store, id, rows } = await fresh();
    const report = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV, {
      requireRates: true,
    });

    expect(report.imported).toBe(0);
    expect(await rows()).toEqual([]);
  });

  it("names the rows it could not price, rather than reporting a success", async () => {
    const { store, id } = await fresh();
    const report = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV, {
      requireRates: true,
    });

    expect(report.warnings.length).toBeGreaterThan(0);
    for (const w of report.warnings) expect(w.reason).toContain("EUR");
  });

  /** A half-written portfolio is the failure the rollback existed to prevent. */
  it("leaves no partial ledger behind, so a later attempt starts clean", async () => {
    const { store, id, rows } = await fresh();
    await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV, { requireRates: true });
    expect(await rows()).toEqual([]);

    // Second attempt, still offline: still nothing, still no duplicates waiting
    // to be skipped by the idempotency check.
    const again = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV, {
      requireRates: true,
    });
    expect(again.imported).toBe(0);
    expect(again.duplicates).toBe(0);
    expect(await rows()).toEqual([]);
  });

  /** The lenient path is the default, and this is what protects it. */
  it("still imports leniently without the flag, zeros and all", async () => {
    const { store, id, rows } = await fresh();
    const report = await importDelta(store, FakeNet({}), id, SAMPLE_PORTFOLIO_CSV);
    expect(report.imported).toBeGreaterThanOrEqual(8);
    expect((await rows()).length).toBe(report.imported);
  });
});
