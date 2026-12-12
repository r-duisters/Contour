import { describe, expect, it } from "vitest";
import { NotFoundError, RequestFailedError } from "../errors";
import type { DataClient, NewTransactionInput } from "./data-client";

/**
 * One suite, run against every `DataClient`. `HttpClient` passes it today;
 * Phase 4's `LocalClient` has to pass the same one, which is the only thing
 * that will stop a screen behaving differently inside the APK than it does in
 * a browser.
 *
 * It is written the way `store-contract.ts` is, with one difference forced by
 * the subject: a `Store` starts empty and the suite fills it, but a client has
 * nothing behind it that the suite can write to and then read back. So the
 * fixture below is the *specification of the seed*. Each implementation's test
 * arranges its own world to match — `HttpClient` with a `FakeNet` serving these
 * bodies, `LocalClient` with a `MemoryStore` holding these records — and the
 * assertions are then identical for both.
 *
 * The seed deliberately contains records that fail: `MISSING_PORTFOLIO_ID` does
 * not exist, `GONE_PORTFOLIO_ID` no longer exists and its route cannot say so
 * politely, and `BROKEN_PORTFOLIO_ID` exists but cannot be reached. Three ids
 * rather than one because a missing record and an unreachable one are two
 * different guarantees, and because the delete paths report absence differently
 * from the read paths (see `data-client.ts`).
 */

/** Exists, and every read about it succeeds. */
export const PORTFOLIO_ID = "p-main";
/** Never existed. Reads about it must throw `NotFoundError`. */
export const MISSING_PORTFOLIO_ID = "p-missing";
/** Gone. Deleting it must throw `RequestFailedError` — the routes answer 500. */
export const GONE_PORTFOLIO_ID = "p-gone";
/** Exists on paper, but the call to fetch it fails at transport. */
export const BROKEN_PORTFOLIO_ID = "p-broken";

export const TRANSACTION_ID = "t-1";
export const GONE_TRANSACTION_ID = "t-gone";

/**
 * The world every implementation must be seeded with. Exported so a harness
 * builds its fixtures from the same constants the assertions read, rather than
 * from a copy that can drift out of agreement with them.
 */
