import { isDisplayCurrency } from "@/core/currencies";
import { currencyForTicker } from "@/core/equity";
import { priceFieldValue } from "@/core/price-format";
import type { TransactionDto, TxFigurePatch } from "@/data/client/data-client";

/**
 * The transaction a form describes. It lives here rather than in `TxForm`
 * because `TxForm` imports this module — the other direction would be a cycle,
 * and a type-only cycle is still a cycle waiting for someone to add a value to
 * it. `TxForm` re-exports it so existing importers do not move.
 */
/**
 * Which of two quite different things the form is describing.
 *
 * `"trade"` is an asset changing hands at a price. `"cash"` is money itself
 * moving — a deposit, a withdrawal, a dividend — where there is no price to
 * type because one euro is worth one euro.
 */
export type TxMode = "trade" | "cash";

export type NewTx = {
  symbol: string;
  assetType: "crypto" | "equity" | "cash";
  side: "buy" | "sell" | "transfer_in" | "transfer_out" | "income";
  quantity: number;
  price: number;
  fee: number;
  time: number;
  /** What the price was quoted in; null means it was already USD. */
  nativeCurrency: string | null;
  nativePrice: number;
  nativeFee: number;
  /** The security an `income` row is attributed to; null for anything else. */
  sourceSymbol: string | null;
};

export type TxFields = {
  mode: TxMode;
  symbol: string;
  side: NewTx["side"];
  quantity: string;
  price: string;
  fee: string;
  /** A `datetime-local` value, in the device's own timezone. */
  when: string;
  /**
   * In trade mode, the quote chosen for a coin (ignored for an equity). In
   * cash mode it is the currency itself, and there is nothing else it could be.
   */
  currency: string | null;
  /** Free text; only read when the side is `income`. */
  sourceSymbol: string;
  /**
   * What was spent or received, as typed. Optional, and empty means "not used":
   * quantity and price are then taken literally, as they always were.
   */
  amount?: string;
  /** Whether `amount` already contains `fee`. */
  feeIncluded?: boolean;
  /** Edit order, oldest first; see `resolveTrade`. */
  typed?: TradeField[];
};

/** The three figures of which any two give the third. */
/** The three figures, named once so every rule over them reads the same list. */
export const TRADE_FIELDS = ["quantity", "price", "amount"] as const;
export type TradeField = (typeof TRADE_FIELDS)[number];

export type TradeInput = {
  quantity: string;
  price: string;
  amount: string;
  fee: string;
  /** Whether `amount` already contains `fee`. */
  feeIncluded: boolean;
  /**
   * Edit order, oldest first. The last two are kept and the other is derived,
   * so what a person typed last is never overwritten by what they typed first.
   */
  typed: TradeField[];
};

export type ResolvedTrade = {
  quantity: number;
  price: number;
  /**
   * The Amount field's own value. With the fee included it is `total`; with it
   * excluded it is `net`, so the box means two things and only `total` carries
   * one meaning.
   */
  amount: number;
  fee: number;
  /** Which field this computed, so the form can show it as derived. */
  derived: TradeField;
  /** `quantity * price`: the cost before the fee. */
  net: number;
  /** What leaves the account for a buy (`net + fee`), or arrives for a sell (`net - fee`). */
  total: number;
};

/**
 * What the price field is denominated in.
 *
 * A coin can be bought with several things and the picker says which. For a
 * listed security this answered `currencyForTicker` and ignored `chosen`
 * entirely, on the stated grounds that a security is priced in its venue's
 * currency and has no choice about it. That is true of the security and false
 * of what we hold: the venue is inferred from a suffix somebody typed, and a
 * bare `ASML` is indistinguishable from a US listing — so a euro price was
 * stored as a dollar one, misstating the cost basis by the exchange rate, with
 * the field read-only and nothing a person could do about it.
 *
 * The guess is the default now and the choice wins. Roy's decision,
 * 2026-12-12: guess from the ticker, and let it be adjusted.
 *
 * `chosen` still has to be a currency the app can display, which is what keeps
 * a Binance quote asset from following a switch out of crypto: `USDT` is a
 * perfectly good thing to buy a coin with and not something a share trades in,
 * nor something there is a rate for.
 */
