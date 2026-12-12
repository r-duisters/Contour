/**
 * What an equity quote *is*, and the ticker facts that need no network.
 *
 * The three providers that produce these live in
 * `packages/data/src/sources/equity.ts`, against an injected `Net`; they import
 * this interface so the two cannot drift on the shape of a quote.
 */

/**
 * `instrumentType` is the provider's own word for what the security is —
 * Yahoo answers "EQUITY" or "ETF". It is grouping information only: nothing
 * writes it back, because `Transaction.assetType` describes how the app
 * prices a holding, not how a fund differs from a share.
 */
export type EquityQuote = {
  price: number; currency: string; prevClose?: number; name?: string;
  instrumentType?: string;
};

/** A source of stock/ETF prices. Symbols are exchange tickers (ASML.AS, AMD). */
export interface EquitySource {
  readonly name: string;
  quotes(symbols: string[]): Promise<Record<string, EquityQuote>>;
  /** Daily closes for a chart; empty when the source cannot serve history. */
  history?(symbol: string, range: string, interval?: string): Promise<{ t: number; c: number }[]>;
}

/**
 * Exchange-suffix → trading currency, for sources that omit it.
 *
 * A guess, and named one deliberately. The suffix is a Yahoo convention and a
 * person typing a holding in by hand often leaves it off, so this answered USD
 * for every European listing entered as a bare ticker — storing a euro figure
 * as a dollar one, which misstates the cost basis by the exchange rate. It is
 * the form's default now rather than its verdict: whoever is entering the
 * trade can say what they actually paid in. Roy's decision, 2026-12-12.
 *
 * Only currencies the app can display are mapped, because one it cannot
 * display it also cannot convert — Taipei's `.TW` is absent for that reason,
 * not by oversight. An unmapped suffix still reads as USD, and the override is
 * what covers it.
 */
export function currencyForTicker(symbol: string): string {
  const suffix = symbol.includes(".") ? symbol.split(".").pop()!.toUpperCase() : "";
  const bySuffix: Record<string, string> = {
    // Euro area. `HE`, `IR` and `AT` were the gap that started this: Helsinki,
    // Dublin and Athens all read as dollars.
    AS: "EUR", PA: "EUR", DE: "EUR", F: "EUR", BR: "EUR", MI: "EUR", MC: "EUR", LS: "EUR",
    VI: "EUR", HE: "EUR", IR: "EUR", AT: "EUR", TL: "EUR", RG: "EUR", VS: "EUR",
    // The rest of Europe.
    L: "GBP", SW: "CHF", ST: "SEK", OL: "NOK", CO: "DKK", IC: "ISK",
    WA: "PLN", PR: "CZK", BD: "HUF", RO: "RON", IS: "TRY",
    // The Americas and the Pacific.
    TO: "CAD", SA: "BRL", MX: "MXN", AX: "AUD", NZ: "NZD",
    // Asia and the Middle East.
    T: "JPY", HK: "HKD", SS: "CNY", SZ: "CNY", KS: "KRW", KQ: "KRW", SI: "SGD",
    NS: "INR", BO: "INR", JK: "IDR", KL: "MYR", BK: "THB", TA: "ILS", JO: "ZAR",
  };
  return bySuffix[suffix] ?? "USD";
}

/** True for tickers that look like exchange-listed securities rather than coins. */
export function isEquityTicker(symbol: string): boolean {
  return /\.[A-Z]{1,4}$/.test(symbol.toUpperCase());
}
