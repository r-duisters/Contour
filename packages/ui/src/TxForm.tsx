"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import SymbolPicker from "@/components/SymbolPicker";
import { useDataClient } from "@/data/client/context";
import {
  amountFieldValue, derivedField, figurePatchFrom, priceCurrency, quantityFieldValue, resolveTrade,
  summaryLines, toNewTx,
  type NewTx, type TradeField, type TxFields, type TxMode,
} from "./tx-fields";
import type { TransactionDto, TxFigurePatch } from "@/data/client/data-client";
import Segmented from "./Segmented";
import { DISPLAY_CURRENCIES, CURRENCY_NAMES } from "@/core/currencies";
import { priceDigits, priceFieldValue } from "@/lib/price-format";
import Button from "./Button";
import { field } from "./field";
import { quantity as formatQuantity } from "@/lib/display";
import { CONFIRM_REVERT_MS, armedLabel, mayConfirm } from "./delete-confirm";

export type { NewTx } from "./tx-fields";

/** A datetime-local value for right now, in the device's own timezone. */
function localNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const SIDE_LABEL: Record<NewTx["side"], string> = {
  buy: "Buy", sell: "Sell", transfer_in: "Transfer in", transfer_out: "Transfer out", income: "Income",
};
/** The cash form's own words for the same sides; its dropdown says Deposit. */
const CASH_SIDE_LABEL: Record<NewTx["side"], string> = {
  ...SIDE_LABEL, transfer_in: "Deposit", transfer_out: "Withdrawal",
};

/** A stored date the way the ledger rows write theirs. */
function fmtWhen(when: string): string {
  const d = new Date(when);
  return Number.isNaN(d.getTime()) ? when
    : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** A figure in the quote currency, which is not the display currency. */
function fmtQuote(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: priceDigits(n) });
}

/**
 * Record a trade.
 *
 * `lockedSymbol` fixes the asset and hides the picker — on an asset's own page
 * the ticker is already decided, and offering it again invites recording a
 * trade against the wrong holding.
 *
 * `livePrice` is what the asset costs right now, offered as a one-tap fill.
 * Most trades are recorded moments after they happen, and retyping a number
 * the page is already showing is both tedious and the easiest place in the
 * form to fat-finger a digit.
 *
 * The Cash mode is offered only when no symbol is locked. On an asset's own
 * page the ticker is already decided, and a cash mode there would be recording
 * a euro deposit against Ethereum.
 */