export function priceCurrency(
  symbol: string,
  assetType: "crypto" | "equity",
  chosen: string | null,
): string {
  if (assetType === "equity") {
    return chosen !== null && isDisplayCurrency(chosen) ? chosen : currencyForTicker(symbol);
  }
  return chosen ?? "USDT";
}

/**
 * The two fields a person typed most recently, or null if fewer than two
 * different ones have been. A field edited again counts from that edit, not its
 * first: the form pushes on every keystroke, so repeats are normal, and the
 * set is deduped from the end so the latest occurrence wins.
 */
function keptFields(typed: TradeField[]): TradeField[] | null {
  const kept = [...new Set([...typed].reverse())].slice(0, 2).reverse();
  return kept.length === 2 ? kept : null;
}

/**
 * The field that is the derived one for an edit order, or null while fewer than
 * two have been typed. Independent of whether the figures resolve: a slot that
 * is derived must look derived even when its value cannot be computed.
 */
export function derivedField(typed: TradeField[]): TradeField | null {
  const kept = keptFields(typed);
  return kept ? TRADE_FIELDS.find((k) => !kept.includes(k))! : null;
}

/**
 * Any two of amount, quantity and price give the third. Nobody buys
 * "0.06169212 BTC": they spend 2500 euros and are told what they got.
 *
 * This lives beside `toNewTx` because the cost preview and the stored row must
 * be the same computation. A preview with its own arithmetic is a second
 * implementation, and the two drift. Like `toNewTx` it knows no exchange rate;
 * every figure is in the one currency the price was typed in.
 *
 * `net` is the cost before the fee. A buy's amount that includes the fee is
 * `net + fee`; a sell's that includes it is the proceeds after it, `net - fee`.
 * Whatever the arithmetic would turn into a zero, negative or non-finite
 * quantity, price or net — the fee exceeding the amount it is meant to be
 * inside, a zero divisor — gives null instead of a figure to be stored.
 */
export function resolveTrade(input: TradeInput, side: NewTx["side"]): ResolvedTrade | null {
  const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
  const fee = input.fee.trim() === "" ? 0 : Number(input.fee);
  if (!Number.isFinite(fee) || fee < 0) return null;

  // One rule for which field is derived: the form dims by the same function.
  const derived = derivedField(input.typed);
  if (!derived) return null;
  const sell = side === "sell";
  // The checkbox means "the fee is already accounted for in this figure", and
  // net is recovered by undoing it in whichever direction the money went: a
  // buy's amount had the fee added into it, so subtract; a sell's had it taken
  // out, so add. Hence with the fee included `total === amount` on both sides.
  const feeInAmount = input.feeIncluded ? (sell ? -fee : fee) : 0;

  let quantity = num(input.quantity);
  let price = num(input.price);
  let amount = num(input.amount);
  if (derived === "amount") {
    amount = quantity * price + feeInAmount;
  } else {
    const net = amount - feeInAmount;
    if (derived === "quantity") quantity = net / price;
    else price = net / quantity;
  }

  const net = quantity * price;
  if (![quantity, price, amount, net].every((n) => Number.isFinite(n) && n > 0)) return null;
  return { quantity, price, amount, fee, derived, net, total: sell ? net - fee : net + fee };
}

/**
 * The lines under the form that let a person check a trade before adding it:
 * what the trade came to, the fee, and what actually left (or arrived in) the
 * account. Pure, and in this file, so the wording is tested without a DOM and
 * the figures are the ones `resolveTrade` hands to `toNewTx`.
 *
 * A buy's fee is added to its cost and a sell's is taken from its proceeds,
 * which is the only reason the total's label depends on the side. No fee, no
 * fee line: a row of zero says nothing.
 */