export const FIXTURE = {
  portfolio: {
    id: PORTFOLIO_ID,
    name: "Main",
    createdAt: "2026-01-02T00:00:00.000Z",
    updatedAt: "2026-01-03T00:00:00.000Z",
    transactionCount: 2,
  },
  /** Newest first, as `getPortfolio` promises. */
  transactions: [
    {
      id: TRANSACTION_ID,
      portfolioId: PORTFOLIO_ID,
      symbol: "BTCUSDT",
      side: "buy" as const,
      quantity: 0.5,
      price: 40_000,
      fee: 10,
      time: 1_760_000_000_000,
      note: null,
    },
    {
      id: "t-0",
      portfolioId: PORTFOLIO_ID,
      symbol: "ETHUSDT",
      side: "buy" as const,
      quantity: 2,
      price: 2_000,
      fee: 4,
      time: 1_750_000_000_000,
      note: "older",
    },
  ],
  /** What `createPortfolio` is asked for, and what it must answer with. */
  newPortfolioName: "Second",
  newTransaction: {
    symbol: "SOLUSDT",
    side: "buy",
    quantity: 3,
    price: 150,
    fee: 1,
    time: 1_761_000_000_000,
  } satisfies NewTransactionInput,
  currency: "USD" as const,
  totalValue: 24_000,
  range: "1m" as const,
  seriesPoint: { t: 1_760_000_000_000, value: 24_000 },
  changes: { BTCUSDT: 4.5 },
  snapshotDate: "2026-01-01",
  benchmarkKey: "sp500" as const,
  benchmarkFrom: 1_750_000_000_000,
  historySymbol: "BTCUSDT",
  symbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
  /** A symbol nothing has prices for. Not a missing *record*: see the case below. */
  unknownSymbol: "NOTASYMBOL",
  /**
   * The seed has **never had settings written**, which is what a fresh install
   * looks like. `getSettings` must answer `null` for it, and only after
   * `saveSettings` may it answer a row. Seeding it the other way round is how
   * the exception went unpinned: a `LocalClient` calling `getSettings(store)`,
   * which defaults unconditionally, would hand a fresh device a form full of
   * defaults where the browser shows first-run.
   */
  settings: {
    id: 1,
    displayCurrency: "USD" as const,
    equityProvider: "yahoo",
    equityApiKey: null,
    haUrl: "http://ha.local",
    haWebhookId: "contour",
    mqttBrokerUrl: null,
    mqttTopicPrefix: null,
    privateCoinPrices: true,
  },
  /**
   * The whole row, written in one go. It used to be `{ displayCurrency: "USD" }`
   * and the assertion still expected every other field of `settings` back,
   * which only a mocked server could answer: a store-backed implementation
   * starting from an unwritten row (as the case above requires) has no
   * `haUrl` to hand back. Saving everything the assertion checks is the same
   * test for `HttpClient` and a satisfiable one for anything else.
   */
  settingsPatch: {
    displayCurrency: "USD" as const,
    equityProvider: "yahoo",
    equityApiKey: null,
    haUrl: "http://ha.local",
    haWebhookId: "contour",
    mqttBrokerUrl: null,
    mqttTopicPrefix: null,
    /*
     * `true`, and not `false`, for a reason worth keeping.
     *
     * The default is `false`. A patch written as `false` round-trips
     * identically whether it was saved or silently dropped — and it *was*
     * dropped: `settings.ts` trims a patch to an allowlist of keys, and a new
     * field that is not on the list never reaches the store. This assertion
     * passed anyway, and the live PUT saved nothing. A fixture whose value
     * equals the default cannot test that it was written.
     */
    privateCoinPrices: true,
  },
  csv: "Date,Type,Base amount\n",
  importReport: { imported: 3, duplicates: 1, skipped: [], warnings: [], audit: [] },
  /** What a CSV import into `PORTFOLIO_ID` has left behind. */
  clearedCount: 3,
  /**
   * A backup the parser accepts. It was missing both `version` and
   * `exportedAt` while `HttpClient` was the only implementation — `FakeNet`
   * hands the literal straight back without reading it — and the first client
   * that actually called `restore()` rejected it as unreadable. A fixture named
   * "backup" that no reader would accept is a case that tests nothing, and it
   * meant the good and the bad backup were reaching the same branch.
   */
  backup:
    '{"version":1,"exportedAt":"2026-01-02T00:00:00.000Z",' +
    '"portfolio":{"name":"Main","transactions":[]}}',
  /** Unreadable: `restoreBackup` must reject it. */
  badBackup: "not json at all",
  restored: { id: "p-restored", name: "Main (restored)", restored: 7 },
};

/**
 * What an implementation claims it can do beyond the required surface. Declared
 * rather than probed: a suite that skipped a method when it was missing would
 * pass identically for an implementation that forgot to write it.
 */
export type ClientCapabilities = {
  /**
   * Whether `sendTestNotification` is offered at all — see the rule in
   * `data-client.ts`. `HttpClient` claims it; anything with no server behind it
   * must not.
   */
  testNotifications: boolean;
  /**
   * Whether alerts are offered at all.
   *
   * An alert is only worth having if something can dispatch it, and dispatch
   * needs Home Assistant, web-push or FCM. A build with no server behind it
   * must claim `false`, and the case below then asserts the methods are
   * *absent* — so "this client has no alerts" is a fact the suite states
   * rather than a test it quietly skips.
   */
  alerts: boolean;
  /**
   * Whether this client's reads are *computed* rather than replayed.
   *
   * `HttpClient` is exercised through a `FakeNet` that hands `FIXTURE` back
   * verbatim, so the exact arrays below are meaningful for it: they pin the
   * parsing, the envelope unwrapping and the field names. `LocalClient` runs
   * the real services, and several of those figures are unreachable by
   * construction — `FIXTURE.seriesPoint` is anchored to a fixed timestamp
   * while the service anchors its window to "now"; `FIXTURE.importReport`
   * claims three imported rows from a CSV that is a header and nothing else;
   * `FIXTURE.restored` claims seven from a backup holding none.
   *
   * Rather than can those answers — which is what the retired `StubClient`
   * did, making the assertion vacuous exactly where it looked strongest — a
   * computed client is held to the shape and the record semantics, and the
   * arithmetic is left to `../services/*.test.ts`, which is where the inputs
   * are actually stated. The stub's own header asked Phase 4 to do this.
   */
  computedReads?: boolean;
};

