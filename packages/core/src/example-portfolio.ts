/**
 * A portfolio to look at before you have one of your own.
 *
 * An empty portfolio tracker shows nothing: every screen here is derived from
 * transactions, so somebody who has just installed the app would have to type
 * in real holdings before finding out whether they want to — the wrong order,
 * and it asks for trust the app has not earned yet.
 *
 * **Every price below is a real historical close**, read from Binance and
 * Yahoo on 2026-12-12, on the date the row claims. Do not round them, tidy
 * them, or move the dates to something memorable. The reason is not
 * pedantry: `insights.ts` attributes a gain to what the asset did and what
 * the exchange rate did, and `attribution.ts` splits those apart using the
 * rate on each row's own date. Invent the prices and those screens explain a
 * market move that never happened, in detail, convincingly. Fixed real dates
 * also beat dates relative to install, which would claim a purchase at a
 * price the asset never traded at.
 *
 * The set is chosen to light up every screen rather than to look tidy:
 *
 * - **Two currencies.** ASML and Shell are bought in euros on Amsterdam, so
 *   `attribution.ts` has something to attribute. Shell is `SHELL.AS` and not
 *   `SHEL.L` because the London listing is quoted in *pence*, which is a unit
 *   trap not worth baking into demo data.
 * - **Both directions.** Crypto is deep in drawdown and the equities are up,
 *   so both colour paths are exercised and the demo is not a sales pitch.
 * - **A partial exit.** Sixteen NVDA bought, eight sold near the peak: that
 *   leaves Insights a realised figure *and* a live position, where a full
 *   exit would empty one of them.
 * - **A dividend.** Shell pays one, as `side: "income"` — a cash row
 *   attributed to the security that paid it, which must never touch that
 *   security's position. Both rows name the same company, which is exactly
 *   why that is the mistake worth having a row for.
 *
 * Fees are zero throughout. A fee nobody chose is a number the demo has to
 * explain.
 *
 * These rows are deliberately *not* typed as `NewTransactionInput`: that type
 * lives in `packages/data`, and `packages/core` does not depend on it. The
 * shape matches structurally, and `seed-example.ts` is where the two meet.
 */

/** The name the seeded portfolio carries, so nobody mistakes it for theirs. */
export const EXAMPLE_PORTFOLIO_NAME = "Example portfolio";

export type ExampleRow = {
  symbol: string;
  side: "buy" | "sell" | "income";
  quantity: number;
  /** Always 0 here; `seed-example.ts` supplies the USD figure the port wants. */
  price: number;
  fee: number;
  /** ms since epoch, midnight UTC on the stated day. */
  time: number;
  nativeCurrency: string;
  nativePrice: number;
  assetType: "crypto" | "equity" | "cash";
  sourceSymbol?: string;
  note?: string;
};

const on = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function exampleRows(): ExampleRow[] {
  return [
    // 2024-05-15 — before the run-up, so two of these look clever and one does not.
    row("2024-05-15", "BTC", "buy", 0.05, 66274, "USD", "crypto"),
    row("2024-05-15", "AAPL", "buy", 12, 187.43, "USD", "equity"),
    row("2024-05-15", "NVDA", "buy", 16, 91.36, "USD", "equity"),

    // 2024-11-15 — the euro pair.
    row("2024-11-15", "ASML.AS", "buy", 3, 635, "EUR", "equity"),
    row("2024-11-15", "SHELL.AS", "buy", 45, 31.06, "EUR", "equity"),

    // 2025-03-14
    row("2025-03-14", "ETH", "buy", 0.8, 2006, "USD", "crypto"),
    row("2025-03-14", "MSFT", "buy", 6, 378.77, "USD", "equity"),

    // 2025-09-15 — half the NVDA out, near its high.
    row("2025-09-15", "NVDA", "sell", 8, 177.75, "USD", "equity"),

    // 2025-09-22 — Shell's quarterly dividend on 45 shares.
    {
      ...row("2025-09-22", "EUR", "income", 14.85, 1, "EUR", "cash"),
      sourceSymbol: "SHELL.AS",
      note: "Quarterly dividend",
    },
  ];
}

function row(
  date: string,
  symbol: string,
  side: ExampleRow["side"],
  quantity: number,
  nativePrice: number,
  nativeCurrency: string,
  assetType: ExampleRow["assetType"],
): ExampleRow {
  return {
    symbol,
    side,
    quantity,
    price: 0,
    fee: 0,
    time: on(date),
    nativeCurrency,
    nativePrice,
    assetType,
  };
}
