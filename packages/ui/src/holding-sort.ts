/**
 * How the holdings list is ordered, and what each ordering is called.
 *
 * It lives in its own module because the two answers have to agree. Issue #36:
 * the control offered "gain %" and ordered by unrealised gain on cost, while
 * the rows beside it drew each asset's change over the selected period. Both
 * figures are real. Neither is wrong. But on the sample portfolio NVIDIA's
 * +49.6% sat below Microsoft's +6.0%, and a list whose order does not follow
 * the column it sits next to reads as broken however defensible the key is.
 *
 * So the label now names the figure it sorts on, and the figure the rows
 * actually display has an ordering of its own. Add a key here and the select
 * grows with it; `SORT_OPTIONS` is what the screen draws, so the two cannot
 * drift apart the way the label and the key did.
 */

export type SortKey =
  | "value" | "change" | "pnlPct" | "pnl" | "realized" | "quantity" | "symbol";

/** Everything the comparator reads. A screen's row type is a superset. */
export type SortableHolding = {
  symbol: string;
  quantity: number;
  costBasis: number;
  realizedPnl: number;
  value: number | null;
  unrealizedPnl: number | null;
};

/**
 * In the order the select lists them. Lower case, per `BRAND.md`: these are
 * bare labels, not sentences.
 *
 * "change %" is period-dependent — it means the window the chart above is
 * drawing — and the label does not say which, because the rows carry the
 * figures and the period word is already on the screen above them.
 */
export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "value", label: "value" },
  { key: "change", label: "change %" },
  { key: "pnlPct", label: "unrealised %" },
  { key: "pnl", label: "unrealised P&L" },
  { key: "realized", label: "realised P&L" },
  { key: "quantity", label: "quantity" },
  { key: "symbol", label: "name" },
];

/**
 * `changes` is the per-asset period change the rows draw, keyed by symbol —
 * the same map, so the order cannot disagree with the figures.
 *
 * Anything without an answer sorts last: `-Infinity` rather than 0, because a
 * holding with no price, no cost basis or no period figure is unknown, and
 * ranking unknown above everything that fell would be the same substitution of
 * zero for unknown that `BRAND.md` forbids in a figure.
 */
export function compareHoldings<T extends SortableHolding>(
  key: SortKey,
  changes: Record<string, number>,
): (a: T, b: T) => number {
  const onCost = (h: T) =>
    h.costBasis > 0 && h.unrealizedPnl !== null ? h.unrealizedPnl / h.costBasis : -Infinity;
  const period = (h: T) => changes[h.symbol] ?? -Infinity;

  switch (key) {
    case "symbol": return (a, b) => a.symbol.localeCompare(b.symbol);
    case "quantity": return (a, b) => b.quantity - a.quantity;
    case "pnl": return (a, b) => (b.unrealizedPnl ?? -Infinity) - (a.unrealizedPnl ?? -Infinity);
    case "realized": return (a, b) => b.realizedPnl - a.realizedPnl;
    case "pnlPct": return (a, b) => onCost(b) - onCost(a);
    case "change": return (a, b) => period(b) - period(a);
    default: return (a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity);
  }
}
