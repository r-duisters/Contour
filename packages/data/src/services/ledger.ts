import { toDisplayTxs } from "@/core/display-tx";
import type { DisplayCurrency } from "@/core/currencies";
import type { Net } from "../ports/net";
import type { Store } from "../ports/store";
import { getPortfolio } from "./portfolios";
import { displayContext, ledgerRates } from "./pricing";

/**
 * A portfolio's ledger as a person reads it: every figure already in the
 * display currency.
 *
 * It lives here rather than in `transactions.ts` because that file's header
 * promises storage in, storage out, with `addTransaction` as its one network
 * exception. This is a second function that reaches for rates, and putting it
 * there would make the header false.
 *
 * The reason it exists at all: two screens used to read stored rows and format
 * them with a function that only labels with the display currency. A row is
 * stored in USD, so a EUR 2,500 purchase came out as the dollar figure wearing
 * a euro sign. `toDisplayTxs` has always done the conversion properly — the
 * amount actually paid when the trade was settled in the display currency,
 * otherwise USD at the rate on the trade's own day — and this is the one place
 * a screen gets to ask for that.
 */

/**
 * One row, ready to show. `price` and `fee` are in `currency`.
 *
 * There is deliberately no `nativePrice` or `nativeCurrency`. The row is
 * already converted, and a native figure sitting beside a converted one is an
 * invitation to use it — which is how the dollar-labelled-as-euro bug got in.
 */
export type DisplayTransaction = {
  id: string;
  symbol: string;
  assetType: "crypto" | "equity" | "cash";
  side: "buy" | "sell" | "transfer_in" | "transfer_out" | "income";
  quantity: number;
  /** In `currency`. */
  price: number;
  /** In `currency`. */
  fee: number;
  time: number;
  sourceSymbol: string | null;
};

export type DisplayLedger = { currency: DisplayCurrency; transactions: DisplayTransaction[] };

export async function displayTransactions(
  store: Store,
  net: Net,
  id: string,
): Promise<DisplayLedger> {
  const portfolio = await getPortfolio(store, id);
  const { currency, toDisplay } = await displayContext(store, net);
  const rows = portfolio.transactions;
  const rates = await ledgerRates(net, currency, rows);
  const converted = toDisplayTxs(rows, currency, toDisplay, rates);

  // `toDisplayTxs` returns `Tx`, which has no `id` and no `assetType`, so the
  // two are paired by index. That is only sound because both arrays are the
  // same rows in the same order: `rows` is passed whole and unfiltered, and
  // `toDisplayTxs` is a plain map. Filter either side and every figure after
  // the gap attaches to the wrong row, silently. `sourceSymbol` comes from the
  // stored row for the same reason: `Tx` does not declare it.
  //
  // Cash needs no branch of its own. `toDisplayTxs` never touches `quantity`,
  // which is a cash row's amount, so a euro balance stays a euro balance;
  // `price` is 1 and is not a figure anyone reads off a cash row.
  const transactions = converted.map((t, i): DisplayTransaction => ({
    id: rows[i].id,
    symbol: t.symbol,
    assetType: rows[i].assetType,
    side: rows[i].side,
    quantity: t.quantity,
    price: t.price,
    fee: t.fee,
    time: t.time,
    sourceSymbol: rows[i].sourceSymbol,
  }));

  // The Store hands rows back oldest first; the ledger reads newest first,
  // which is what `getPortfolio` documents.
  transactions.sort((a, b) => b.time - a.time);
  return { currency, transactions };
}