export function summaryLines(
  resolved: ResolvedTrade,
  side: NewTx["side"],
): { label: string; value: number }[] {
  const lines = [{ label: "Trade value", value: resolved.net }];
  if (resolved.fee > 0) lines.push({ label: "Fee", value: resolved.fee });
  lines.push({ label: side === "sell" ? "Total proceeds" : "Total cost", value: resolved.total });
  return lines;
}

/**
 * The transaction a filled-in form describes, or null if it does not describe
 * one yet.
 *
 * `price` and `nativePrice` are the same number on purpose: the figure typed
 * is the figure paid, and turning it into USD happens in the service at the
 * rate on the trade's date. A browser has no business knowing that rate, and
 * two screens that each converted would eventually disagree.
 */
export function toNewTx(f: TxFields): NewTx | null {
  if (f.mode === "cash") return toCashTx(f);
  let quantity = Number(f.quantity);
  let price = Number(f.price);
  const fee = f.fee === "" ? 0 : Number(f.fee);
  const time = new Date(f.when).getTime();
  if (!f.symbol) return null;
  // The edit order is what says which figure to derive. Without one there is
  // nothing to derive from, so quantity and price are taken literally and
  // `amount` is ignored: a stored row loaded into the form carries all three,
  // and recomputing one of them would quietly alter a trade nobody meant to
  // change. (Nothing is "derived" on this path; `resolveTrade` is not called.)
  if ((f.amount ?? "").trim() !== "" && f.typed && keptFields(f.typed)) {
    // The summary shows these same figures, so they are read off the same
    // computation rather than re-derived here.
    const r = resolveTrade({
      quantity: f.quantity, price: f.price, amount: f.amount ?? "", fee: f.fee,
      feeIncluded: f.feeIncluded ?? false, typed: f.typed,
    }, f.side);
    if (!r) return null;
    quantity = r.quantity;
    price = r.price;
  } else {
    if (f.quantity.trim() === "" || !Number.isFinite(quantity) || quantity <= 0) return null;
    if (f.price.trim() === "" || !Number.isFinite(price) || price < 0) return null;
  }
  if (!Number.isFinite(fee) || fee < 0) return null;
  if (!Number.isFinite(time)) return null;
  return {
    symbol: f.symbol.toUpperCase(),
    // The form has never distinguished a coin from a share, and the route's
    // default has always been "crypto"; the importer is what classifies
    // equities. Saying it explicitly here changes nothing and keeps the field
    // from being the one thing `toNewTx` leaves for a caller to remember.
    assetType: "crypto",
    side: f.side,
    quantity, price, fee, time,
    nativeCurrency: f.currency,
    nativePrice: price,
    nativeFee: fee,
    sourceSymbol: null,
  };
}

/**
 * A cash row is money itself: one unit is worth one unit, so `price` is 0 and
 * `nativePrice` is 1 — the shape the importer has written for fiat deposits
 * since it was first written, and the shape every cash consumer reads.
 *
 * The amount goes in `quantity`. That is why the cash mode hides the price
 * field entirely rather than defaulting it: a price box beside an amount box
 * is an invitation to type the amount twice.
 */
function toCashTx(f: TxFields): NewTx | null {
  const quantity = Number(f.quantity);
  const time = new Date(f.when).getTime();
  if (f.quantity.trim() === "" || !Number.isFinite(quantity) || quantity <= 0) return null;
  if (!Number.isFinite(time)) return null;
  // No fallback: a cash row with a guessed currency is a wrong balance in a
  // currency nobody chose.
  if (!f.currency) return null;
  const source = f.sourceSymbol.trim().toUpperCase();
  return {
    symbol: f.currency,
    assetType: "cash",
    side: f.side,
    quantity,
    price: 0,
    fee: 0,
    time,
    nativeCurrency: f.currency,
    nativePrice: 1,
    nativeFee: 0,
    sourceSymbol: f.side === "income" && source ? source : null,
  };
}

/** A resolved quantity as a form value: eight places at most, never padded. */
export function quantityFieldValue(n: number): string {
  return n.toFixed(8).replace(/\.?0+$/, "");
}

