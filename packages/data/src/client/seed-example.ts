import { EXAMPLE_PORTFOLIO_NAME, exampleRows } from "@/core/example-portfolio";
import type { DataClient, NewTransactionInput, PortfolioRef } from "./data-client";

/**
 * Put the example portfolio into whatever store this client is over.
 *
 * It drives the ordinary `DataClient` methods rather than reaching for a
 * store: there is no second write path to keep in step, the device and the
 * web app both get it unchanged, and the rows go through exactly the
 * conversion a typed-in transaction goes through — `addTransaction` turns each
 * native price into USD at the rate on that trade's own date. That last part
 * is the reason this is async and can fail: the rate comes over the network.
 *
 * Two decisions worth keeping:
 *
 * **It is idempotent by name.** The wizard can be run twice and a button can
 * be tapped twice. A second example portfolio would be untidy; *doubled rows
 * inside the first* would be worse than not offering the feature at all,
 * because every figure would then be wrong in a way that still looks
 * plausible. So an existing portfolio with this exact name is returned as-is.
 *
 * **A failure leaves nothing behind.** A seed that stops at row four has
 * created a portfolio whose totals are wrong and which says nothing about it.
 * The portfolio is removed again and the original error is rethrown, so the
 * caller can tell somebody what happened instead of showing them a portfolio
 * they will discover is broken later.
 */
export async function seedExamplePortfolio(client: DataClient): Promise<PortfolioRef> {
  const existing = (await client.listPortfolios()).find((p) => p.name === EXAMPLE_PORTFOLIO_NAME);
  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      createdAt: existing.createdAt,
      updatedAt: existing.createdAt,
    };
  }

  const created = await client.createPortfolio(EXAMPLE_PORTFOLIO_NAME);
  try {
    for (const row of exampleRows()) {
      await client.addTransaction(created.id, toInput(row));
    }
  } catch (cause) {
    // The cleanup must not replace the reason. A seed that failed because the
    // phone had no signal, reported as "could not delete a portfolio", sends
    // somebody looking in the wrong place.
    await client.deletePortfolio(created.id).catch(() => undefined);
    throw cause;
  }
  return created;
}

/**
 * The example rows are declared in `packages/core`, which cannot name
 * `NewTransactionInput` — core does not depend on this package. This is where
 * the two shapes meet, and the only place that has to know they agree.
 */
function toInput(row: ReturnType<typeof exampleRows>[number]): NewTransactionInput {
  return {
    symbol: row.symbol,
    side: row.side as NewTransactionInput["side"],
    quantity: row.quantity,
    price: row.price,
    fee: row.fee,
    time: row.time,
    nativeCurrency: row.nativeCurrency,
    nativePrice: row.nativePrice,
    nativeFee: 0,
    assetType: row.assetType,
    sourceSymbol: row.sourceSymbol ?? null,
    note: row.note,
  };
}
