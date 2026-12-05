import { z } from "zod";
import type { Transaction } from "@/data/ports/store";

export const TxInput = z.object({
  symbol: z.string().min(1).max(20),
  side: z.enum(["buy", "sell", "transfer_in", "transfer_out", "income"]),
  quantity: z.number().positive(),
  price: z.number().nonnegative(),
  fee: z.number().nonnegative().default(0),
  time: z.number().int().positive(), // ms timestamp
  note: z.string().max(500).optional(),
  // Optional, with no default: absent must stay absent. A default here would
  // arrive on a POST that never mentioned the currency — the same way a
  // defaulted `fee` once erased part of a cost basis. `TxPatch` no longer
  // derives from this schema (it is its own three-key `.strict()` object, so
  // an edit cannot name an identity field), but the rule still binds here.
  nativeCurrency: z.string().min(1).max(12).optional(),
  nativePrice: z.number().nonnegative().optional(),
  nativeFee: z.number().nonnegative().optional(),
  // Both optional and both without a default, for the reason above: the POST
  // route supplies "crypto" itself, so a default here would only serve to
  // arrive on a PATCH that never mentioned the asset type and rewrite a cash
  // row as a coin.
  assetType: z.enum(["crypto", "equity", "cash"]).optional(),
  sourceSymbol: z.string().min(1).max(32).nullable().optional(),
});

/**
 * The body of a PATCH: the three figures an edit may change, and nothing else.
 *
 * It is strict because it used to be `TxInput.partial()`, and `.partial()`
 * keeps defaults: a PATCH that only changed a price arrived carrying `fee: 0`,
 * and the update wrote that zero over the stored fee, silently erasing part of
 * a cost basis. Here every key is optional with no default, so absent means
 * absent, and an identity field (symbol, side, asset type, time) is a 400 at
 * the door rather than something the service has to catch. The figures are in
 * the row's own currency; the service converts them.
 */
export const TxPatch = z
  .object({
    quantity: z.number().positive(),
    nativePrice: z.number().nonnegative(),
    nativeFee: z.number().nonnegative(),
  })
  .partial()
  .strict();

export function serializeTx(tx: Transaction) {
  return {
    id: tx.id,
    portfolioId: tx.portfolioId,
    symbol: tx.symbol,
    assetType: tx.assetType,
    side: tx.side,
    quantity: tx.quantity,
    price: tx.price,
    fee: tx.fee,
    time: Number(tx.time),
    note: tx.note,
    nativeCurrency: tx.nativeCurrency,
    nativePrice: tx.nativePrice,
    nativeFee: tx.nativeFee,
    sourceSymbol: tx.sourceSymbol,
  };
}