/** A resolved amount as a form value. In a coin's own quote it can be 0.0034, so cents would print 0. */
export const amountFieldValue = priceFieldValue;

/**
 * A stored row as form state, for editing it.
 *
 * A buy or sell seeds `typed` to quantity then price, which makes `amount` the
 * derived field. That is deliberate and load-bearing: `keptFields` needs two
 * distinct typed fields, and with none the form takes quantity and price
 * literally and ignores `amount`, so a person who corrected only the amount
 * would save the row unchanged. Seeded this way, typing an amount pushes it
 * onto `typed`, the kept pair becomes price and amount, and the quantity is
 * recomputed. `amount` itself stays undefined until then, so an untouched row
 * is still taken literally.
 *
 * Every other side, and any row whose price is not positive (a grant carried
 * in at nothing), seeds `typed` empty: `resolveTrade` refuses a non-positive
 * figure, and the literal path is the one that can save such a row.
 *
 * `displayWhen` is the caller's `datetime-local` rendering of `tx.time`; no
 * timezone work happens here, and no exchange rate: `nativePrice` is shown as
 * stored and the USD price is the service's to derive.
 */
export function txFieldsFrom(tx: TransactionDto, displayWhen: string): TxFields {
  const cash = tx.assetType === "cash";
  const price = tx.nativePrice ?? tx.price;
  const fee = tx.nativeFee ?? tx.fee;
  const derivable = !cash && (tx.side === "buy" || tx.side === "sell") && price > 0;
  return {
    mode: cash ? "cash" : "trade",
    symbol: tx.symbol,
    side: tx.side,
    quantity: quantityFieldValue(tx.quantity),
    price: cash ? "" : priceFieldValue(price),
    fee: cash || fee === 0 ? "" : priceFieldValue(fee),
    when: displayWhen,
    currency: cash ? tx.symbol : tx.nativeCurrency,
    sourceSymbol: tx.sourceSymbol ?? "",
    typed: derivable ? ["quantity", "price"] : [],
  };
}

/**
 * What changed between the form and the row it was seeded from, as the patch
 * `updateTransaction` takes: only `quantity`, `nativePrice` and `nativeFee`,
 * and only those that differ. Null when nothing does, or when the form does not
 * describe a valid transaction.
 *
 * The figures are read through `toNewTx`, so a quantity derived from an edited
 * amount is the one that is saved. They are compared with what the form was
 * *seeded* with (`txFieldsFrom`), not with the stored row: the seed is rounded
 * for display, so comparing with the row would call an untouched row edited,
 * and a fee-only save would rewrite quantity and price with rounded values.
 * Comparing with the seed also catches any real change, however small.
 * (An amount edit derives quantity from the rounded seed price, off by at most
 * ~1e-7 relative; inherent to the seeded-string design.)
 *
 * A cash or income row can only change its amount: the one key is `quantity`.
 */
export function figurePatchFrom(f: TxFields, original: TransactionDto): TxFigurePatch | null {
  // toCashTx writes nativePrice 1 and nativeFee 0, which would rewrite a trade.
  if ((f.mode === "cash") !== (original.assetType === "cash")) return null;
  const next = toNewTx(f);
  if (!next) return null;
  const seed = txFieldsFrom(original, f.when);
  const patch: TxFigurePatch = {};
  if (next.quantity !== Number(seed.quantity)) patch.quantity = next.quantity;
  if (original.assetType !== "cash") {
    if (next.nativePrice !== Number(seed.price)) patch.nativePrice = next.nativePrice;
    if (next.nativeFee !== Number(seed.fee)) patch.nativeFee = next.nativeFee;
  }
  return Object.keys(patch).length ? patch : null;
}

/**
 * A `datetime-local` value for a stored time, in the device's own timezone.
 * The edit form shows the date read-only, so this is only ever drawn, never
 * saved; it exists so a screen need not own a second copy of the format
 * `TxForm` already uses for "now".
 */
export function datetimeLocalFrom(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
