"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookText } from "lucide-react";
import PageLabel from "@/components/PageLabel";
import { useDataClient } from "@/data/client/context";
import EmptyState from "@/components/EmptyState";
import TransactionRow from "@/components/TransactionRow";
import Sheet from "@/components/Sheet";
import TxForm from "@/components/TxForm";
import { datetimeLocalFrom, txFieldsFrom } from "@/components/tx-fields";
import type { TransactionDto } from "@/data/client/data-client";
import { annotateLedger, type TxSide } from "@/lib/portfolio";
import type { DisplayCurrency } from "@/lib/currencies";
import { money, quantity, setDisplayCurrency } from "@/lib/display";
import { useCachedValuation, useLastPortfolio } from "@/components/useCachedValuation";
import { pickPortfolio } from "@/core/portfolio-selection";
import { KEYS, readKey } from "@/lib/storage-keys";
import StaleNote from "@/components/StaleNote";
import { usePrivacy } from "@/components/usePrivacy";
import Button from "@/components/Button";
import { field } from "@/components/field";

/**
 * What went in, what came out, and what it cost.
 *
 * Split out of Insights, which was answering two questions at once: how the
 * portfolio has performed, and what it has cost. Benchmarks and contributors
 * are performance and stay there; cost basis, realised profit, fees and the
 * January valuation are accounting and live here.
 */

type Totals = {
  value: number; costBasis: number; realizedPnl: number;
  fees: number; unrealizedPnl: number; cash?: number;
};
type CashRow = { symbol: string; quantity: number; value: number | null; unreliable?: boolean };
type Snap = {
  date: string;
  total: number;
  /** Absent — not zero — when the portfolio held nothing on the date. */
  unpriced?: number;
  rows: { symbol: string; assetType: string; quantity: number; value: number | null }[];
};

/** What the row needs, out of the rows the client already returns. */
type LedgerTx = {
  id: string;
  symbol: string;
  side: TxSide;
  quantity: number;
  price: number;
  fee: number;
  time: number;
  /** Read only to keep an exchange rate off a cash row's sub-line. */
  assetType: string;
};

/**
 * Rows revealed at a time. Ten matches the asset page's page size, so the two
 * lists grow at the same rate and neither feels denser than the other.
 */
const PER_PAGE = 10;

