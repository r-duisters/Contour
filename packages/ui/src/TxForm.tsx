"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import SymbolPicker from "@/components/SymbolPicker";
import { useDataClient } from "@/data/client/context";
import {
  priceCurrency, resolveTrade, summaryLines, toNewTx,
  type NewTx, type TradeField, type TxMode,
} from "./tx-fields";
import Segmented from "./Segmented";
import { DISPLAY_CURRENCIES, CURRENCY_NAMES } from "@/core/currencies";
import { priceDigits, priceFieldValue } from "@/lib/price-format";
import Button from "./Button";
import { field } from "./field";
import { quantity as formatQuantity } from "@/lib/display";

export type { NewTx } from "./tx-fields";

/** A datetime-local value for right now, in the device's own timezone. */
function localNow(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A resolved quantity as a form value: eight places at most, never padded. */
function quantityFieldValue(n: number): string {
  return n.toFixed(8).replace(/\.?0+$/, "");
}

/** A resolved amount as a form value: cents, never padded. */
function amountFieldValue(n: number): string {
  return String(Number(n.toFixed(2)));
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
  onSubmit, error, lockedSymbol, livePrice, assetType = "crypto",
}: {
  onSubmit: (tx: NewTx) => void;
  error: string | null;
  lockedSymbol?: string;
  livePrice?: number | null;
  /** Decides whether the price currency is a choice or the venue's. */
  assetType?: "crypto" | "equity";
}) {
  const client = useDataClient();
  const [symbol, setSymbol] = useState(lockedSymbol ?? "BTC");
  const [side, setSide] = useState<NewTx["side"]>("buy");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [fee, setFee] = useState("");
  // What was spent or received. Checked by default: the figure a person quotes,
  // and the one an exchange confirms and a statement shows, is what left the bank.
  const [amount, setAmount] = useState("");
  const [feeIncluded, setFeeIncluded] = useState(true);
  // Edit order, oldest first, at most one entry per field. The two most recent
  // are what was typed; the other is derived (see `resolveTrade`).
  const [typed, setTyped] = useState<TradeField[]>([]);
  const [when, setWhen] = useState("");
  const [quote, setQuote] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<string[]>([]);
  const [mode, setMode] = useState<TxMode>("trade");
  const [cashCurrency, setCashCurrency] = useState("EUR");
  const [sourceSymbol, setSourceSymbol] = useState("");

  // Which currencies this coin actually trades against. An equity has no
  // choice to offer, so it does not ask — and does not clear the list either:
  // the picker is drawn only for a coin, so a stale list is unreachable, and
  // clearing it would be a synchronous setState inside an effect.
  useEffect(() => {
    if (assetType === "equity") return;
    let cancelled = false;
    client.listQuotes(lockedSymbol ?? symbol)
      .then((q) => { if (!cancelled) setQuotes(q); })
      .catch(() => { if (!cancelled) setQuotes([]); });
    return () => { cancelled = true; };
  }, [client, assetType, lockedSymbol, symbol]);

  useEffect(() => { if (lockedSymbol) setSymbol(lockedSymbol); }, [lockedSymbol]);

  // Filled after mount: a timestamp rendered on the server would not match the
  // client's, and it must be the phone's local time, not UTC.
  useEffect(() => {
    if (when === "") setWhen(localNow());
  }, [when]);

  function submit() {
    const tx = toNewTx({
      mode, symbol, side, quantity, price, fee, when,
      currency: mode === "cash" ? cashCurrency : currency,
      sourceSymbol, amount, feeIncluded, typed,
    });
    if (!tx) return;
    onSubmit(tx);
    setQuantity(""); setPrice(""); setFee(""); setAmount(""); setTyped([]); setSourceSymbol(""); setWhen(localNow());
  }

  /**
   * Switching mode carries the side over, and the two vocabularies only
   * overlap on the transfers. Buy has no meaning for a bank balance and
   * Income has none for a coin purchase, so an unmapped side is reset rather
   * than left showing a value its own dropdown does not offer.
   */
  function switchMode(next: TxMode) {
    setMode(next);
    if (next === "cash" && (side === "buy" || side === "sell")) setSide("transfer_in");
    if (next === "trade" && side === "income") setSide("buy");
  }

  const input = field();
  // A stored symbol is an asset now, so the quote cannot be read out of it —
  // it is chosen for a coin and fixed by the venue for a listed security.
  const currency = priceCurrency(lockedSymbol ?? symbol, assetType, quote);
  const isCash = mode === "cash";
  const pricePlaceholder = `Price (${currency})`;

  // Any two of quantity, price and amount give the third. The summary and
  // `submit()` read the same computation, so what is previewed is what is stored.
  const resolved = isCash ? null : resolveTrade(
    { quantity, price, amount, fee, feeIncluded, typed }, side,
  );
  const derived = resolved?.derived;
  // The third figure is shown, dimmed; editing it makes it typed. The
  // dedupe-then-append keeps one entry per field, so a field edited repeatedly
  // cannot crowd the other typed one out of the order.
  const shown = (f: TradeField, raw: string, fmt: (n: number) => string) =>
    resolved && derived === f ? fmt(resolved[f]) : raw;
  const dim = (f: TradeField) => (derived === f ? " text-neutral-500" : "");
  const edit = (f: TradeField, set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setTyped((t) => [...t.filter((x) => x !== f), f]);
  };
  return (
    <div className="mb-4">
      {!lockedSymbol && (
        <Segmented
          className="mb-3"
          value={mode}
          onChange={switchMode}
          options={[{ key: "trade", label: "Trade" }, { key: "cash", label: "Cash" }] as const}
        />
      )}
      <div className="flex gap-2 flex-wrap items-center">
        {isCash ? (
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
        )}
        <select className={input} value={side} onChange={(e) => setSide(e.target.value as NewTx["side"])}>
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
        <input className={`${input} w-32${isCash ? "" : dim("quantity")}`}
               value={isCash ? quantity : shown("quantity", quantity, quantityFieldValue)}
               onChange={isCash ? (e) => setQuantity(e.target.value) : edit("quantity", setQuantity)}
               placeholder={isCash ? "Amount" : "Quantity"} inputMode="decimal" />
        {/* Only for income, and optional: bank interest is paid by nothing. */}
        {isCash && side === "income" && (
          // `placeholder:normal-case` because `uppercase` applies to the
          // placeholder too, and "PAID BY (OPTIONAL)" shouts a hint that
          // BRAND.md wants in sentence case. Typed tickers still uppercase.
          <SymbolPicker className={`${input} uppercase placeholder:normal-case w-36`}
                        value={sourceSymbol} onChange={setSourceSymbol}
                        placeholder="Paid by (optional)" />
        )}
        {!isCash && assetType === "crypto" && quotes.length > 0 && (
          <select className={input} aria-label="Price currency"
                  value={currency} onChange={(e) => setQuote(e.target.value)}>
            {quotes.map((q) => <option key={q} value={q}>{q}</option>)}
          </select>
        )}
        {/* No price and no fee in cash mode: one euro is worth one euro, and
            a price box beside an amount box invites typing the amount twice. */}
        {!isCash && (
          <input className={`${input} w-32${dim("price")}`}
                 value={shown("price", price, priceFieldValue)}
                 onChange={edit("price", setPrice)}
                 placeholder={pricePlaceholder} inputMode="decimal" />
        )}
        {!isCash && (
          <input className={`${input} w-32${dim("amount")}`} aria-label={`Amount (${currency})`}
                 value={shown("amount", amount, amountFieldValue)}
                 onChange={edit("amount", setAmount)}
                 placeholder={`Amount (${currency})`} inputMode="decimal" />
        )}
        {/* Deliberately not `money()`: that formats in the *display* currency
            and would print a USDT price as "€2.489,64" for anyone reading in
            euros. The figure here is in the field's own currency, which the
            placeholder beside it already names. 11px is BRAND.md's floor. */}
        {!isCash && livePrice != null && livePrice > 0 && (
          <button
            type="button"
            onClick={() => setPrice(priceFieldValue(livePrice))}
            className="text-[11px] text-neutral-400 underline underline-offset-2"
          >
            Use {livePrice.toLocaleString("en-US", {
              maximumFractionDigits: priceDigits(livePrice),
            })}
          </button>
        )}
        {!isCash && (
          <input className={`${input} w-24`} value={fee} onChange={(e) => setFee(e.target.value)}
                 placeholder="Fee" inputMode="decimal" />
        )}
        <input className={input} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        <Button onClick={submit}><Plus size={14} aria-hidden />Add</Button>
      </div>
      {!isCash && (
        <label className="mt-2 flex items-center gap-2 text-[11px] text-neutral-400">
          <input type="checkbox" checked={feeIncluded}
                 onChange={(e) => setFeeIncluded(e.target.checked)} />
          Amount includes the fee
        </label>
      )}
      {resolved && (
        // Deliberately not `money()`, and so not masked by privacy mode. `money()`
        // formats in the display currency, and these figures are in the quote
        // currency the picker names; the currency is spelled out beside them.
        // The summary only adds up numbers just typed into the unmasked fields
        // above it, so masking the total would hide nothing.
        <div className="mt-2 text-[11px] text-neutral-500 tabular-nums">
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
      {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
    </div>
  );
}
