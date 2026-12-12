import { NotFoundError, RequestFailedError } from "../errors";
import type { TxFigurePatch } from "../client/data-client";
import type { Net } from "../ports/net";
import type { NewTransaction, Store, Transaction, TransactionPatch } from "../ports/store";
import { usdRateOn } from "./pricing";

/**
 * Storage in, storage out. Zod validation of an inbound HTTP body stays in the
 * route; these take already-typed arguments so a device build (no HTTP, no
 * Zod) can call them the same way.
 *
 * `addTransaction` is the one exception to "no network": a price typed in
 * euros has to become the USD figure every other calculation runs on, at the
 * rate on the *trade's* date. Doing that in the form would need a rate lookup
 * in the browser and would let two screens disagree; doing it in the route
 * would leave the device build without it.
 */

/**
 * The current POST checks `prisma.portfolio.findUnique` before ever calling
 * `transaction.create`, and turns a miss into a 404 `{ error: "not found" }`.
 * `store.transactions.add` has no opinion about whether the portfolio exists,
 * so that check has to live here for the route to keep the same behaviour.
 */
export async function addTransaction(
  store: Store,
  net: Net,
  portfolioId: string,
  tx: NewTransaction,
): Promise<Transaction> {
  const portfolio = await store.portfolios.get(portfolioId);
  if (!portfolio) throw new NotFoundError(`no portfolio ${portfolioId}`);
  return store.transactions.add(portfolioId, await inUsd(net, tx));
}

/**
 * A transaction whose `price` and `fee` are USD, given one whose native
 * figures may not be.
 *
 * **When no rate can be had, this refuses.** It used to keep the native figures
 * and write a USD price of zero — the same shape the importer produces — on the
 * reasoning that what was paid survives on the row and so the zero is
 * recoverable. Issue #28 showed the premise was false. Nothing in the app reads
 * `nativePrice` back into cost, nothing surfaces the zero, and holding *values*
 * are recomputed live from quantity x price, so the portfolio screen looks
 * correct while the stored cost is not. A zero cost basis then reads as profit
 * equal to the whole position, and reconnecting never backfills it.
 *
 * A form is the one place where refusing is plainly better than guessing: the
 * person is in front of it and can try again when they have a connection. The
 * importer keeps the lenient behaviour, because losing somebody's real
 * transaction is worse than a flagged zero — `transfer.ts`'s `requireRates` is
 * where that trade-off inverts for the sample.
 */
async function inUsd(net: Net, tx: NewTransaction): Promise<NewTransaction> {
  if (!tx.nativeCurrency || tx.nativePrice === null || tx.nativePrice === undefined) return tx;
  const rate = await usdRateOn(net, tx.nativeCurrency, Number(tx.time));
  if (rate === null) {
    /*
     * A cash row is the one kind that is stored anyway, and what decides it is
     * what a zero price would *say*.
     *
     * On a trade it would be a false cost basis — issue #28: nothing in the
     * app contradicts it, so the position reads as profit equal to its whole
     * value. On a cash row there is no cost basis to falsify. The balance is
     * `quantity` in the currency `symbol` names, exact whatever the rate did,
     * and that is what `cashBalances` reads. The zero withholds a display
     * figure instead of inventing a wrong one, and refusing to record money
     * that actually moved is the larger harm.
     */
    if (tx.assetType === "cash") return tx;
    throw new RequestFailedError(
      `no ${tx.nativeCurrency}/USD rate for ${new Date(Number(tx.time)).toISOString().slice(0, 10)}, so this cannot be stored at a correct cost — try again when you have a connection`,
      "unreachable",
    );
  }
  return {
    ...tx,
    price: tx.nativePrice * rate,
    fee: (tx.nativeFee ?? 0) * rate,
  };
}

/** The only keys an edit may carry. See `TxFigurePatch` for why it is these three. */
const FIGURE_KEYS = ["quantity", "nativePrice", "nativeFee"] as const;

/**
 * The patch carries only the three figures, and each is a number a ledger can
 * hold.
 *
 * Both halves are checked here rather than only in the route's Zod schema,
 * because `LocalClient` calls this service directly: a rule that lives in a
 * schema the device never parses does not exist on the device. `NaN * rate` is
 * `NaN`, and a `NaN` written into `price` poisons every total that reads the
 * row.
 *
 * Zero is legal money — a share grant and a no-cost `transfer_in` both have a
 * `nativePrice` of 0 — so the figures are "not negative" rather than positive.
 * `quantity` is the one that must be strictly positive: a row of none of
 * something is not a transaction.
 */
function checkPatch(patch: TxFigurePatch): void {
  for (const [key, value] of Object.entries(patch)) {
    if (!(FIGURE_KEYS as readonly string[]).includes(key)) {
      throw new Error(
        `updateTransaction: ${key} is not an editable figure (only ${FIGURE_KEYS.join(", ")})`,
      );
    }
    if (value === undefined) continue;
    if (!Number.isFinite(value)) {
      throw new Error(`updateTransaction: ${key} must be a finite number, got ${String(value)}`);
    }
    if (key === "quantity" ? value <= 0 : value < 0) {
      const rule = key === "quantity" ? "greater than zero" : "zero or more";
      throw new Error(`updateTransaction: ${key} must be ${rule}, got ${String(value)}`);
    }
  }
}