export function runDataClientContract(
  name: string,
  makeClient: () => DataClient,
  capabilities: ClientCapabilities,
): void {
  describe(`${name} satisfies the DataClient contract`, () => {
    /* ---------------------------------------------------------- portfolios */

    it("lists portfolios with their transaction counts", async () => {
      const list = await makeClient().listPortfolios();
      expect(list).toEqual([
        {
          id: FIXTURE.portfolio.id,
          name: FIXTURE.portfolio.name,
          createdAt: FIXTURE.portfolio.createdAt,
          transactionCount: FIXTURE.portfolio.transactionCount,
        },
      ]);
    });

    it("reads one portfolio with its transactions newest-first", async () => {
      const detail = await makeClient().getPortfolio(PORTFOLIO_ID);
      expect(detail.id).toBe(PORTFOLIO_ID);
      expect(detail.name).toBe(FIXTURE.portfolio.name);
      expect(detail.transactions.map((t) => t.time)).toEqual([
        FIXTURE.transactions[0]!.time,
        FIXTURE.transactions[1]!.time,
      ]);
      // ms numbers, not ISO strings and not BigInt — the same promise the
      // Store contract makes, carried across this boundary unchanged.
      expect(typeof detail.transactions[0]!.time).toBe("number");
    });

    it("creates a portfolio under the name it was given", async () => {
      const created = await makeClient().createPortfolio(FIXTURE.newPortfolioName);
      expect(created.name).toBe(FIXTURE.newPortfolioName);
      expect(created.id).toBeTruthy();
    });

    it("deletes a portfolio", async () => {
      await expect(makeClient().deletePortfolio(PORTFOLIO_ID)).resolves.toBeUndefined();
    });

    /* -------------------------------------------------------- transactions */

    it("adds a transaction and hands back what was stored", async () => {
      const tx = await makeClient().addTransaction(PORTFOLIO_ID, FIXTURE.newTransaction);
      expect(tx.symbol).toBe(FIXTURE.newTransaction.symbol);
      expect(tx.quantity).toBe(FIXTURE.newTransaction.quantity);
      expect(tx.time).toBe(FIXTURE.newTransaction.time);
      expect(tx.id).toBeTruthy();
    });

    it("keeps the currency a price was quoted in", async () => {
      // The importer has always recorded this; a manual entry could not, and
      // its price silently meant USD. Both implementations must agree, which
      // is the whole reason this lives in the contract and not in one client's
      // own suite.
      const tx = await makeClient().addTransaction(PORTFOLIO_ID, {
        ...FIXTURE.newTransaction,
        nativeCurrency: "EUR", nativePrice: 2000, nativeFee: 10,
      });
      expect(tx.nativeCurrency).toBe("EUR");
      expect(tx.nativePrice).toBe(2000);
    });

    it("records income as cash against its source, converting nothing", async () => {
      // A cash row is worth one unit of itself. `usdRateOn` must not have been
      // asked to convert it — FakeNet throws on an unmatched URL, so a rate
      // lookup that happened anyway fails this outright rather than quietly
      // storing a euro balance as a dollar one.
      const tx = await makeClient().addTransaction(PORTFOLIO_ID, {
        ...FIXTURE.newTransaction,
        symbol: "EUR", assetType: "cash", side: "income", quantity: 120,
        price: 0, fee: 0, nativeCurrency: "EUR", nativePrice: 1,
        sourceSymbol: "SHELL.AS",
      });
      expect(tx.side).toBe("income");
      expect(tx.sourceSymbol).toBe("SHELL.AS");
      expect(tx.quantity).toBe(120);
    });

    it("reads the ledger in the display currency, newest first", async () => {
      // FIXTURE.currency is USD, so the conversion is the identity here and
      // this case pins shape, order and the dropped native fields only. That
      // the arithmetic is right (a EUR 2,500 buy reading EUR 2,500) is proved
      // in `services/ledger.test.ts`, where the currency is EUR and the rates
      // are scripted. A green contract is not a proved conversion.
      const ledger = await makeClient().getDisplayTransactions(PORTFOLIO_ID);
      expect(ledger.currency).toBe(FIXTURE.currency);
      expect(ledger.transactions.map((t) => t.id)).toEqual([TRANSACTION_ID, "t-0"]);
      const [newest, older] = ledger.transactions;
      expect(newest).toMatchObject({
        quantity: 0.5, price: 40_000, fee: 10, time: FIXTURE.transactions[0]!.time, side: "buy",
      });
      expect(older).toMatchObject({ quantity: 2, price: 2_000, fee: 4, side: "buy" });
      // A display row carries no native figure to be mistaken for the real one.
      expect(newest).not.toHaveProperty("nativePrice");
      expect(newest).not.toHaveProperty("nativeCurrency");
    });

    it("throws NotFoundError when asked for the ledger of a portfolio that does not exist", async () => {
      await expect(makeClient().getDisplayTransactions(MISSING_PORTFOLIO_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it("lists the currencies an asset can be priced in", async () => {
      const quotes = await makeClient().listQuotes("ETH");
      expect(quotes).toContain("USDT");
    });

    it("reads back a transaction's native figures by id", async () => {
      // `getTransaction` is the stored row, for an edit form to load. The
      // display ledger above deliberately carries no native figure; this is
      // the one read that does, and the reason that rule can stand.
      const client = makeClient();
      const added = await client.addTransaction(PORTFOLIO_ID, {
        ...FIXTURE.newTransaction,
        nativeCurrency: "EUR", nativePrice: 2000, nativeFee: 10,
      });
      const tx = await client.getTransaction(added.id);
      expect(tx.id).toBe(added.id);
      expect(tx.nativeCurrency).toBe("EUR");
      expect(tx.nativePrice).toBe(2000);
      expect(tx.nativeFee).toBe(10);
      expect(tx.assetType).toBe("crypto");
    });

    it("throws NotFoundError for an unknown transaction id", async () => {
      await expect(makeClient().getTransaction("nope")).rejects.toBeInstanceOf(NotFoundError);
    });

    it("applies a figures patch and leaves the rest of the row alone", async () => {
      // A USD row (no native currency), so the reconversion is at a rate of
      // one and needs no exchange-rate feed. The conversion at a real rate is
      // proved in `services/transactions.test.ts`.
      const client = makeClient();
      const added = await client.addTransaction(PORTFOLIO_ID, FIXTURE.newTransaction);
      await expect(client.updateTransaction(added.id, { nativePrice: 39_000 })).resolves.toBeUndefined();
      const tx = await client.getTransaction(added.id);
      expect(tx.nativePrice).toBe(39_000);
      expect(tx.price).toBe(39_000);
      expect(tx).toMatchObject({
        symbol: FIXTURE.newTransaction.symbol,
        side: FIXTURE.newTransaction.side,
        time: FIXTURE.newTransaction.time,
        quantity: FIXTURE.newTransaction.quantity,
        sourceSymbol: null,
      });
    });

    it("refuses a row it cannot convert, as RequestFailedError and never NotFoundError", async () => {
      // A row quoted in a currency no feed will price. Storing it would mean
      // writing a USD cost of zero, which reads as profit equal to the whole
      // position and is repaired by nothing — issue #28, found on a phone with
      // the network switched off.
      //
      // This asserted the *patch* until that change, because a euro row could
      // be created in a world with no euro rate and only the later conversion
      // failed. It cannot now: the refusal moved to where the row is first
      // written, which is the earliest point either implementation knows.
      // Patch-time refusal is still real — a row stored while a feed was up
      // and edited after it went down — and is pinned in
      // `services/transactions.test.ts`, where the rate source can be taken
      // away between the two calls. A client contract cannot express that:
      // `HttpClient`'s world is a canned server, not a service.
      //
      // Not `NotFoundError`, whatever the cause: a screen would tell somebody
      // their transaction is gone because a price feed was down.
      const client = makeClient();
      const failure = await client.addTransaction(PORTFOLIO_ID, {
        ...FIXTURE.newTransaction,
        nativeCurrency: "ZWL", nativePrice: 2000, nativeFee: 10,
      }).then(() => null, (e: unknown) => e);

      expect(failure).toBeInstanceOf(RequestFailedError);
      expect(failure).not.toBeInstanceOf(NotFoundError);
      expect((failure as RequestFailedError).message).toBeTruthy();
    });

    it("deletes a transaction", async () => {
      await expect(makeClient().deleteTransaction(TRANSACTION_ID)).resolves.toBeUndefined();
    });

    /* ------------------------------------------------------------ the money */

    it("values a portfolio in its display currency", async () => {
      const valuation = await makeClient().getValuation(PORTFOLIO_ID);
      expect(valuation.currency).toBe(FIXTURE.currency);
      expect(valuation.totals.value).toBe(FIXTURE.totalValue);
      expect(valuation.holdings.length).toBeGreaterThan(0);
    });

    it("returns a value series for a range", async () => {
      const series = await makeClient().getSeries(PORTFOLIO_ID, FIXTURE.range);
      expect(series.range).toBe(FIXTURE.range);
      if (capabilities.computedReads) {
        // `FIXTURE.seriesPoint` is anchored to a fixed timestamp while the
        // service anchors its window to "now", so that exact array is
        // unreachable. What *is* stateable is that the series agrees with the
        // valuation: the last point is the portfolio as it stands, and a
        // client returning a plausible but wrong series fails on it. Checking
        // shape alone would not have.
        expect(series.series.length).toBeGreaterThan(0);
        for (const p of series.series) {
          expect(typeof p.t).toBe("number");
          expect(typeof p.value).toBe("number");
        }
        const last = series.series[series.series.length - 1]!;
        const now = await makeClient().getValuation(PORTFOLIO_ID);
        expect(last.value).toBeCloseTo(now.totals.value, 6);
      } else {
        expect(series.series).toEqual([FIXTURE.seriesPoint]);
      }
    });

    it("returns per-asset changes for a range", async () => {
      const changes = await makeClient().getChanges(PORTFOLIO_ID, FIXTURE.range);
      expect(changes.range).toBe(FIXTURE.range);
      if (capabilities.computedReads) {
        // Keyed by something actually held, not merely an object. An empty
        // map would satisfy `typeof`, and an empty map is what a client that
        // never asked would return.
        const held = (await makeClient().getValuation(PORTFOLIO_ID)).holdings.map((h) => h.symbol);
        for (const symbol of Object.keys(changes.changes)) {
          expect(held).toContain(symbol);
        }
      } else {
        expect(changes.changes).toEqual(FIXTURE.changes);
      }
    });

    it("returns insights", async () => {
      const insights = await makeClient().getInsights(PORTFOLIO_ID);
      expect(insights.currency).toBe(FIXTURE.currency);
      expect(insights.byYear.length).toBeGreaterThan(0);
    });

    it("returns a snapshot for one date", async () => {
      const snapshot = await makeClient().getSnapshot(PORTFOLIO_ID, FIXTURE.snapshotDate);
      expect(snapshot.date).toBe(FIXTURE.snapshotDate);
      expect(snapshot.total).toBe(FIXTURE.totalValue);
    });

    it("returns a benchmark rebased over the window it was given", async () => {
      const bench = await makeClient().getBenchmark({
        key: FIXTURE.benchmarkKey,
        from: FIXTURE.benchmarkFrom,
        portfolioId: PORTFOLIO_ID,
        opening: 100,
      });
      expect(bench.key).toBe(FIXTURE.benchmarkKey);
      expect(bench.points.length).toBeGreaterThan(0);
    });

    it("returns price history for one symbol", async () => {
      const history = await makeClient().getHistory(FIXTURE.historySymbol, "crypto", FIXTURE.range);
      expect(history.range).toBe(FIXTURE.range);
      expect(history.bars.length).toBeGreaterThan(0);
    });

    /* ------------------------------------------------------------ reference */

    it("lists tradable symbols", async () => {
      await expect(makeClient().listSymbols()).resolves.toEqual(FIXTURE.symbols);
    });

    it("finds an asset by name or ticker, in both worlds", async () => {
      const hits = await makeClient().searchAssets("eth");
      expect(hits.length).toBeGreaterThan(0);
      for (const hit of hits) {
        expect(typeof hit.symbol).toBe("string");
        expect(hit.symbol.length).toBeGreaterThan(0);
        // The kind decides which price path answers for it later. A hit
        // without one is a page that cannot be drawn.
        expect(["crypto", "equity"]).toContain(hit.assetType);
      }
    });

    it("answers an empty search with nothing, rather than an error", async () => {
      // An empty box is not a failure, and a one-letter query matches most of
      // the market. Both are `[]`, and neither costs a request.
      await expect(makeClient().searchAssets("")).resolves.toEqual([]);
      await expect(makeClient().searchAssets(" a ")).resolves.toEqual([]);
    });

    it("returns background for one asset", async () => {
      const info = await makeClient().getAssetInfo(FIXTURE.historySymbol, "crypto");
      expect(info.symbol).toBe(FIXTURE.historySymbol);
    });

    it("treats a symbol with no data as empty, not as a missing record", async () => {
      // A symbol is not a record this app owns, so "no prices for it" is a thin
      // answer rather than a `NotFoundError` — the asset page draws an empty
      // chart beside a real position. Pinned because `HttpClient` maps 404 to
      // `NotFoundError` for the record-addressed calls, and an implementation
      // that extended that to symbols would blank the page instead.
      const history = await makeClient().getHistory(FIXTURE.unknownSymbol, "crypto", FIXTURE.range);
      expect(history.bars).toEqual([]);
    });

    /* ------------------------------------------------------------- settings */

    it("answers null for settings that were never written, not a row of defaults", async () => {
      // The third of the interface's three departures from "a missing record
      // throws", and the only one a user meets on the first launch of the app.
      // `store.settings.exists()` is the port that makes it answerable without
      // a `Store` handing back defaults first.
      await expect(makeClient().getSettings()).resolves.toBeNull();
    });

    it("saves settings and answers with the saved row", async () => {
      const saved = await makeClient().saveSettings(FIXTURE.settingsPatch);
      expect(saved).toEqual(FIXTURE.settings);
    });

    it("reads back settings once they have been written", async () => {
      const client = makeClient();
      await client.saveSettings(FIXTURE.settingsPatch);
      await expect(client.getSettings()).resolves.toEqual(FIXTURE.settings);
    });

    /* -------------------------------------------------------------- markets */

    it("returns a market board for each category", async () => {
      // The board is a browsing surface, not a record this app owns: it has no
      // id to be missing, so the only promises worth pinning are its shape and
      // that both categories answer at all.
      for (const category of ["crypto", "stocks"] as const) {
        const board = await makeClient().getMarkets(category);
        expect(Array.isArray(board.up)).toBe(true);
        expect(Array.isArray(board.down)).toBe(true);
        expect(Array.isArray(board.largest)).toBe(true);
        expect(typeof board.at).toBe("number");
      }
    });

    it("answers an index by slug, and NotFoundError for one it does not know", async () => {
      const client = makeClient();
      const detail = await client.getIndex("aex");
      expect(detail.meta.name.length).toBeGreaterThan(0);
      expect(Array.isArray(detail.constituents)).toBe(true);
      // The one Markets method that names a record, so the one that can miss.
      await expect(client.getIndex("no-such-index")).rejects.toBeInstanceOf(NotFoundError);
    });

    it("offers a test notification exactly when it claims the capability", async () => {
      // Both directions, because the point of the rule in `data-client.ts` is
      // that a capability a platform lacks is *absent*, not present-and-
      // throwing. Skipping the assertion when the method is missing would let
      // an implementation that merely forgot to write it pass.
      const client = makeClient();
      if (!capabilities.testNotifications) {
        expect(client.sendTestNotification).toBeUndefined();
        return;
      }
      expect(typeof client.sendTestNotification).toBe("function");
      await expect(client.sendTestNotification!()).resolves.toBeUndefined();
    });

    /* ---------------------------------------------------------------- alerts */

    it("offers alerts, or does not, matching what it claims", async () => {
      const client = makeClient();
      if (!capabilities.alerts) {
        // Both directions, deliberately. A suite that only checked the
        // present case would pass for a client that had quietly grown them.
        expect(client.listAlerts).toBeUndefined();
        expect(client.createAlert).toBeUndefined();
        expect(client.deleteAlert).toBeUndefined();
        expect(client.setAlertEnabled).toBeUndefined();
        return;
      }
      expect(typeof client.listAlerts).toBe("function");
      expect(typeof client.createAlert).toBe("function");
      expect(typeof client.deleteAlert).toBe("function");
      expect(typeof client.setAlertEnabled).toBe("function");
      await expect(client.listAlerts!()).resolves.toBeInstanceOf(Array);
    });

    it("creates a price target and hands back what was stored", async () => {
      if (!capabilities.alerts) return;
      const made = await makeClient().createAlert!({
        symbol: "BTCUSDT",
        assetType: "crypto",
        direction: "above",
        price: 100_000,
      });
      expect(made.id).toBeTruthy();
      expect(made.symbol).toBe("BTCUSDT");
      // The kind travels: without it the evaluator prices a share through
      // Binance and the alert never fires — see #19.
      expect(made.assetType).toBe("crypto");
    });

    it("pauses an alert and lets it back on, without forgetting the rule", async () => {
      if (!capabilities.alerts) return;
      const client = makeClient();
      const made = await client.createAlert!({
        symbol: "SOLUSDT", assetType: "crypto", direction: "above", price: 500,
      });
      expect(made.enabled).toBe(true);

      const paused = await client.setAlertEnabled!(made.id, false);
      expect(paused.id).toBe(made.id);
      expect(paused.enabled).toBe(false);
      // The rule survives being switched off: pausing is not a soft delete,
      // and what it was watching has to come back unchanged.
      expect(paused.symbol).toBe(made.symbol);
      expect(paused.params).toEqual(made.params);

      const back = await client.setAlertEnabled!(made.id, true);
      expect(back.enabled).toBe(true);

      // And it is the stored row that changed, not just the answer.
      const listed = (await client.listAlerts!()).find((a) => a.id === made.id);
      expect(listed?.enabled).toBe(true);
    });

    it("creates a rule that watches every holding rather than one symbol", async () => {
      if (!capabilities.alerts) return;
      const made = await makeClient().createAlert!({
        kind: "pct_move",
        portfolioId: PORTFOLIO_ID,
        threshold: 5,
      });
      // No symbol is the shape that means "everything": `expandRules` reads
      // exactly this to decide whether to resolve the portfolio's holdings.
      expect(made.symbol).toBe(null);
      expect(made.portfolioId).toBe(PORTFOLIO_ID);
      expect(made.params).toMatchObject({ threshold: 5 });
    });

    it("removes one it made", async () => {
      if (!capabilities.alerts) return;
      const client = makeClient();
      const made = await client.createAlert!({
        symbol: "ETHUSDT", assetType: "crypto", direction: "below", price: 1000,
      });
      await expect(client.deleteAlert!(made.id)).resolves.toBeUndefined();
    });

    /* --------------------------------------------------- import and restore */

    it("imports a CSV and reports what it did", async () => {
      const report = await makeClient().importCsv(PORTFOLIO_ID, FIXTURE.csv);
      if (capabilities.computedReads) {
        // `FIXTURE.csv` is a header and no rows, so a real importer reports
        // nothing imported. The shape is what this case can state; what the
        // parser does with real rows is `delta-csv.test.ts`'s subject.
        expect(typeof report.imported).toBe("number");
        expect(typeof report.duplicates).toBe("number");
        expect(Array.isArray(report.skipped)).toBe(true);
        expect(Array.isArray(report.warnings)).toBe(true);
      } else {
        expect(report).toEqual(FIXTURE.importReport);
      }
    });

    it("previews an import without writing it", async () => {
      // The distinction the upload flow depends on: a dry run must report what
      // *would* happen and leave the portfolio exactly as it found it.
      const client = makeClient();
      const before = (await client.getPortfolio(PORTFOLIO_ID)).transactions.length;
      const report = await client.importCsv(PORTFOLIO_ID, FIXTURE.csv, { dryRun: true });
      expect(report.previewed).toBe(true);
      expect(Array.isArray(report.audit)).toBe(true);
      await expect(
        client.getPortfolio(PORTFOLIO_ID).then((p) => p.transactions.length),
      ).resolves.toBe(before);
    });

    it("clears imported transactions and reports how many", async () => {
      const cleared = await makeClient().clearImported(PORTFOLIO_ID);
      if (capabilities.computedReads) {
        // The seeded rows carry no `delta-import` note, so a real clear-out
        // finds none of them. That it answers a count at all, and `0` for an
        // unknown portfolio below, is what the interface promises.
        expect(typeof cleared).toBe("number");
      } else {
        expect(cleared).toBe(FIXTURE.clearedCount);
      }
    });

    it("hands back a file with a name, in every format", async () => {
      // Required of both, not optional: both platforms can produce bytes.
      // What differs is what happens to them afterwards, and that is the
      // screen's problem — a download on the web, the share sheet on a device.
      const client = makeClient();
      for (const format of ["json", "csv", "ghostfolio"] as const) {
        const file = await client.exportFile(PORTFOLIO_ID, format);
        expect(file.filename).toMatch(/\.(json|csv)$/);
        expect(file.body.length).toBeGreaterThan(0);
      }
    });

    it("restores a backup into a new portfolio", async () => {
      const restored = await makeClient().restoreBackup(FIXTURE.backup);
      if (capabilities.computedReads) {
        // Loosened exactly as the retired stub's header asked Phase 4 to do:
        // `FIXTURE.restored` pins `id: "p-restored"` and `restored: 7` against
        // a backup literal holding no transactions, which only a mock can
        // produce. An id came back, and as many rows as the backup held.
        expect(restored.id).toBeTruthy();
        expect(restored.restored).toBe(
          JSON.parse(FIXTURE.backup).portfolio.transactions.length,
        );
      } else {
        expect(restored).toEqual(FIXTURE.restored);
      }
    });

    it("rejects an unreadable backup with a typed error", async () => {
      await expect(makeClient().restoreBackup(FIXTURE.badBackup)).rejects.toBeInstanceOf(
        RequestFailedError,
      );
    });

    /* ------------------------------------------------- a record that is gone */

    it("throws NotFoundError, not null, for every read of a portfolio that does not exist", async () => {
      const client = makeClient();
      const reads: Promise<unknown>[] = [
        client.getPortfolio(MISSING_PORTFOLIO_ID),
        client.getValuation(MISSING_PORTFOLIO_ID),
        client.getSeries(MISSING_PORTFOLIO_ID, FIXTURE.range),
        client.getChanges(MISSING_PORTFOLIO_ID, FIXTURE.range),
        client.getInsights(MISSING_PORTFOLIO_ID),
        client.getSnapshot(MISSING_PORTFOLIO_ID, FIXTURE.snapshotDate),
      ];
      for (const read of reads) {
        await expect(read).rejects.toBeInstanceOf(NotFoundError);
      }
    });

    it("throws NotFoundError when writing into a portfolio that does not exist", async () => {
      const client = makeClient();
      await expect(
        client.addTransaction(MISSING_PORTFOLIO_ID, FIXTURE.newTransaction),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(client.importCsv(MISSING_PORTFOLIO_ID, FIXTURE.csv)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it("clears nothing, rather than throwing, for a portfolio that does not exist", async () => {
      // The one place absence is a number. `DELETE …/import` answers
      // `{ deleted: 0 }` either way, so both implementations must agree to
      // report the same nothing.
      await expect(makeClient().clearImported(MISSING_PORTFOLIO_ID)).resolves.toBe(0);
    });

    it("fails a delete of something already gone with RequestFailedError", async () => {
      // Not `NotFoundError`: those routes answer 500 for an unknown id and no
      // client can tell that from a database that fell over.
      const client = makeClient();
      await expect(client.deletePortfolio(GONE_PORTFOLIO_ID)).rejects.toBeInstanceOf(
        RequestFailedError,
      );
      await expect(client.deleteTransaction(GONE_TRANSACTION_ID)).rejects.toBeInstanceOf(
        RequestFailedError,
      );
    });

    /* --------------------------------------------------- a failure in transit */

    it("surfaces an unreachable backend as RequestFailedError, never as undefined", async () => {
      const promise = makeClient().getValuation(BROKEN_PORTFOLIO_ID);
      await expect(promise).rejects.toBeInstanceOf(RequestFailedError);
      // The screens show what went wrong; an empty message reduces every
      // failure to the same blank banner.
      await expect(promise).rejects.toSatisfy(
        (e: Error) => e.message.length > 0,
        "the error carries a message",
      );
    });

    /* ------------------------------------------------- refused vs unreachable */

    it("marks a refused request — a response came back and said no — with kind: \"refused\"", async () => {
      // A 500 on delete and a 400 on restore are both "someone answered and it
      // was a failure", the same `kind` regardless of status code.
      const client = makeClient();
      await expect(client.deletePortfolio(GONE_PORTFOLIO_ID)).rejects.toMatchObject({
        kind: "refused",
      });
      await expect(client.restoreBackup(FIXTURE.badBackup)).rejects.toMatchObject({
        kind: "refused",
      });
    });

    it("marks an unreachable request — no response came back at all — with kind: \"unreachable\"", async () => {
      await expect(makeClient().getValuation(BROKEN_PORTFOLIO_ID)).rejects.toMatchObject({
        kind: "unreachable",
      });
    });
  });
}