export default function TxForm({
  onSubmit, error, lockedSymbol, livePrice, assetType = "crypto", initial, original, onSave, onDelete,
  destination,
}: {
  /**
   * The add path only. In edit mode this is never called: the form hands the
   * screen a `TxFigurePatch` through `onSave` instead, because a `NewTx` is
   * wrong for a stored row in two fields (`toNewTx` hardcodes `assetType:
   * "crypto"` and `sourceSymbol: null`), and a dividend written back from one
   * would become crypto with its payer erased.
   */
  onSubmit?: (tx: NewTx) => void;
  error: string | null;
  /**
   * The portfolio this will be written to, named.
   *
   * The sheet used to show "Add a transaction / Trade / Cash / Choose symbol /
   * Buy" and nothing identifying the destination — the only clue was the
   * header behind it. That was survivable while a person had one portfolio.
   * With a sample portfolio selected it is a data-loss path: the likeliest
   * next action for somebody who has just looked round is entering their own
   * holdings, which filed real trades among seventeen invented rows, and the
   * obvious cleanup — deleting the sample — then destroyed them (issue #32).
   *
   * It lives on the form rather than in the two sheets so a third call site
   * cannot forget it. Absent in edit mode, where the row already belongs
   * somewhere and the question does not arise.
   */
  destination?: string | null;
  lockedSymbol?: string;
  livePrice?: number | null;
  /** Decides whether the price currency is a choice or the venue's. */
  assetType?: "crypto" | "equity";
  /**
   * Edit mode only: called with the figures that changed, and nothing else.
   * Without it Save stays disabled, so an edit form cannot be mounted that
   * quietly does nothing. The form awaits it: Save is disabled while it runs,
   * and a rejection is shown in the form rather than left unhandled.
   */
  onSave?: (patch: TxFigurePatch) => void | Promise<void>;
  /**
   * A stored row as form state (`txFieldsFrom`). Its presence is what makes
   * this edit mode: the button reads Save, the mode picker is gone, the fields
   * keep their values after a submit, and what a figures-only patch cannot
   * change (symbol, side, date, quote currency) is shown rather than offered.
   * Read once, on mount: the screen MUST key the form by the row's id, or
   * opening another row shows the first one's figures.
   */
  initial?: TxFields;
  /**
   * The row `initial` was seeded from; what the patch is judged against. In
   * edit mode the form reads the asset kind from this row, not from the
   * `assetType` prop.
   */
  original?: TransactionDto;
  /**
   * Edit mode only: delete the row. The form owns the confirmation (two taps,
   * the second inert for the first 400ms) and awaits this, so a rejection is
   * shown in the form, which stays open. Without it, or without `original`,
   * no delete zone is drawn. The screen closes the form on success.
   */
  onDelete?: () => void | Promise<void>;
}) {
  const editing = initial !== undefined;
  // An edit takes the kind from the row itself, so no screen can get it wrong.
  const kind: "crypto" | "equity" = original
    ? (original.assetType === "equity" ? "equity" : "crypto") : assetType;
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Delete's own guard, separate from Save's: the two buttons are independent
  // requests, but each must be unable to fire twice.
  const [armed, setArmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteInFlight = useRef(false);
  const armedAt = useRef<number | null>(null);
  const client = useDataClient();
  const [symbol, setSymbol] = useState(initial?.symbol ?? lockedSymbol ?? "BTC");
  const [side, setSide] = useState<NewTx["side"]>(initial?.side ?? "buy");
  const [quantity, setQuantity] = useState(initial?.quantity ?? "");
  const [price, setPrice] = useState(initial?.price ?? "");
  const [fee, setFee] = useState(initial?.fee ?? "");
  // What was spent or received. Checked by default: the figure a person quotes,
  // and the one an exchange confirms and a statement shows, is what left the bank.
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [feeIncluded, setFeeIncluded] = useState(initial?.feeIncluded ?? true);
  // Edit order, oldest first, at most one entry per field. The two most recent
  // are what was typed; the other is derived (see `resolveTrade`).
  const [typed, setTyped] = useState<TradeField[]>(initial?.typed ?? []);
  const [when, setWhen] = useState(initial?.when ?? "");
  const [quote, setQuote] = useState<string | null>(initial?.currency ?? null);
  const [quotes, setQuotes] = useState<string[]>([]);
  const [mode, setMode] = useState<TxMode>(initial?.mode ?? "trade");
  const [cashCurrency, setCashCurrency] = useState(initial?.mode === "cash" ? initial.currency ?? "EUR" : "EUR");
  const [sourceSymbol, setSourceSymbol] = useState(initial?.sourceSymbol ?? "");

  // Which currencies this coin actually trades against. An equity has no
  // choice to offer, so it does not ask — and does not clear the list either:
  // the picker is drawn only for a coin, so a stale list is unreachable, and
  // clearing it would be a synchronous setState inside an effect.
  useEffect(() => {
    // An edit shows the quote it was saved with and cannot change it.
    if (kind === "equity" || editing) return;
    let cancelled = false;
    client.listQuotes(lockedSymbol ?? symbol)
      .then((q) => { if (!cancelled) setQuotes(q); })
      .catch(() => { if (!cancelled) setQuotes([]); });
    return () => { cancelled = true; };
  }, [client, kind, editing, lockedSymbol, symbol]);

  useEffect(() => { if (lockedSymbol) setSymbol(lockedSymbol); }, [lockedSymbol]);

  // "Tap again" goes back to rest on its own. The cleanup is what stops a
  // revert firing after the sheet has closed, and a re-arm from stacking two.
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => { armedAt.current = null; setArmed(false); }, CONFIRM_REVERT_MS);
    return () => clearTimeout(t);
  }, [armed]);

  // Filled after mount: a timestamp rendered on the server would not match the
  // client's, and it must be the phone's local time, not UTC.
  useEffect(() => {
    if (when === "") setWhen(localNow());
  }, [when]);

  // Amount, the fee checkbox and the summary are for a buy or a sell. A
  // transfer spends nothing, and its price is a cost basis, not a payment.
  const rich = mode === "trade" && (side === "buy" || side === "sell");

  async function submit() {
    if (editing) {
      // An edit keeps what was typed: the screen closes the form on success,
      // and blanking it here would show an empty form over a row that exists.
      const patch = original ? figurePatchFrom(formFields(), original) : null;
      if (!patch || !onSave || inFlight.current || deleteInFlight.current) return;
      inFlight.current = true;
      setSaving(true);
      setSaveError(null);
      try {
        await onSave(patch);
      } catch (e) {
        setSaveError(e instanceof Error && e.message ? e.message : "Could not save.");
      } finally {
        inFlight.current = false;
        setSaving(false);
      }
      return;
    }
    // Nothing to hand the transaction to: do nothing visible, rather than
    // empty the form as though it had been saved.
    if (!onSubmit) return;
    const tx = toNewTx(formFields());
    if (!tx) return;
    onSubmit(tx);
    setQuantity(""); setPrice(""); setFee(""); setAmount(""); setTyped([]); setSourceSymbol(""); setWhen(localNow());
  }

  async function tapDelete() {
    if (!onDelete || deleteInFlight.current || inFlight.current) return;
    if (!armed) {
      armedAt.current = performance.now();
      setSaveError(null);
      setArmed(true);
      return;
    }
    // Inert until the delay has passed: a double-tap's second half lands here.
    // Checked against the clock rather than state, so it cannot be late.
    if (!mayConfirm(armedAt.current, performance.now())) return;
    deleteInFlight.current = true;
    setDeleting(true);
    try {
      await onDelete();
    } catch (e) {
      setSaveError(e instanceof Error && e.message ? e.message : "Could not delete.");
    } finally {
      // Back to rest on failure too: a retry takes two deliberate taps again.
      deleteInFlight.current = false;
      armedAt.current = null;
      setArmed(false);
      setDeleting(false);
    }
  }

  function formFields(): TxFields {
    return {
      mode, symbol, side, quantity, price, fee, when,
      currency: mode === "cash" ? cashCurrency : currency,
      sourceSymbol,
      // Only a buy or a sell offers the amount; a stale one must not leak
      // into a transfer after the side is switched.
      amount: rich ? amount : "", feeIncluded, typed: rich ? typed : [],
    };
  }

  /**
   * Switching mode carries the side over, and the two vocabularies only
   * overlap on the transfers. Buy has no meaning for a bank balance and
   * Income has none for a coin purchase, so an unmapped side is reset rather
   * than left showing a value its own dropdown does not offer.
   */
  function switchMode(next: TxMode) {
    setMode(next);
    if (next === "cash" && (side === "buy" || side === "sell")) changeSide("transfer_in");
    if (next === "trade" && side === "income") changeSide("buy");
  }

  /**
   * The edit order belongs to the buy/sell form. Crossing into or out of it
   * clears it, so a figure typed on the other form is never hidden behind a
   * computed one by an order recorded before the switch.
   */
  function changeSide(next: NewTx["side"]) {
    const isRich = (s: NewTx["side"]) => s === "buy" || s === "sell";
    if (isRich(side) !== isRich(next)) { setAmount(""); setTyped([]); }
    setSide(next);
  }

  const input = field();
  // A stored symbol is an asset now, so the quote cannot be read out of it —
  // it is chosen for a coin and fixed by the venue for a listed security.
  // A stored row with no native currency was already in USD (that is the rule
  // the service follows), so an edit says so rather than guessing USDT.
  const currency = editing && quote === null
    ? "USD" : priceCurrency(lockedSymbol ?? symbol, kind, quote);
  const isCash = mode === "cash";
  const pricePlaceholder = `Price (${currency})`;

  // Any two of quantity, price and amount give the third. The summary and
  // `submit()` read the same computation, so what is previewed is what is stored.
  const resolved = rich ? resolveTrade(
    { quantity, price, amount, fee, feeIncluded, typed }, side,
  ) : null;
  // The derived slot is known from the edit order alone, so it is dimmed even
  // when its value cannot be computed yet; then it is blanked rather than left
  // showing a figure nobody typed.
  const derived = rich ? derivedField(typed) : null;
  const shown = (f: TradeField, raw: string, fmt: (n: number) => string) =>
    derived !== f ? raw : resolved ? fmt(resolved[f]) : "";
  const dim = (f: TradeField) => (derived === f ? " text-neutral-500" : "");
  // Dedupe-then-append keeps one entry per field, so a field edited repeatedly
  // cannot crowd the other typed one out of the order.
  const record = (f: TradeField, set: (v: string) => void, v: string) => {
    set(v);
    setTyped((t) => [...t.filter((x) => x !== f), f]);
  };
  const edit = (f: TradeField, set: (v: string) => void) => (e: { target: { value: string } }) =>
    record(f, set, e.target.value);
  // Save is reachable only while something the patch can carry has changed.
  // With no `original` there is nothing to judge against, so it stays off.
  const saveBlocked = editing && (saving || deleting || !original || !onSave || figurePatchFrom(formFields(), original) === null);
  const addButton = editing
    ? <Button onClick={submit} disabled={saveBlocked}>Save</Button>
    : <Button onClick={submit}><Plus size={14} aria-hidden />Add</Button>;
  // Read-only the way `lockedSymbol` is drawn: a field-shaped span, not a
  // disabled input, so it reads as a fact and not as a control that failed.
  const readOnly = (text: string, mono = false) => (
    <span className={`${input} text-neutral-400${mono ? " font-mono" : ""}`}>{text}</span>
  );
  const symbolControl = editing ? readOnly(isCash ? cashCurrency : symbol, true) : isCash ? (
    <select className={input} aria-label="Currency" value={cashCurrency}
            onChange={(e) => setCashCurrency(e.target.value)}>
      {DISPLAY_CURRENCIES.map((c) => (
        <option key={c} value={c}>{c} — {CURRENCY_NAMES[c]}</option>
      ))}
    </select>
  ) : lockedSymbol ? (
    <span className={`${input} font-mono text-neutral-400`}>{lockedSymbol}</span>
  ) : (
    <SymbolPicker className={`${input} uppercase w-28`} value={symbol} onChange={setSymbol} />
  );
  const sideSelect = editing ? readOnly((isCash ? CASH_SIDE_LABEL : SIDE_LABEL)[side]) : (
    <select className={input} value={side} onChange={(e) => changeSide(e.target.value as NewTx["side"])}>
      {isCash ? (
        <>
          <option value="transfer_in">Deposit</option>
          <option value="transfer_out">Withdrawal</option>
          <option value="income">Income</option>
        </>
      ) : (
        <>
          <option value="buy">Buy</option>
          <option value="sell">Sell</option>
          <option value="transfer_in">Transfer in</option>
          <option value="transfer_out">Transfer out</option>
        </>
      )}
    </select>
  );
  /*
   * What the price can be denominated in.
   *
   * A coin's options are the quote assets its market actually trades against.
   * An equity's are the currencies the app can display, with the ticker's
   * guess preselected — this slot used to be empty for an equity, and
   * `priceCurrency` treated the guess as final, so a euro price typed against
   * a suffix-less ticker was stored as dollars with nothing a person could do
   * about it. Roy's decision, 2026-12-12: guess, and let it be adjusted.
   */
  const priceCurrencies: readonly string[] = kind === "crypto" ? quotes : DISPLAY_CURRENCIES;
  const quoteSelect = editing ? (!isCash && readOnly(currency, true)) : !isCash && priceCurrencies.length > 0 && (
    <select className={input} aria-label="Price currency"
            value={currency} onChange={(e) => setQuote(e.target.value)}>
      {priceCurrencies.map((q) => <option key={q} value={q}>{q}</option>)}
    </select>
  );
  const whenInput = editing ? readOnly(fmtWhen(when)) : (
    <input className={input} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
  );
  // Absent in edit mode, and that is load-bearing. `figurePatchFrom` returns
  // null whenever the form's mode disagrees with the row's kind, so a picker
  // here would let a person switch it and see Save go dead with no reason
  // given. Without the picker that disagreement cannot be reached.
  // Above the fields, because it answers a question the person has before they
  // start typing rather than after. Only on the add path: an edit's row
  // already belongs somewhere.
  const destinationNote = destination && !editing && (
    <p className="text-xs text-neutral-500 mb-2">
      Saving to <span className="text-neutral-300">{destination}</span>
    </p>
  );

  const modePicker = !lockedSymbol && !editing && (
    <Segmented
      className="mb-3"
      value={mode}
      onChange={switchMode}
      options={[{ key: "trade", label: "Trade" }, { key: "cash", label: "Cash" }] as const}
    />
  );
  const shownError = saveError ?? error;
  const errorLine = shownError && <p className="text-xs text-red-500 mt-2">{shownError}</p>;
  // A destructive zone, edit mode only, below the fields and a rule. It names
  // the row it would destroy, from the stored row and not the typed fields:
  // a half-corrected quantity is not what gets deleted.
  // The armed label carries the quantity, which privacy mode masks, and that
  // is kept: an unmasked figure here would leak what the mode exists to hide.
  // Masked for privacy, dated so it is still specific: the date is not
  // sensitive, and it tells five BTC buys apart where "•••• BTC" cannot.
  const armedText = original
    ? armedLabel(formatQuantity(original.quantity), original.symbol, fmtWhen(new Date(original.time).toISOString()))
    : "";
  const deleteZone = editing && onDelete && original && (
    <div className="mt-6 pt-4 border-t border-neutral-800">
      <h3 className="text-sm font-medium">Delete this transaction</h3>
      <p className="text-[11px] text-neutral-400 mt-0.5">This cannot be undone.</p>
      <button
        type="button"
        onClick={tapDelete}
        disabled={deleting || saving}
        className={`mt-3 w-full min-h-11 px-3 rounded border text-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${
          armed ? "border-red-500 bg-red-950/40 text-red-400" : "border-red-900 text-red-500"
        }`}
      >
        <Trash2 size={14} aria-hidden />
        {deleting ? "Deleting…" : armed ? armedText : "Delete transaction…"}
      </button>
      {/* Present before it changes, which is what makes a screen reader say it:
          the button's own text changing on arming is often not re-announced,
          and the second tap deletes. */}
      <span className="sr-only" role="status" aria-live="polite">{armed && !deleting ? armedText : ""}</span>
    </div>
  );
  // Never in edit mode: "Use X" would write today's price over a historical one.
  const showLive = !editing && livePrice != null && livePrice > 0;

  if (rich) {
    // A deliberate layout rather than one wrapping row: the figure a person has
    // in front of them (what left the bank) first and full width, then the two
    // figures worked out from it, then the fee. Each row is a grid so a phone
    // never wraps it.
    return (
      <div className="mb-4">
        {destinationNote}
        {modePicker}
        <div className="flex gap-2 flex-wrap items-center mb-2">
          {symbolControl}{sideSelect}{quoteSelect}{whenInput}
        </div>
        <div className="grid gap-2">
          <input className={`${input} w-full${dim("amount")}`} aria-label={`Amount (${currency})`}
                 value={shown("amount", amount, amountFieldValue)}
                 onChange={edit("amount", setAmount)}
                 placeholder={`Amount (${currency})`} inputMode="decimal" />
          <div className="grid grid-cols-2 gap-2">
            <input className={`${input} min-w-0${dim("quantity")}`} aria-label="Quantity"
                   value={shown("quantity", quantity, quantityFieldValue)}
                   onChange={edit("quantity", setQuantity)}
                   placeholder="Quantity" inputMode="decimal" />
            <input className={`${input} min-w-0${dim("price")}`} aria-label={pricePlaceholder}
                   value={shown("price", price, priceFieldValue)}
                   onChange={edit("price", setPrice)}
                   placeholder={pricePlaceholder} inputMode="decimal" />
          </div>
          {/* Deliberately not `money()`: it formats in the display currency and
              would print a USDT price with a euro sign. 11px is BRAND.md's floor. */}
          {showLive && (
            <button type="button" onClick={() => record("price", setPrice, priceFieldValue(livePrice))}
                    className="justify-self-start text-[11px] text-neutral-400 underline underline-offset-2">
              Use {fmtQuote(livePrice)}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2 items-center">
            <input className={`${input} min-w-0`} value={fee} onChange={(e) => setFee(e.target.value)}
                   placeholder="Fee" aria-label="Fee" inputMode="decimal" />
            <label className="flex min-h-11 items-center gap-2 text-[11px] text-neutral-400">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={feeIncluded}
                     onChange={(e) => setFeeIncluded(e.target.checked)} />
              Amount includes the fee
            </label>
          </div>
        </div>
        {resolved && (
          // Deliberately not `money()`, and so not masked by privacy mode.
          // `money()` formats in the display currency, and these figures are in
          // the quote currency the picker names; it is spelled out beside them.
          // The summary only adds up numbers just typed into the unmasked
          // fields above it, so masking the total would hide nothing.
          <div className="mt-3 text-[11px] text-neutral-400 tabular-nums">
            <p>
              {formatQuantity(resolved.quantity)} {(lockedSymbol ?? symbol).toUpperCase()} at{" "}
              {fmtQuote(resolved.price)} {currency}
            </p>
            {summaryLines(resolved, side).map((l) => (
              <p key={l.label} className={l.label.startsWith("Total") ? "text-neutral-300" : undefined}>
                {l.label} {fmtQuote(l.value)} {currency}
              </p>
            ))}
          </div>
        )}
        <div className="mt-3">{addButton}</div>
        {errorLine}
        {deleteZone}
      </div>
    );
  }

  return (
    <div className="mb-4">
      {destinationNote}
        {modePicker}
      <div className="flex gap-2 flex-wrap items-center">
        {symbolControl}{sideSelect}
        <input className={`${input} w-32`} value={quantity} onChange={(e) => setQuantity(e.target.value)}
               placeholder={isCash ? "Amount" : "Quantity"} inputMode="decimal" />
        {/* Only for income, and optional: bank interest is paid by nothing. */}
        {isCash && side === "income" && editing && sourceSymbol && readOnly(sourceSymbol, true)}
        {isCash && side === "income" && !editing && (
          // `placeholder:normal-case` because `uppercase` applies to the
          // placeholder too, and "PAID BY (OPTIONAL)" shouts a hint that
          // BRAND.md wants in sentence case. Typed tickers still uppercase.
          <SymbolPicker className={`${input} uppercase placeholder:normal-case w-36`}
                        value={sourceSymbol} onChange={setSourceSymbol}
                        placeholder="Paid by (optional)" />
        )}
        {quoteSelect}
        {/* No price and no fee in cash mode: one euro is worth one euro, and
            a price box beside an amount box invites typing the amount twice. */}
        {!isCash && (
          <input className={`${input} w-32`} value={price} onChange={(e) => setPrice(e.target.value)}
                 placeholder={pricePlaceholder} inputMode="decimal" />
        )}
        {!isCash && showLive && (
          <button type="button" onClick={() => setPrice(priceFieldValue(livePrice))}
                  className="text-[11px] text-neutral-400 underline underline-offset-2">
            Use {fmtQuote(livePrice)}
          </button>
        )}
        {!isCash && (
          <input className={`${input} w-24`} value={fee} onChange={(e) => setFee(e.target.value)}
                 placeholder="Fee" inputMode="decimal" />
        )}
        {whenInput}
        {addButton}
      </div>
      {errorLine}
      {deleteZone}
    </div>
  );
}
