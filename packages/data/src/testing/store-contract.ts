import { beforeEach, describe, expect, it } from "vitest";
import type { NewTransaction, Store } from "../ports/store";

/**
 * One suite, run against every `Store` implementation. Phase 4 replaces Prisma
 * with SQLite-on-device; the only thing that will keep the swap honest is a
 * behavioural description that neither implementation authored.
 *
 * The contract deliberately says nothing about `venue`: the current Prisma
 * schema has no column for it (see the note in `prisma-store.ts`), so asserting
 * a round-trip would encode a lie rather than expose one.
 */
export function runStoreContract(name: string, makeStore: () => Promise<Store>): void {
  describe(`${name} satisfies the Store contract`, () => {
    let store: Store;

    beforeEach(async () => {
      store = await makeStore();
    });

    function tx(partial: Partial<NewTransaction> = {}): NewTransaction {
      return {
        symbol: "BTCUSDT",
        assetType: "crypto",
        side: "buy",
        quantity: 1,
        price: 30_000,
        fee: 5,
        time: 1_700_000_000_000,
        nativeCurrency: null,
        nativePrice: null,
        nativeFee: null,
        sourceSymbol: null,
        note: null,
        ...partial,
      };
    }

    it("lists a portfolio it has created", async () => {
      const created = await store.portfolios.create("Main");
      expect(created.name).toBe("Main");
      const list = await store.portfolios.list();
      expect(list).toHaveLength(1);
      expect(list.map((p) => p.id)).toContain(created.id);
      expect(list.find((p) => p.id === created.id)?.name).toBe("Main");
    });

    it("stamps createdAt and updatedAt on create, and advances updatedAt (not createdAt) on rename", async () => {
      const created = await store.portfolios.create("Main");
      expect(created.updatedAt).toBe(created.createdAt);

      // A real clock can tick between create and rename, so this only pins
      // direction, not a minimum delta.
      const renamed = await store.portfolios.rename(created.id, "Retirement");
      expect(renamed.createdAt).toBe(created.createdAt);
      expect(renamed.updatedAt).toBeGreaterThanOrEqual(created.updatedAt);
    });

    it("renames a portfolio", async () => {
      const created = await store.portfolios.create("Main");
      const renamed = await store.portfolios.rename(created.id, "Retirement");
      expect(renamed.name).toBe("Retirement");
      expect((await store.portfolios.get(created.id))?.name).toBe("Retirement");
    });

    it("returns null for an unknown portfolio rather than throwing", async () => {
      await expect(store.portfolios.get("does-not-exist")).resolves.toBeNull();
    });

    it("includes transactions ordered by time ascending", async () => {
      const p = await store.portfolios.create("Main");
      await store.transactions.add(p.id, tx({ time: 3_000, note: "third" }));
      await store.transactions.add(p.id, tx({ time: 1_000, note: "first" }));
      await store.transactions.add(p.id, tx({ time: 2_000, note: "second" }));
      const loaded = await store.portfolios.get(p.id);
      expect(loaded?.transactions.map((t) => t.note)).toEqual(["first", "second", "third"]);
    });

    it("returns timestamps as numbers, not BigInt or Date", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx());
      expect(typeof added.time).toBe("number");
      expect(typeof p.createdAt).toBe("number");
      const loaded = await store.portfolios.get(p.id);
      expect(typeof loaded!.createdAt).toBe("number");
      expect(typeof loaded!.transactions[0]!.time).toBe("number");
    });

    it("cascades a portfolio removal to its transactions", async () => {
      const p = await store.portfolios.create("Main");
      const other = await store.portfolios.create("Other");
      await store.transactions.add(p.id, tx());
      await store.transactions.add(other.id, tx());
      await store.portfolios.remove(p.id);
      expect(await store.portfolios.get(p.id)).toBeNull();
      expect(await store.portfolios.list()).toHaveLength(1);
      expect((await store.portfolios.get(other.id))?.transactions).toHaveLength(1);
    });

    it("stores a transaction and gives it an id", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(
        p.id,
        tx({ symbol: "ETHUSDT", assetType: "crypto", side: "sell", quantity: 2, price: 1_800, fee: 1.5, note: "hi" }),
      );
      expect(added.id).toBeTruthy();
      expect(added.portfolioId).toBe(p.id);
      expect(added).toMatchObject({
        symbol: "ETHUSDT",
        assetType: "crypto",
        side: "sell",
        quantity: 2,
        price: 1_800,
        fee: 1.5,
        note: "hi",
      });
      const loaded = await store.portfolios.get(p.id);
      expect(loaded?.transactions).toHaveLength(1);
      expect(loaded?.transactions[0]!.id).toBe(added.id);
    });

    it("reports how many rows addMany inserted", async () => {
      const p = await store.portfolios.create("Main");
      const n = await store.transactions.addMany(p.id, [tx({ time: 1 }), tx({ time: 2 }), tx({ time: 3 })]);
      expect(n).toBe(3);
      expect((await store.portfolios.get(p.id))?.transactions).toHaveLength(3);
    });

    it("counts transactions per portfolio in one aggregate, omitting a portfolio with none", async () => {
      const a = await store.portfolios.create("A");
      const b = await store.portfolios.create("B");
      const empty = await store.portfolios.create("Empty");
      await store.transactions.addMany(a.id, [tx({ time: 1 }), tx({ time: 2 }), tx({ time: 3 })]);
      await store.transactions.add(b.id, tx());

      const counts = await store.transactions.countByPortfolio();

      expect(counts[a.id]).toBe(3);
      expect(counts[b.id]).toBe(1);
      expect(counts[empty.id]).toBeUndefined();
    });

    it("reads one transaction by id, with native figures and numeric time", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, {
        symbol: "BTC", assetType: "crypto", side: "buy", quantity: 0.5, price: 40000,
        fee: 10, time: 1764547200000, nativeCurrency: "EUR", nativePrice: 37000,
        nativeFee: 9, sourceSymbol: null, note: null,
      });
      const got = await store.transactions.get(added.id);
      expect(got).not.toBeNull();
      expect(got!.nativeCurrency).toBe("EUR");
      expect(got!.nativeFee).toBe(9);
      expect(typeof got!.time).toBe("number");
      expect(got!.time).toBe(1764547200000);
    });

    it("returns null for an unknown transaction rather than throwing", async () => {
      expect(await store.transactions.get("nope")).toBeNull();
    });

    it("applies a partial patch and leaves the other fields alone", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx({ quantity: 1, price: 30_000, note: "keep" }));
      const updated = await store.transactions.update(added.id, { quantity: 4 });
      expect(updated.quantity).toBe(4);
      expect(updated.price).toBe(30_000);
      expect(updated.note).toBe("keep");
      expect(updated.symbol).toBe("BTCUSDT");
    });

    it("removes exactly one transaction", async () => {
      const p = await store.portfolios.create("Main");
      const a = await store.transactions.add(p.id, tx({ time: 1 }));
      await store.transactions.add(p.id, tx({ time: 2 }));
      await store.transactions.remove(a.id);
      const left = (await store.portfolios.get(p.id))!.transactions;
      expect(left).toHaveLength(1);
      expect(left[0]!.id).not.toBe(a.id);
    });

    it("removes a named set of transactions in one call and reports how many", async () => {
      const p = await store.portfolios.create("Main");
      await store.transactions.addMany(p.id, [tx({ time: 1 }), tx({ time: 2 }), tx({ time: 3 })]);
      const rows = (await store.portfolios.get(p.id))!.transactions;
      const removed = await store.transactions.removeMany([rows[0]!.id, rows[2]!.id]);
      expect(removed).toBe(2);
      const left = (await store.portfolios.get(p.id))!.transactions;
      expect(left.map((t) => t.id)).toEqual([rows[1]!.id]);
    });

    /**
     * Deliberately unlike `remove`, which throws on an unknown id. `removeMany`
     * is the "delete this set" primitive a clear-out is built on, and its
     * caller has just read the ids it is passing: a row that vanished in
     * between is the outcome asked for, not an error. Both stores must agree,
     * and the count is of rows actually deleted, never of ids handed in.
     */
    it("skips an id that does not exist, counting only what it deleted", async () => {
      const p = await store.portfolios.create("Main");
      const row = await store.transactions.add(p.id, tx());
      expect(await store.transactions.removeMany([row.id, "no-such-id"])).toBe(1);
      expect((await store.portfolios.get(p.id))!.transactions).toEqual([]);
      expect(await store.transactions.removeMany(["no-such-id"])).toBe(0);
    });

    it("treats an empty id list as a no-op", async () => {
      const p = await store.portfolios.create("Main");
      await store.transactions.add(p.id, tx());
      expect(await store.transactions.removeMany([])).toBe(0);
      expect((await store.portfolios.get(p.id))!.transactions).toHaveLength(1);
    });

    /**
     * `id IN (...)` binds one SQLite variable per id, so a list long enough to
     * pass the driver's parameter ceiling has to be split. 1200 is past the
     * conservative 999 limit an older SQLite build enforces, which is what
     * `PrismaStore` chunks against.
     */
    it("removes an id list longer than one SQLite statement can bind", async () => {
      const p = await store.portfolios.create("Main");
      await store.transactions.addMany(p.id, Array.from({ length: 1200 }, (_, i) => tx({ time: i + 1 })));
      const rows = (await store.portfolios.get(p.id))!.transactions;
      expect(await store.transactions.removeMany(rows.slice(0, 1150).map((t) => t.id))).toBe(1150);
      expect((await store.portfolios.get(p.id))!.transactions).toHaveLength(50);
    });

    it("orders list() by createdAt, breaking ties by id", async () => {
      const a = await store.portfolios.create("A");
      const b = await store.portfolios.create("B");
      const c = await store.portfolios.create("C");
      // Created within the same millisecond, so this is entirely the tie-break.
      expect((await store.portfolios.list()).map((p) => p.id)).toEqual([a.id, b.id, c.id]);
    });

    it("breaks a tie on time by id, so same-timestamp rows keep a stable order", async () => {
      const p = await store.portfolios.create("Main");
      const first = await store.transactions.add(p.id, tx({ time: 1_000, note: "first" }));
      const second = await store.transactions.add(p.id, tx({ time: 1_000, note: "second" }));
      const third = await store.transactions.add(p.id, tx({ time: 1_000, note: "third" }));
      const ids = (await store.portfolios.get(p.id))!.transactions.map((t) => t.id);
      expect(ids).toEqual([first.id, second.id, third.id]);
    });

    it("round-trips the native-currency fields", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(
        p.id,
        tx({ nativeCurrency: "EUR", nativePrice: 27_500.5, nativeFee: 4.25 }),
      );
      expect(added).toMatchObject({ nativeCurrency: "EUR", nativePrice: 27_500.5, nativeFee: 4.25 });
      const loaded = (await store.portfolios.get(p.id))!.transactions[0]!;
      expect(loaded).toMatchObject({ nativeCurrency: "EUR", nativePrice: 27_500.5, nativeFee: 4.25 });
    });

    it("round-trips an income row with its source security", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx({
        symbol: "EUR", assetType: "cash", side: "income", quantity: 120,
        price: 0, fee: 0, nativeCurrency: "EUR", nativePrice: 1,
        sourceSymbol: "SHELL.AS",
      }));
      expect(added.side).toBe("income");
      expect(added.sourceSymbol).toBe("SHELL.AS");
      const back = await store.portfolios.get(p.id);
      expect(back!.transactions[0]!.sourceSymbol).toBe("SHELL.AS");
    });

    it("keeps sourceSymbol null where there is none", async () => {
      // Bank interest is not paid by anything.
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx({
        symbol: "EUR", assetType: "cash", side: "income", quantity: 4.5,
        price: 0, fee: 0, nativeCurrency: "EUR", nativePrice: 1,
        sourceSymbol: null, note: "bank interest",
      }));
      expect(added.sourceSymbol).toBeNull();
    });

    it("treats an explicit undefined in a patch as leave-alone, not set-null", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx({ price: 1, note: "keep", nativeCurrency: "EUR" }));
      const updated = await store.transactions.update(added.id, {
        price: 99,
        note: undefined,
        nativeCurrency: undefined,
      });
      expect(updated.price).toBe(99);
      expect(updated.note).toBe("keep");
      expect(updated.nativeCurrency).toBe("EUR");
    });

    it("sets null when a patch says null, as opposed to undefined", async () => {
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx({ note: "gone" }));
      expect((await store.transactions.update(added.id, { note: null })).note).toBeNull();
    });

    it("rejects a remove of an id that does not exist", async () => {
      // The routes call Prisma's throwing `delete` with no catch, so an unknown
      // id is a 500 today. Pinning "throws" keeps a MemoryStore-backed test
      // from passing on a path that fails in production.
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx());
      await store.transactions.remove(added.id);
      await expect(store.transactions.remove(added.id)).rejects.toThrow();
      await expect(store.portfolios.remove("does-not-exist")).rejects.toThrow();
    });

    it("rejects a rename of an id that does not exist", async () => {
      await expect(store.portfolios.rename("does-not-exist", "x")).rejects.toThrow();
    });

    it("rejects an update of an id that does not exist", async () => {
      // Same reasoning as the remove and rename cases. The route now answers
      // 404 for an unknown id, because `updateTransaction` reads the row
      // before patching it — but the store must still refuse on its own. A
      // store that answered with a no-op, or with a freshly invented row,
      // would turn a missing transaction into a silent success, and the
      // device build is the one place nothing above it would notice.
      const p = await store.portfolios.create("Main");
      const added = await store.transactions.add(p.id, tx());
      await store.transactions.remove(added.id);
      await expect(store.transactions.update(added.id, { quantity: 2 })).rejects.toThrow();
      await expect(store.transactions.update("does-not-exist", { quantity: 2 })).rejects.toThrow();
    });

    it("returns the documented defaults from an empty store", async () => {
      expect(await store.settings.get()).toEqual({
        displayCurrency: "USD",
        equityProvider: "yahoo",
        equityApiKey: null,
        haUrl: null,
        haWebhookId: null,
        mqttBrokerUrl: null,
        mqttTopicPrefix: null,
        // Off, and asserted rather than spread from DEFAULT_SETTINGS: this is
        // the field whose default is a privacy decision, and a store that
        // quietly answered `true` would spend a person's data without asking.
        privateCoinPrices: false,
      });
    });

    it("merges a settings patch rather than replacing the row", async () => {
      await store.settings.save({ displayCurrency: "EUR" });
      await store.settings.save({ haUrl: "http://ha.local:8123" });
      const s = await store.settings.get();
      expect(s.displayCurrency).toBe("EUR");
      expect(s.haUrl).toBe("http://ha.local:8123");
      expect(s.equityProvider).toBe("yahoo");
      expect(s.mqttBrokerUrl).toBeNull();
    });

    it("returns the merged settings from save itself", async () => {
      const saved = await store.settings.save({ equityApiKey: "abc" });
      expect(saved.equityApiKey).toBe("abc");
      expect(saved.displayCurrency).toBe("USD");
    });

    // `exists()` is the one thing `get()` cannot report, because it defaults
    // unconditionally. The settings screen renders a virgin install as
    // first-run rather than as a form full of defaults, so the difference has
    // to survive the port — and both implementations have to agree on when it
    // flips, or the web and device builds disagree about what a fresh install
    // looks like.
    it("reports no settings row before anything is saved", async () => {
      expect(await store.settings.exists()).toBe(false);
    });

    it("still reports no settings row after a read defaults one", async () => {
      await store.settings.get();
      expect(await store.settings.exists()).toBe(false);
    });

    it("reports a settings row once one is saved, and keeps reporting it", async () => {
      await store.settings.save({ displayCurrency: "EUR" });
      expect(await store.settings.exists()).toBe(true);
      await store.settings.save({ haUrl: "http://ha.local:8123" });
      expect(await store.settings.exists()).toBe(true);
    });

    it("reports a settings row after a save that patches nothing", async () => {
      // Existence tracks the row, not its contents. `save({})` still has to
      // create it — PrismaStore upserts, so it does — or a store could report
      // "no settings" for an install that has plainly been written to.
      await store.settings.save({});
      expect(await store.settings.exists()).toBe(true);
    });

    /* ---------------------------------------------------------------- alerts */

    /**
     * On the port because the device evaluates its own. The alerts *routes*
     * stay server-only — dispatch needs Home Assistant, web-push or FCM — but
     * the rules are rows, and a phone that checks them on every foreground and
     * posts a local notification needs nowhere to send them.
     */
    describe("alerts", () => {
      const target = {
        kind: "price_target" as const,
        symbol: "BTCUSDT",
        assetType: "crypto" as const,
        threshold: 100_000,
        direction: "above" as const,
      };

      it("stores one and hands it back with an id", async () => {
        const store = await makeStore();
        const made = await store.alerts.create(target);
        expect(made.id).toBeTruthy();
        expect(made).toMatchObject({ symbol: "BTCUSDT", threshold: 100_000, direction: "above" });
        // Enabled unless told otherwise: an alert nobody asked to be off is on.
        expect(made.enabled).toBe(true);
      });

      /**
       * Every kind, and every direction, exactly as written.
       *
       * SQLite has no enums, so `SqliteStore` narrows the text on the way out
       * — and did it with `row.kind === "pct_move" ? "pct_move" : "price_target"`,
       * which is right for two kinds and silently wrong for the third. A
       * `portfolio_move` written correctly came back a price target and was
       * evaluated as one: a 3% threshold became "rises above 3" against every
       * holding, and the control that created it could no longer find it, so
       * turning it on again made a second.
       *
       * Nothing caught it because this suite only ever stored one kind. It is
       * a contract case rather than a SQLite test because the other two stores
       * pass it for free and the next store will not.
       */
      it.each([
        ["price_target", "above"],
        ["price_target", "below"],
        ["pct_move", null],
        ["portfolio_move", null],
        ["position_pnl", "up"],
        ["position_pnl", "down"],
      ] as const)("round-trips a %s alert with direction %s", async (kind, direction) => {
        const store = await makeStore();
        // A real portfolio, not a made-up id: Prisma enforces the foreign key
        // and the other two implementations do not, so an invented id passes
        // two of the three and fails the one that matters.
        const portfolio = kind === "portfolio_move" ? await store.portfolios.create("For alerts") : null;
        const made = await store.alerts.create({
          ...target, kind, direction, symbol: portfolio ? null : "BTCUSDT",
          portfolioId: portfolio?.id ?? null,
        });
        expect(made.kind, `${kind} did not survive the round trip`).toBe(kind);
        expect(made.direction, `direction ${direction} did not survive`).toBe(direction);
        // And again through a read rather than the create's own return value,
        // since those are different code paths in at least one implementation.
        const listed = (await store.alerts.list()).find((a) => a.id === made.id);
        expect(listed?.kind).toBe(kind);
        expect(listed?.direction).toBe(direction);
      });

      it("lists newest first", async () => {
        // Relative, not absolute: one implementation's `makeStore` hands back a
        // shared store, so rows from earlier cases are still there. What is
        // being asserted is the order of these two, not the contents.
        const store = await makeStore();
        const older = await store.alerts.create({ ...target, symbol: "OLD" });
        const newer = await store.alerts.create({ ...target, symbol: "NEW" });
        const ids = (await store.alerts.list()).map((a) => a.id);
        expect(ids.indexOf(newer.id)).toBeLessThan(ids.indexOf(older.id));
      });

      it("keeps a move rule's null direction, which is not a missing value", async () => {
        // A percentage rule fires either way; `above` would be a claim it does
        // not make, and the two stores must agree on that rather than one of
        // them defaulting.
        const store = await makeStore();
        const made = await store.alerts.create({
          kind: "pct_move", symbol: "ETHUSDT", assetType: "crypto",
          threshold: 5, direction: null,
        });
        expect(made.direction).toBeNull();
        expect((await store.alerts.list())[0]!.direction).toBeNull();
      });

      it("carries the asset kind, which decides how it is priced", async () => {
        const store = await makeStore();
        const made = await store.alerts.create({ ...target, symbol: "ASML.AS", assetType: "equity" });
        expect(made.assetType).toBe("equity");
        expect((await store.alerts.list())[0]!.assetType).toBe("equity");
      });

      it("turns one off and on", async () => {
        const store = await makeStore();
        const made = await store.alerts.create(target);
        expect((await store.alerts.setEnabled(made.id, false)).enabled).toBe(false);
        expect((await store.alerts.list())[0]!.enabled).toBe(false);
        expect((await store.alerts.setEnabled(made.id, true)).enabled).toBe(true);
      });

      it("removes one, and throws for one that is not there", async () => {
        const store = await makeStore();
        const made = await store.alerts.create(target);
        await store.alerts.remove(made.id);
        expect((await store.alerts.list()).map((a) => a.id)).not.toContain(made.id);
        await expect(store.alerts.remove(made.id)).rejects.toThrow();
        await expect(store.alerts.setEnabled("nope", false)).rejects.toThrow();
      });
    });
  });
}