/**
 * Correct one of a stored row's three figures, and reconvert its USD side from
 * the row's own date.
 *
 * Why this is not `store.transactions.update(id, patch)`, which is what it used
 * to be: `price` and `fee` are USD, converted when the row was added at the
 * rate on the trade's date, and every screen reads them. Writing a new
 * `nativePrice` without reconverting leaves a row whose euro side and dollar
 * side disagree — a €2,500 purchase that displays €2,661.76, which is the bug
 * this feature exists to let a person fix, rebuilt by the feature itself.
 *
 * It refuses rather than guesses. An *add* with no rate stores the native
 * figures and a zero price, because there is no good figure to lose; an edit
 * has one, so no rate means the row is left exactly as it was and the caller
 * is told. That difference is why the conversion below is written out here
 * instead of calling `inUsd`: `inUsd` answers with a row either way, and
 * "converted to zero" and "no rate at all" are the same answer from it.
 */
export async function updateTransaction(
  store: Store,
  net: Net,
  id: string,
  patch: TxFigurePatch,
): Promise<Transaction> {
  checkPatch(patch);

  const row = await getTransaction(store, id);

  // Only keys the caller actually sent, so an absent figure keeps what is
  // stored rather than being written as undefined and defaulted somewhere.
  const figures: TransactionPatch = {
    ...(patch.quantity !== undefined ? { quantity: patch.quantity } : {}),
    ...(patch.nativePrice !== undefined ? { nativePrice: patch.nativePrice } : {}),
    ...(patch.nativeFee !== undefined ? { nativeFee: patch.nativeFee } : {}),
  };
  const merged = { ...row, ...figures };

  /*
   * A cash row's per-unit figure is the rate on its own date, which this patch
   * cannot change: `nativePrice` is 1 for every cash row and `figurePatchFrom`
   * sends only `quantity` for one. Moving the amount leaves the rate correct,
   * so there is nothing to reconvert and nobody to ask — which is what lets a
   * balance be corrected in a tunnel.
   *
   * Narrowed to that, rather than to the kind of row: a patch that does carry
   * a `nativePrice` falls through to the conversion below, because skipping it
   * there would write the new native figure and leave `price` at the old one,
   * the two-sides-disagreeing row this function exists to prevent. `inUsd`
   * above establishes the rate when the row is born; keep the two in step.
   */
  if (merged.assetType === "cash" && patch.nativePrice === undefined) {
    return store.transactions.update(id, figures);
  }

  // No native figure at all, on either side: nothing to convert *from*, so the
  // stored USD figures stand and nobody is asked. `inUsd`'s second guard,
  // narrowed — it is the *pair* being absent that means there is nothing to do.
  // A null `nativePrice` alone is not enough: a row can carry a native fee and
  // no native price, and skipping on the price would write the new `nativeFee`
  // while leaving `fee` stale, which `display-tx.ts` then never shows. A null
  // `nativeCurrency` is not a skip either, see below.
  if (merged.nativePrice === null && merged.nativeFee === null) {
    return store.transactions.update(id, figures);
  }

  // A null `nativeCurrency` means the figures were already USD, which is what
  // every manual entry meant before the native fields existed. That is a rate
  // of 1, not an excuse to skip the conversion: skipping it would write the new
  // `nativePrice` and leave `price` at the old one, which is the row-whose-two-
  // sides-disagree this whole function exists to prevent. Rate 1 asks nobody,
  // so this path cannot fail and never refuses.
  const rate =
    merged.nativeCurrency === null
      ? 1
      : await usdRateOn(net, merged.nativeCurrency, Number(merged.time));
  if (rate === null) {
    // The default `kind` of `"refused"` is deliberate, and the weaker claim:
    // `usdRateOn` answers null both when nothing could be reached and when a
    // feed answered with no quote for that date, and from here those are
    // indistinguishable. Asserting `"unreachable"` would tell a screen
    // something this code cannot know.
    throw new RequestFailedError(
      `Not saved: there is no ${merged.nativeCurrency}/USD exchange rate for ` +
        `${new Date(Number(merged.time)).toISOString().slice(0, 10)} to convert this with. ` +
        "The transaction is unchanged.",
    );
  }

  // Each side is converted from its own native figure and only from that. A
  // null one means the row never carried that figure natively and its stored
  // USD value is the only record of it — writing a zero there would be the fee
  // erasure `TxFigurePatch` says an absent key must never cause.
  const price = merged.nativePrice !== null ? merged.nativePrice * rate : null;
  const fee = merged.nativeFee !== null ? merged.nativeFee * rate : null;

  // `checkPatch` vouches for the inputs, not the product: 1.7e308 is finite and
  // 1.7e308 * 1.08 is Infinity, which serializes to JSON null and turns every
  // total that reads it into NaN. Refuse rather than write a figure nobody can
  // stand behind.
  if ((price !== null && !Number.isFinite(price)) || (fee !== null && !Number.isFinite(fee))) {
    throw new RequestFailedError(
      "Not saved: that figure is too large to convert. The transaction is unchanged.",
    );
  }

  return store.transactions.update(id, {
    ...figures,
    ...(price !== null ? { price } : {}),
    ...(fee !== null ? { fee } : {}),
  });
}

/**
 * One stored row, for a caller that must not reach the store itself — the GET
 * route and `LocalClient` both come through here. An unknown id is a
 * `NotFoundError`, so neither has to decide what a `null` means.
 */
export async function getTransaction(store: Store, id: string): Promise<Transaction> {
  const row = await store.transactions.get(id);
  if (!row) throw new NotFoundError(`no transaction ${id}`);
  return row;
}

/** Same reasoning as updateTransaction: an unknown id is a 500 today, not a 404. */
export function deleteTransaction(store: Store, id: string): Promise<void> {
  return store.transactions.remove(id);
}