export default function LedgerScreen() {
  const client = useDataClient();
  const [portfolioId, setPortfolioId] = useState<string | null>(null);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [cashRows, setCashRows] = useState<CashRow[]>([]);
  // Which portfolio to ask the cache about before the list of portfolios has
  // arrived. The fetch below still decides; this only picks the screen the
  // user most likely left.
  const remembered = useLastPortfolio();
  const { cached, at: stale, remember } = useCachedValuation(portfolioId ?? remembered);
  const [byYear, setByYear] = useState<{ year: number; net: number }[]>([]);
  const [txs, setTxs] = useState<LedgerTx[]>([]);
  const [shownTxs, setShownTxs] = useState(PER_PAGE);
  const [snapDate, setSnapDate] = useState("");
  const [snap, setSnap] = useState<Snap | null>(null);
  const [snapLoading, setSnapLoading] = useState(false);
  const [currency, setCurrency] = useState<DisplayCurrency | null>(null);
  usePrivacy(); // re-render when amounts are hidden or shown

  // Last night's accounting rows, on screen while the priced valuation loads.
  // Derived rather than copied into state: the cache is a stand-in for what
  // has not arrived, and two copies of the same figures can disagree.
  //
  // **One assignment, so there is one winner.** This was two — a fetched
  // currency set in the effect below and the cached one set here on every
  // render — and the render-time call reclaimed the global the moment the
  // valuation resolved, because storing it repopulates `cached`. The sign in
  // front of the figures is not a matter of precedence anyway: `money()` reads
  // a module variable, so one answer serves the tiles and the rows both, and
  // it has to be the currency the figures on screen are actually in. The
  // fetched one says that when it has arrived — the valuation and the ledger
  // now agree on it, both converting through `displayContext` — and last
  // night's cache says it while the figures on screen are last night's.
  //
  // Set during render rather than in an effect for the reason it always was:
  // an effect runs after the figures below have already been formatted, and
  // with the cache derived rather than copied into state there is no second
  // render to correct them. The call is an idempotent assignment, so repeating
  // it costs nothing.
  setDisplayCurrency(currency ?? cached?.currency ?? "USD");
  const shownTotals = totals ?? cached?.totals ?? null;
  const shownCash = totals ? cashRows : (cached?.holdings.filter((h) => h.assetType === "cash") ?? []);

  // Box 3 is assessed on 1 January, so that is the date worth defaulting to.
  useEffect(() => { setSnapDate(`${new Date().getFullYear()}-01-01`); }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = await client.listPortfolios().catch(() => null);
      // The chosen portfolio, not the first. Reading `list[0]` is why the
      // ledger showed COST BASIS $0.00 beside a portfolio holding $31,240.
      // Issue #27.
      const id = list
        ? pickPortfolio(readKey(KEYS.lastPortfolio), list.map((p) => p.id)) ?? undefined
        : undefined;
      if (!id || cancelled) return;
      setPortfolioId(id);
      // Both in flight at once, each falling back on its own: the accounting
      // rows and the per-year bars are independent, and the priced valuation
      // is the slow half.
      const [val, ins, detail] = await Promise.all([
        client.getValuation(id).catch(() => null),
        client.getInsights(id).catch(() => null),
        // The ledger's own subject, already in the display currency. Not a
        // plain store read: it resolves a display context and a range of
        // dated rates, so first paint waits on Frankfurter — one round trip
        // on the web, up to two upstream requests on the device. Cheap in
        // steady state, where an hour of spot-rate cache and a thirty-day
        // rate entry answer it without the network.
        client.getDisplayTransactions(id).catch(() => null),
      ]);
      if (cancelled) return;
      setTxs((detail?.transactions ?? []) as LedgerTx[]);
      setCurrency(detail?.currency ?? val?.currency ?? null);
      // A failed valuation leaves whatever the cache put on screen: replacing
      // real figures with "Loading…" because a refresh failed is strictly
      // worse than showing them and saying when they are from.
      if (val) {
        setTotals(val.totals);
        setCashRows(val.holdings.filter((h) => h.assetType === "cash"));
        remember(id, val);
      }
      setByYear(ins?.byYear ?? []);
    })();
    return () => { cancelled = true; };
  }, [client, remember]);

  const [refreshFailed, setRefreshFailed] = useState(false);
  const [lateError, setLateError] = useState<string | null>(null);
  // The accounting rows above the list move with every correction: a figure
  // fixed on a row that leaves "Cost basis" and "Fees paid" as they were would
  // be a screen that disagrees with itself. Each falls back on what is on
  // screen, as the first load does.
  const reloadTxs = useCallback(async () => {
    if (!portfolioId) return;
    // The list is set the moment it arrives; the valuation can wait on a price
    // fetch and the rows should not.
    const pricing = Promise.all([
      client.getValuation(portfolioId).catch(() => null),
      client.getInsights(portfolioId).catch(() => null),
    ]);
    const detail = await client.getDisplayTransactions(portfolioId).catch(() => null);
    setRefreshFailed(detail === null);
    if (detail) setTxs(detail.transactions as LedgerTx[]);
    const [val, ins] = await pricing;
    if (val) {
      setTotals(val.totals);
      setCashRows(val.holdings.filter((h) => h.assetType === "cash"));
      remember(portfolioId, val);
    }
    if (ins) setByYear(ins.byYear);
  }, [client, portfolioId, remember]);

  // The row being corrected. `editId` opens the sheet at once; `editRow` is
  // the stored row once `getTransaction` answers. `editSeq` makes a late answer
  // for a row the person has already left, or swapped for another, a no-op.
  const [editId, setEditId] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<TransactionDto | null>(null);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);
  // A correction that failed after its sheet had already been dismissed. The
  // form it would have spoken to is gone, so it is said on the page instead.
  const editSeq = useRef(0);
  const openEdit = useCallback(async (id: string) => {
    const seq = ++editSeq.current;
    setEditId(id); setEditRow(null); setEditLoadError(null); setLateError(null);
    try {
      const row = await client.getTransaction(id);
      if (seq === editSeq.current) setEditRow(row);
    } catch (e) {
      if (seq === editSeq.current) {
        setEditLoadError(e instanceof Error && e.message ? e.message : "Could not open this transaction.");
      }
    }
  }, [client]);
  const closeEdit = useCallback(() => {
    editSeq.current++;
    setEditId(null); setEditRow(null); setEditLoadError(null);
  }, []);

  // Save and delete share one ending. `seq` is the sheet this tap belongs to:
  // if the person has dismissed it, or opened another row, since, the result
  // must not close or empty *that* sheet, and a failure has no form to land in.
  async function runEdit(kind: "correction" | "deletion", op: () => Promise<void>) {
    const seq = editSeq.current;
    try {
      await op();
    } catch (e) {
      // Still the same sheet: throw into its form, which shows it and stays open.
      if (seq === editSeq.current) throw e;
      setLateError(`A ${kind} ${kind === "correction" ? "did not save" : "did not go through"}: ${e instanceof Error && e.message ? e.message : "unknown error"}`);
      return;
    }
    if (seq === editSeq.current) closeEdit();
    await reloadTxs();
  }

  /**
   * Every transaction, newest first, each knowing what it left behind.
   *
   * `annotateLedger` groups by asset before replaying, which is the whole
   * difficulty of a mixed list: a single pass would carry one asset's average
   * cost into another's sale and report figures that look plausible and are
   * not. Its tests are the ones that matter here.
   */
  const ledgerRows = useMemo(() => annotateLedger(txs), [txs]);

  const loadSnapshot = useCallback(async () => {
    if (!portfolioId || !snapDate) return;
    setSnapLoading(true);
    const d = await client.getSnapshot(portfolioId, snapDate).catch(() => null);
    setSnap(d);
    setSnapLoading(false);
  }, [client, portfolioId, snapDate]);

  const costPct = (n: number) =>
    shownTotals && shownTotals.costBasis > 0 ? (n / shownTotals.costBasis) * 100 : null;
  const yearMax = Math.max(...byYear.map((y) => Math.abs(y.net)), 1);

  return (
    <main className="min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:min-h-[calc(100vh-3.5rem)] px-4 py-5 md:p-8 max-w-5xl mx-auto">
      {/*
        Mobile only, because the parent differs by platform. On a phone the
        Ledger sits behind the More menu and this is the way back. On a desktop
        `TopNav` lists Ledger itself, so a "back to More" link points at a
        screen the reader did not come from and sat above the page label as the
        first thing on it.

        `AssetScreen` and the index page keep theirs on both, and correctly: an
        asset is always reached from the portfolio and an index from Markets,
        whatever the width.
      */}
      <Link href="/more" className="md:hidden text-xs text-neutral-400 inline-flex items-center gap-1 mb-4">
        <ArrowLeft size={14} aria-hidden />More
      </Link>

      <div className="flex items-center gap-2 mb-4 md:mb-6">
        <PageLabel icon={BookText}>Ledger</PageLabel>
      </div>

      {!shownTotals && <p className="text-sm text-neutral-500">Loading…</p>}
      <StaleNote at={stale} />

      {shownTotals && (
        <>
          {/* Rows rather than tiles: these are read one after another, not
              scanned, and a row gives the figure room to be the point. */}
          <section className="mb-10 divide-y divide-neutral-800 border-b border-neutral-800">
            <Row label="Cost basis" value={money(shownTotals.costBasis)} />
            <Row label="Unrealised" value={money(shownTotals.unrealizedPnl)}
                 signed={shownTotals.unrealizedPnl} pct={costPct(shownTotals.unrealizedPnl)} />
            <Row label="Realised" value={money(shownTotals.realizedPnl)}
                 signed={shownTotals.realizedPnl} pct={costPct(shownTotals.realizedPnl)} />
            <Row label="Fees paid" value={money(shownTotals.fees)} muted />
            {typeof shownTotals.cash === "number" && (
              <Row label="Cash" value={money(shownTotals.cash)} />
            )}
          </section>

          <section className="mb-10">
            <div className="flex items-baseline gap-2 mb-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
                Transactions
              </h2>
              {ledgerRows.length > 0 && (
                <span className="text-xs text-neutral-500">{ledgerRows.length}</span>
              )}
            </div>
            {ledgerRows.length === 0 ? (
              <EmptyState>
                No transactions yet — import a Delta export, or add one from an asset&rsquo;s page.
              </EmptyState>
            ) : (
              <>
                {/* The same row the asset page draws, with the ticker shown
                    because this list mixes assets and that is the only
                    difference between the two. */}
                {lateError && <p role="alert" className="text-xs text-red-500 mb-2">{lateError}</p>}
                {refreshFailed && (
                  <p className="text-xs text-amber-500 mb-2">
                    Couldn&rsquo;t refresh. What is listed may be out of date.
                  </p>
                )}
                <ul className="divide-y divide-neutral-800">
                  {ledgerRows.slice(0, shownTxs).map((tx) => (
                    <TransactionRow
                      key={tx.id}
                      ticker={tx.symbol}
                      assetType={tx.assetType}
                      side={tx.side}
                      quantity={tx.quantity}
                      price={tx.price}
                      fee={tx.fee}
                      time={tx.time}
                      positionAfter={tx.positionAfter}
                      realized={tx.realized}
                      onEdit={() => openEdit(tx.id)}
                    />
                  ))}
                </ul>
                {shownTxs < ledgerRows.length && (
                  // More rows rather than pages: this screen is already a long
                  // scroll, and paging it would put a control halfway down that
                  // moves the reader somewhere else entirely.
                  <button
                    onClick={() => setShownTxs((n) => n + PER_PAGE)}
                    className="mt-3 w-full text-xs text-neutral-400 border border-neutral-800
                               rounded py-2 hover:border-neutral-600 transition-colors"
                  >
                    Show {Math.min(PER_PAGE, ledgerRows.length - shownTxs)} more
                    <span className="text-neutral-600"> · {ledgerRows.length - shownTxs} left</span>
                  </button>
                )}
              </>
            )}
          </section>

          {byYear.length > 0 && (
            <section className="mb-10">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400 mb-4">
                Net invested per year
              </h2>
              <div className="space-y-3">
                {byYear.map((y) => {
                  const width = (Math.abs(y.net) / yearMax) * 50;
                  const out = y.net < 0;
                  return (
                    <div key={y.year}
                         className="grid grid-cols-[48px_1fr_100px] gap-4 items-center text-xs">
                      <span className="text-neutral-500">{y.year}</span>
                      {/* Bars run from a shared centre: right for money in,
                          left for money out, so a withdrawal year is visible
                          as a direction and not just a minus sign. */}
                      <div className="relative h-2 bg-neutral-900 rounded-full overflow-hidden">
                        <div
                          className={`absolute h-full ${out ? "bg-amber-500" : "bg-blue-500"}`}
                          style={out
                            ? { right: "50%", width: `${width}%` }
                            : { left: "50%", width: `${width}%` }}
                        />
                      </div>
                      <span className={`text-right tabular-nums ${out ? "text-amber-500" : ""}`}>
                        {money(y.net)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="mb-10">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400 mb-4">
              Value on a date
            </h2>
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <input
                type="date"
                aria-label="Valuation date"
                className={field()}
                value={snapDate}
                onChange={(e) => setSnapDate(e.target.value)}
              />
              <Button onClick={loadSnapshot} disabled={!snapDate}>Value it</Button>
              {snapLoading && <span className="text-xs text-neutral-500">valuing…</span>}
              <span className="flex-1" />
              {snap && (
                <span className="text-sm tabular-nums">
                  {money(snap.total)}
                  <span className="text-neutral-500 text-xs"> on {snap.date}</span>
                </span>
              )}
            </div>
            {snap && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-neutral-500 text-xs text-left">
                    <tr>
                      <th className="py-2 pr-4">Asset</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4 text-right">Quantity</th>
                      <th className="py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800">
                    {snap.rows.map((r) => (
                      <tr key={`${r.symbol}-${r.assetType}`}>
                        <td className="py-2 pr-4 font-mono">{r.symbol}</td>
                        <td className="py-2 pr-4 text-neutral-500">{r.assetType}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{quantity(r.quantity)}</td>
                        <td className="py-2 text-right tabular-nums">
                          {r.value !== null ? money(r.value) : <span className="text-neutral-600">no price</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-neutral-600 mt-2">
              Holdings and prices as they stood on that date, converted at that date&rsquo;s exchange rate.
              Dutch box 3 is assessed on 1 January.
              {snap?.unpriced ? ` ${snap.unpriced} holding(s) had no price then and are excluded.` : null}
            </p>
          </section>

          {shownCash.length > 0 && (
            <section className="mb-10">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400 mb-4">
                Cash
              </h2>
              <div className="divide-y divide-neutral-800 border-b border-neutral-800">
                {shownCash.map((c) => (
                  <div key={c.symbol} className="py-3 flex justify-between items-baseline">
                    <span className="text-sm font-mono text-neutral-400">{c.symbol}</span>
                    <span className="text-sm tabular-nums">
                      {c.unreliable ? (
                        <span className="text-amber-500 text-xs">not counted · export missing deposits</span>
                      ) : c.value !== null ? money(c.value) : "—"}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-neutral-600 mt-2">
                Cash is counted from recorded transfers only and is reported beside the portfolio
                rather than inside its value.
              </p>
            </section>
          )}
        </>
      )}

      {/*
        Editing a row. The form is keyed by the row's id, and that is not
        decoration: `TxForm` reads `initial` once per mount, so without the key
        a second pencil would re-use the first row's seeded values and Save
        would write them onto the second row. It is rendered from `editRow`,
        the stored row `getTransaction` returned, not from the display row the
        list drew, whose price is already converted.

        Save and delete both close the sheet on success. Left open against a
        stale `original`, the patch would still differ from it, Save would
        re-enable, and a second tap would send a second PATCH. Neither catches:
        a refusal (a missing exchange rate is the real one) throws into the
        form, which shows it and stays open.
      */}
      <Sheet open={editId !== null} onClose={closeEdit} title="Edit transaction">
        <div className="p-3">
          {editRow ? (
            <TxForm
              key={editRow.id}
              initial={txFieldsFrom(editRow, datetimeLocalFrom(editRow.time))}
              original={editRow}
              error={null}
              onSave={(patch) => runEdit("correction", () => client.updateTransaction(editRow.id, patch))}
              onDelete={() => runEdit("deletion", () => client.deleteTransaction(editRow.id))}
            />
          ) : editLoadError ? (
            <p className="text-xs text-red-500">{editLoadError}</p>
          ) : (
            <p className="text-xs text-neutral-500">Loading…</p>
          )}
        </div>
      </Sheet>
    </main>
  );
}

/** One accounting figure: label left, figure right, optional percent beneath. */
function Row({ label, value, signed, pct, muted }: {
  label: string; value: string; signed?: number; pct?: number | null; muted?: boolean;
}) {
  const tone =
    signed === undefined || signed === 0 ? (muted ? "text-neutral-400" : "text-white")
    : signed > 0 ? "text-green-500" : "text-red-500";
  return (
    <div className="py-4 flex justify-between items-baseline gap-4">
      <span className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{label}</span>
      <span className="text-right">
        <span className={`block text-xl tabular-nums ${tone}`}>{value}</span>
        {pct !== null && pct !== undefined && (
          <span className={`block text-[11px] font-medium tabular-nums ${tone}`}>
            {pct >= 0 ? "+" : ""}{pct.toFixed(2)}%
          </span>
        )}
      </span>
    </div>
  );
}
