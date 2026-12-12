"use client";

import { use, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { pickPortfolio } from "@/core/portfolio-selection";
import PullToRefresh from "../PullToRefresh";
import { useRefreshGesture } from "../useRefreshGesture";
import { useRefreshOnForeground } from "../useRefreshOnForeground";
import type { TxSide } from "@/lib/portfolio";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AreaSeries, createChart, createSeriesMarkers, LineType,
  type IChartApi, type ISeriesApi, type ISeriesMarkersPluginApi, type Time,
} from "lightweight-charts";
import Sheet from "@/components/Sheet";
import { assetOf, pricingPair } from "@/core/symbols";
import { chartTheme, directionColors, roseOverPeriod } from "@/components/chart-theme";
import { ArrowDown, ArrowLeft, ArrowUp, Bell, ChevronDown, ChevronLeft, ChevronRight, Plus, TrendingDown, TrendingUp, X } from "lucide-react";
import CoinIcon from "@/components/CoinIcon";
import { useDataClient } from "@/data/client/context";
import {
  marketMoney, marketPrice, money as fmtMoney, percent, quantity, setDisplayCurrency,
} from "@/lib/display";
import { positionChangeOverWindow } from "@/lib/change";
import { assetName } from "@/lib/asset-names";
import { annotateTransactions } from "@/lib/portfolio";
import { useChartHref } from "@/components/routing";
import TransactionRow from "@/components/TransactionRow";
import AlertForm from "@/components/AlertForm";
import { useFitChart } from "@/components/useFitChart";
import { shapePoints, thinKeepingExtremes } from "@/lib/chart-data";
import { iconButton } from "@/components/icon-button";
import { useStoredRange } from "@/components/useStoredRange";
import { KEYS, readKey } from "@/lib/storage-keys";
import { useCachedValuation, useLastPortfolio } from "@/components/useCachedValuation";
import StaleNote from "@/components/StaleNote";
import { usePrivacy } from "@/components/usePrivacy";
import { useChartReadout } from "@/components/useChartReadout";
import TxForm, { type NewTx } from "@/components/TxForm";
import { datetimeLocalFrom, txFieldsFrom } from "@/components/tx-fields";
import type { TransactionDto } from "@/data/client/data-client";
import AssetInfoPanel from "@/components/AssetInfoPanel";
import RangePicker from "@/components/RangePicker";
import { RANGE_KEYS, changeWindowLabel, type RangeKey } from "@/lib/ranges";
import StatTile from "@/components/StatTile";
import EmptyState from "@/components/EmptyState";

type Tx = {
  id: string;
  symbol: string;
  side: TxSide;
  quantity: number;
  price: number;
  fee: number;
  time: number;
};

type Holding = {
  symbol: string;
  assetType?: "crypto" | "equity" | "cash";
  name?: string | null;
  quantity: number;
  avgCost: number;
  costBasis: number;
  realizedPnl: number;
  fees: number;
  price: number | null;
  value: number | null;
  unrealizedPnl: number | null;
  dayChange?: { abs: number; pct: number } | null;
};



const money = fmtMoney;
const qty = quantity;

/**
 * One asset's page, reading no route of its own.
 *
 * The two apps address it differently — a path segment on the web, a query
 * string on a device, because a static export cannot have a dynamic segment —
 * so each app's `page.tsx` does the reading and hands the three answers down.
 * See `routing.tsx`.
 */
export default function AssetScreen({
  symbol: raw, assetType: linkedType, portfolioId: wantedId,
}: {
  /** As the URL spelled it; already decoded by the router that read it. */
  symbol: string;
  /**
   * What kind of asset this is, for a page reached without a holding to read
   * it off. Markets passes it; a bare URL falls back to the ticker's shape,
   * which is right for every USDT pair and for a suffixed European listing.
   */
  assetType: "crypto" | "equity" | null;
  /** Which portfolio the holding was opened from. Absent on a direct visit. */
  portfolioId: string | null;
}) {
  // Both forms resolve, per the spec's second decision: `/portfolio/ETH` is the
  // honest URL and `/portfolio/ETHUSDT` is every link and bookmark that
  // predates the rename. Everything downstream compares assets too — the store
  // may still hold the pair, so matching a holding on the stored spelling
  // would lose it for exactly as long as the rename is pending.
  //
  // Applied here rather than in either router: it is what a symbol *means*,
  // not how a URL is shaped, and two routers normalising separately is two
  // places for them to disagree.
  const symbol = assetOf(raw);

  const client = useDataClient();
  const [holding, setHolding] = useState<Holding | null | undefined>(undefined);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [bars, setBars] = useState<{ t: number; c: number }[] | null>(null);
  /**
   * The latest close in the asset's own quote currency.
   *
   * Separate from `bars`, which are in the display currency. The transaction
   * form types a native price — USDT for a coin, the venue's currency for a
   * share — so offering it a converted figure would be wrong by the exchange
   * rate under a label that names the other one.
   */
  const [nativeClose, setNativeClose] = useState<{ value: number; currency: string } | null>(null);
  const [portfolioId, setPortfolioId] = useState<string | null>(null);
  // Named in the add sheet, so a trade cannot be filed somewhere unseen.
  const [portfolioName, setPortfolioName] = useState<string | null>(null);
  const hideAmounts = usePrivacy();
  const [range, setRange, rangeReady] = useStoredRange<RangeKey>(
    KEYS.rangeAsset, "1y", RANGE_KEYS,
  );
  const [changePct, setChangePct] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(() => {
    try { return localStorage.getItem(KEYS.assetLedgerOpen) === "1"; } catch { return false; }
  });
  const ledgerId = useId();
  const [alertOpen, setAlertOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // The id arrives in the URL when this page is opened from the portfolio, so
  // the cached holding can be on screen before any request finishes. A direct
  // visit carries none and falls back to the portfolio last seen.
  const remembered = useLastPortfolio();
  const { cached, at: stale, remember } = useCachedValuation(portfolioId ?? wantedId ?? remembered);

  // The figures for this holding were on screen a moment ago on the portfolio
  // page; show them again rather than a spinner, then correct them. Derived
  // rather than copied into state, so there is only ever one answer.
  // Set during render, not in an effect: `money()` reads a module variable
  // rather than React state, so an effect would run after the figures below
  // had already been formatted — and with the cache derived rather than
  // copied into state there is no second render to correct them. The call is
  // an idempotent assignment, so repeating it costs nothing.
  if (cached?.currency) setDisplayCurrency(cached.currency);
  const cachedHolding = cached?.holdings.find((h) => assetOf(h.symbol) === symbol) as Holding | undefined;
  const shownHolding = holding === undefined ? cachedHolding : holding;
  // Read by the fetch effect without making it a dependency — see below.
  // Written in an effect rather than during render: the compiler rejects a
  // ref write in the render body, and the read happens after two awaits, long
  // after effects have flushed.
  const cachedRef = useRef(cachedHolding);
  useEffect(() => { cachedRef.current = cachedHolding; }, [cachedHolding]);
  /**
   * The holding knows best; without one, the link's hint; without that, the
   * ticker. A cash row is cast to crypto here as it always was — its history
   * request is refused either way, and narrowing would ask for coin bars under
   * a currency's name.
   */
  const knownType: "crypto" | "equity" | null =
    shownHolding?.assetType === "equity" ? "equity"
    : shownHolding?.assetType === "crypto" ? "crypto"
    : linkedType ?? null;
  /**
   * Null means not known yet, and the kind-dependent parts of the page wait
   * rather than guess. This used to read the ticker — `endsWith("USDT")` —
   * which worked only while every coin was stored as a pair. Once symbols
   * became assets, `ETH` stopped looking like a coin and every holding opened
   * as a stock for a few hundred milliseconds: the wrong icon, the words
   * "Stock / ETF", and a genuine request for whatever security trades under
   * that ticker, whose price was briefly drawn as if it were yours.
   *
   * The fallback is only reached by a hand-typed URL for something not held —
   * every link into this page carries the kind. A dot is a market suffix
   * (`ASML.AS`), which no coin has.
   */
  const resolvedType: "crypto" | "equity" =
    knownType ?? (symbol.includes(".") ? "equity" : "crypto");

  // Both null in the device build, which has neither screen to link at.
  //
  // The alert gets the asset's own spelling and its kind, not a Binance pair:
  // `pricingPair` answers ASML.ASUSDT for a share, which is not a market, and
  // an alert built on it could never be priced. Only the chart wants a pair,
  // and only because it really is a Binance market.
  const chartHref = useChartHref(pricingPair(symbol));
  // Read once so the button and the handler cannot disagree about whether the
  // capability is there — the same shape the settings screen uses.
  const createAlert = client.createAlert?.bind(client);
  /** Loaded, and this portfolio does not hold it. */
  const notHeld = shownHolding === null;
  const lastClose = bars && bars.length > 0 ? bars[bars.length - 1]!.c : null;
  const title = shownHolding?.name ?? assetName(symbol, resolvedType) ?? symbol;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Which portfolio has to be answered first — the two below are addressed
      // by its id — but they then go out together.
      //
      // The id travels in the URL because this screen has no other way to know
      // it: the selection lives in `/portfolio`'s own state and is not shared.
      // Defaulting to the first portfolio silently showed the wrong ledger for
      // anyone holding more than one, and it is how a scratch-portfolio test
      // once deleted a real transaction. The list is still fetched, both to
      // validate the parameter and to serve a direct visit that carries none.
      const list = await client.listPortfolios().catch(() => null);
      // An explicit `?portfolio=` wins — a link names what it meant. Failing
      // that, the portfolio the person chose, through the shared rule: this
      // read `list[0]`, which is the same bug #27 was about, one screen the
      // first pass missed.
      const wanted = wantedId && list?.some((p) => p.id === wantedId) ? wantedId : undefined;
      const id = wanted
        ?? (list ? pickPortfolio(readKey(KEYS.lastPortfolio), list.map((p) => p.id)) ?? undefined : undefined);
      if (!id || cancelled) { setHolding(null); return; }
      setPortfolioId(id);
      setPortfolioName(list?.find((p) => p.id === id)?.name ?? null);

      const [val, detail] = await Promise.all([
        client.getValuation(id).catch(() => null),
        client.getDisplayTransactions(id).catch(() => null),
      ]);
      if (cancelled) return;
      setDisplayCurrency(val?.currency ?? "USD");
      if (val) remember(id, val);
      const found: Holding | undefined = val?.holdings.find((h) => assetOf(h.symbol) === symbol);
      // Only a valuation that actually arrived may say "nothing held here".
      // A failed one leaves the cached position on screen; with nothing
      // cached there is nothing to protect, so the empty state is the truth.
      if (val) setHolding(found ?? null);
      else if (!cachedRef.current) setHolding(null);
      setTxs((detail?.transactions ?? []).filter((t) => assetOf(t.symbol) === symbol));

    })();
    return () => { cancelled = true; };
    // `cachedHolding` is deliberately absent: it is derived from the cache
    // object this effect itself replaces through `remember`, so listing it
    // made the effect its own trigger — valuation, portfolio and history
    // refetched roughly three times a second, for as long as the page stayed
    // open. It is read through a ref instead, which is what it was ever used
    // for: a yes/no on whether anything is already on screen to protect.
  }, [client, symbol, wantedId, remember]);

  // Price history reloads when the period changes, not when the page does.
  useEffect(() => {
    if (shownHolding === undefined || !rangeReady) return;
    let cancelled = false;
    setBars(null);
    // A cash row has no price history and the request has always been refused
    // for one, landing in the catch below. The cast keeps that: narrowing here
    // instead would ask for crypto bars under a currency's name.
    const assetType = resolvedType;
    // The client encodes the symbol itself, so this must not — a dotted equity
    // ticker would otherwise arrive double-encoded.
    client.getHistory(symbol, assetType, range)
      .then((d) => {
        if (cancelled) return;
        setBars(d.bars);
        setNativeClose(d.nativeClose);
        setChangePct(d.changePct);
      })
      .catch(() => {
        if (!cancelled) { setBars([]); setNativeClose(null); setChangePct(null); }
      });
    return () => { cancelled = true; };
  }, [client, symbol, range, shownHolding, rangeReady, resolvedType]);

  const [refreshFailed, setRefreshFailed] = useState(false);
  const [lateError, setLateError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!portfolioId) return;
    const [detail, val] = await Promise.all([
      client.getDisplayTransactions(portfolioId).catch(() => null),
      client.getValuation(portfolioId).catch(() => null),
    ]);
    // A failed fetch leaves the table as it was. Writing `[]` here drew "no
    // transactions" over a holding that still has them, and the commonest
    // cause is the rate feed being down, which is also what refuses an edit.
    setRefreshFailed(detail === null);
    if (detail) setTxs(detail.transactions.filter((t) => assetOf(t.symbol) === symbol));
    // The position and its cost move with every trade, so the tiles above the
    // table have to be refetched alongside it.
    const found: Holding | undefined = val?.holdings.find((h) => assetOf(h.symbol) === symbol);
    // Absent means the last transaction is gone, as on first load.
    if (val) setHolding(found ?? null);
    // The setters are listed because the React Compiler infers them and
    // refuses to optimise the component when the written list disagrees.
    // They are stable, so naming them costs nothing.
  }, [client, portfolioId, symbol, setTxs, setHolding]);

  // Reopening the app after a while is the other half of "refresh now", and
  // the half a gesture cannot reach. `refresh-timing.ts` decides what counts
  // as a while.
  useRefreshOnForeground(reload);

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
    await reload();
  }

  async function addTransaction(tx: NewTx) {
    setFormError(null);
    // Same as the portfolio screen: with no portfolio loaded this used to post
    // to a route that answered 404 and produce this message.
    try {
      if (!portfolioId) throw new Error("no portfolio loaded");
      await client.addTransaction(portfolioId, tx);
    } catch {
      setFormError("Failed to add transaction — check the fields.");
      return;
    }
    await reload();
  }

  /*
   * The price the header prints.
   *
   * The holding's own figure when there is one, because it is the price the
   * value beside it was computed from and the two must not disagree by a tick.
   * The last bar otherwise, which is the only price an unheld asset has.
   */
  const priceNow = shownHolding?.price ?? lastClose;

  const pct = shownHolding && shownHolding.costBasis > 0 && shownHolding.unrealizedPnl !== null
    ? (shownHolding.unrealizedPnl / shownHolding.costBasis) * 100
    : null;

  // The period's price move expressed in money, using what is held here. Null
  // when nothing is held or nothing is priced, which is the state this page is
  // in whenever it is reached from Markets rather than from the portfolio —
  // and null too when the window opened before the position did, where the
  // figure would describe money that was never at stake.
  //
  // Both bounds come from what is already on screen: the window starts at the
  // first bar the chart drew, and the position starts at its earliest
  // transaction. No duration table, and no disagreement with the chart.
  const rangeMoney = positionChangeOverWindow({
    value: shownHolding?.value ?? null,
    pct: changePct,
    heldSince: txs.length > 0 ? Math.min(...txs.map((t) => t.time)) : null,
    windowStart: bars && bars.length > 0 ? bars[0]!.t : null,
  });

  /*
   * What to call the window, in the header.
   *
   * `changeWindowLabel` says "24h" for a day, which is right for a coin and
   * wrong for a share: an equity's 1D window is the last *session*, because
   * its market was shut for most of the last twenty-four hours. The label
   * follows the measurement.
   */
  const windowWord = range === "1d" && shownHolding?.assetType === "equity"
    ? "today"
    : changeWindowLabel(range);

  const refreshGesture = useRefreshGesture(reload);

  return (
    <PullToRefresh onRefresh={refreshGesture}>
    <main className="min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:min-h-[calc(100vh-3.5rem)] px-3 py-4 md:p-8 max-w-5xl mx-auto">
      {/*
        This page's top bar. `BRAND.md` gives every screen a label on the left
        and circular icon buttons on the right; here the back link is the
        label, because an asset page is somewhere you arrived from somewhere
        else.

        The two actions were text buttons in the "Transactions" heading, which
        put them below a chart and a background panel — a scroll away on a
        phone, and on the half of the page about the *holding* rather than the
        asset. They are the two things a person opens this page to do, so they
        are where the thumb already is. Both sheets moved up with them: a
        trigger that outlives its sheet is a button that does nothing while the
        page is still resolving what it holds.
      */}
      <div className="flex items-center gap-2 mb-4">
        <Link href="/portfolio" className="text-xs text-neutral-400 inline-flex items-center gap-1">
          <ArrowLeft size={14} aria-hidden />Portfolio
        </Link>
        <span className="flex-1" />
        {/*
          Feature-detected, not asked about. `createAlert` is optional because
          dispatch needs Home Assistant, web-push or FCM and an APK has none of
          them — so the button is absent where the capability is, exactly as
          the settings screen treats `sendTestNotification`.
        */}
        {createAlert && (
          <button
            onClick={() => setAlertOpen((v) => !v)}
            aria-label={alertOpen ? "Close alert" : `Alert on ${symbol}`}
            aria-expanded={alertOpen}
            className={iconButton()}
          >
            {alertOpen ? <X size={16} aria-hidden /> : <Bell size={16} aria-hidden />}
          </button>
        )}
        <button
          onClick={() => setAddOpen((v) => !v)}
          aria-label={addOpen ? "Close add transaction" : "Add transaction"}
          aria-expanded={addOpen}
          className={iconButton()}
        >
          {addOpen ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
        </button>
      </div>

      <Sheet open={alertOpen} onClose={() => setAlertOpen(false)} title={`Alert on ${symbol}`}>
        <div className="p-3">
          <AlertForm
            symbol={symbol}
            // `knownType`, not `resolvedType`: null means the page does
            // not yet know, and the form says so rather than guessing.
            // The fallback exists for drawing a chart, not for deciding
            // which venue prices an alert.
            assetType={knownType}
            livePrice={shownHolding?.price ?? null}
            // Both, so the form can offer the return question — and only offer
            // it where there is a position to have a return on. On a page
            // reached from Markets there is no holding, and the form draws the
            // price question alone.
            portfolioId={portfolioId}
            avgCost={shownHolding?.avgCost ?? null}
            // The sheet stays open so the form can say what it did.
            // Closing it on submit threw away the one confirmation there
            // is — the alert was created and the screen said nothing,
            // which is indistinguishable from the button not working.
            onSubmit={async (alert) => { await createAlert!(alert); }}
          />
        </div>
      </Sheet>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add a transaction">
        <div className="p-3">
          {/* `nativeClose`, not the holding's `price` and not the bars: the
              holding is valued in the *display* currency and so are the bars
              now, while this field is in the asset's own. Measured on the live
              ledger, AMD reads 457.58 natively and €389.13 on the holding —
              the same asset, differing by the exchange rate. */}
          <TxForm onSubmit={addTransaction} error={formError} lockedSymbol={symbol}
                  assetType={resolvedType} livePrice={nativeClose?.value ?? null}
                  destination={portfolioName} />
        </div>
      </Sheet>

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

      <div className="flex items-center gap-3 mb-6">
        {shownHolding === undefined
          ? <span className="w-10 h-10 rounded-full bg-neutral-900 border border-neutral-800 shrink-0" />
          : <CoinIcon symbol={symbol} size={40} assetType={resolvedType} />}
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-semibold truncate">{title}</h1>
          <p className="text-xs text-neutral-500">
            {/* The ticker earns its line only when the heading is a name.
                `assetName` knows a few hundred coins and no equities without a
                provider, so plenty of pages fall back to the ticker up there —
                and printing it twice reads as a rendering fault. */}
            {title !== symbol && <span className="font-mono">{symbol}{" · "}</span>}
            {knownType === null ? "—" : knownType === "equity" ? "Stock / ETF" : "Crypto"}
            {shownHolding
              ? <>{" · "}{qty(shownHolding.quantity)} held</>
              : notHeld && <>{" · "}not in this portfolio</>}
          </p>
        </div>
      </div>

      {/*
        Price on the left, your holding on the right.
        =============================================

        Two figures of equal weight, under the name rather than crammed beside
        it. The header used to carry the holding alone, at 20px, sharing a row
        with a name that truncated to make room — and the asset's own price was
        not on the page at all except as an annotation drawn over the chart
        line.

        Price is the left column and not the right, which is the whole reason
        the pair is a grid rather than a flex row: an asset reached from
        Markets has no holding, and the column that survives has to be the one
        that does not move. Reversed, every unheld page would draw its only
        figure somewhere the held pages never put one.

        Each column says what it means in the unit that suits it. A price moved
        by a percentage; your money moved by an amount. They are the same
        movement twice over — the figures differ, the rate does not — so
        printing both units in both columns would be four numbers saying two
        things. This replaces a tap that swapped every column between rates and
        amounts, which existed because the header had only rates to offer.

        Both follow the range picker, so the figures describe the picture
        underneath them. They used to be fixed at 24 hours while the chart drew
        a year, and the page then repeated itself in a sentence below the chart
        to say what the year had done — a third place to read a number that the
        header should have been answering. Both bounds come from the drawn bars
        rather than a duration table, so the header cannot disagree with the
        line about what window it is describing.

        The lines are absent until the bars arrive, which is a beat on a cold
        load. The alternative is printing the day's move under a label that
        says 1Y, and a figure that is wrong for a moment is worse than one that
        is late.
      */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <HeadFigure
          label="Price"
          value={priceNow !== null ? marketPrice(priceNow) : "—"}
          change={changePct !== null
            ? { text: percent(changePct), signed: changePct, word: windowWord }
            : null}
        />
        {/* Absent rather than empty when nothing is held. A labelled dash would
            be a column saying it has nothing to say, next to one that does. */}
        {shownHolding && shownHolding.value !== null && (
          <HeadFigure
            label="Holding"
            value={money(shownHolding.value)}
            /* Null when the position opened after the window did — the
               figure would otherwise describe money that was never at stake.
               `positionChangeOverWindow` decides that, not this. */
            change={rangeMoney !== null
              ? { text: signedMoney(rangeMoney), signed: rangeMoney, word: windowWord }
              : null}
          />
        )}
      </div>

      {shownHolding === undefined && <p className="text-sm text-neutral-500">Loading…</p>}
      <StaleNote at={stale} />
      {/*
        Everything from here down is about the asset, not about your position
        in it, so it renders whether or not you hold any. It used to sit inside
        the gate above, which meant every Markets row led to an icon, a ticker
        and the words "Nothing held" — and a sold position reached the same
        dead end.
      */}
      {shownHolding !== undefined && (
        <>
          {/*
            Centred, and on its own line.
            ============================

            It shared a row with the change figure, pushed apart by a spacer,
            and on a phone the row wrapped anyway — so the picker sat hard left
            with the change beneath it, which is neither of the two things that
            arrangement was for. Centred above the chart it reads as the
            chart's own control rather than as the first item in a toolbar.
          */}
          <div className="flex justify-center mb-2">
            <RangePicker value={range} onChange={setRange} />
          </div>
      {/* Crypto only, and only where the chart page exists. It is fed by
          /api/candles, which is Binance, so an equity would open an empty pane
          — and a tap that leads nowhere is worse than no tap. In the device
          build it leads somewhere worse than nowhere: out of the static export
          and into a restart, which is why the seam answers null there. */}
      {resolvedType === "crypto" && chartHref ? (
        <Link
          // The destination addresses a venue, not a holding: the chart proxies
          // Binance klines, so it wants the pair.
          href={chartHref}
          aria-label={`Open ${symbol} in the detailed chart`}
          className="block rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          <PriceChart bars={bars} txs={txs} hideValues={hideAmounts} />
        </Link>
      ) : (
        <PriceChart bars={bars} txs={txs} hideValues={hideAmounts} />
      )}

          {/*
            The change under the chart is gone, not moved.

            It read "+31,88% over 1M · +€26.721,84 to you" — the rate the chart
            drew and what that came to for the holder. Both figures are in the
            header now, above the chart rather than below it, each under the
            column it belongs to and each following the same range picker. The
            sentence was the page saying a third time what it had already said
            twice, in a different unit and a different place.
          */}
          {/*
            Every figure folds away, and the page is the chart by default.
            ============================================

            Six equal tiles opened this page — average cost, last price, cost
            basis, unrealised, realised, fees — roughly 380px of numbers before
            any chart on a 412px phone. The common task is a glance, and a
            glance was made to scroll for it.

            This began as six of them — average cost, last price, cost basis,
            unrealised, realised, fees — about 380px of figures before anything
            was drawn. Two were kept visible for a while; none are now. The
            chart carries the price in its own readout and the header carries
            what the position is worth and what it has made, so what is left
            down here is accounting, and accounting is what a fold is for.

            Last price is inside as well as in the chart, deliberately. The
            readout follows a dragging finger; this one holds still, which is
            what you want while comparing it with the cost beside it.
          */}

          {/*
            Nothing is deleted. "Cost basis and realised are the point of a
            portfolio tool versus watching a candle on TradingView" — they are
            wanted, just not on every glance, and the cost of demoting them is
            one tap for somebody reconciling. Which is why the fold is
            remembered: that person is reading several holdings in one sitting,
            and re-opening it on each would be the annoying half of the trade.
          */}
          {shownHolding && (
            <>
              <button
                onClick={() => {
                  const next = !ledgerOpen;
                  setLedgerOpen(next);
                  try { localStorage.setItem(KEYS.assetLedgerOpen, next ? "1" : "0"); } catch {
                    // Blocked storage costs a tap on the next asset, not data.
                  }
                }}
                aria-expanded={ledgerOpen}
                aria-controls={ledgerId}
                className="mt-2 w-full min-h-11 flex items-center justify-center gap-1.5 rounded
                           border border-dashed border-neutral-800 text-xs text-neutral-400
                           hover:border-neutral-700 hover:text-neutral-300 transition-colors
                           focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
              >
                Prices, costs and fees
                <ChevronDown
                  size={14}
                  aria-hidden
                  className={`transition-transform ${ledgerOpen ? "rotate-180" : ""}`}
                />
              </button>
              {ledgerOpen && (
                <div id={ledgerId} className="grid grid-cols-2 sm:grid-cols-3 gap-2 md:gap-3 text-sm mt-2">
                  {/* "Last price" used to lead this grid and is the header's
                      left column now. What took its place is the figure the
                      header lost when the toggle went: the position's whole
                      gain, which is the second thing anyone opens this page
                      for and was not a tile before. */}
                  <StatTile
                    label="Since bought"
                    value={shownHolding.unrealizedPnl !== null ? signedMoney(shownHolding.unrealizedPnl) : "—"}
                    signed={shownHolding.unrealizedPnl ?? undefined}
                    sub={pct !== null ? `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}% on cost` : undefined}
                  />
                  <StatTile label="Average cost" value={shownHolding.quantity > 0 ? money(shownHolding.avgCost) : "—"} />
                  <StatTile label="Cost basis" value={money(shownHolding.costBasis)} />
                  <StatTile label="Realised" value={money(shownHolding.realizedPnl)} signed={shownHolding.realizedPnl} />
                  <StatTile label="Fees" value={money(shownHolding.fees)} />
                </div>
              )}
            </>
          )}

          {/* Waits for the kind rather than asking about the wrong asset:
              a background panel fetched as an equity describes a listed
              security that merely shares the ticker. */}
          {knownType !== null && <AssetInfoPanel symbol={symbol} assetType={knownType} />}

          <section className="mt-8">
            <div className="flex items-baseline gap-2 mb-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
                {notHeld ? "Start a position" : "Transactions"}
              </h2>
              {!notHeld && <span className="text-xs text-neutral-500">{txs.length}</span>}
            </div>
            {/* The empty state no longer hides while the form is open: an
                inline form pushed it down the page, and a sheet covers it. */}
            {notHeld
              ? <EmptyState>
                  You hold none of this. Add a transaction with + at the top to
                  start tracking it here.
                </EmptyState>
              : <>
                  {lateError && <p role="alert" className="text-xs text-red-500 mb-2">{lateError}</p>}
                  {refreshFailed && (
                    <p className="text-xs text-amber-500 mb-2">
                      Couldn&rsquo;t refresh. What is listed may be out of date.
                    </p>
                  )}
                  <TransactionTable txs={txs} onEdit={openEdit} />
                </>}
          </section>
        </>
      )}
    </main>
    </PullToRefresh>
  );
}


/**
 * A gain with its sign written, so the two readings of this pair agree.
 *
 * `money` prints a minus and nothing for a plus, which is right in a column of
 * figures where most are positive. Here it sat beside a percentage that always
 * carries its sign, so switching the pair to amounts silently dropped the plus
 * from a gain and kept the minus on a loss — the same number looking like two
 * different kinds of thing depending on which way it was being read.
 */
function signedMoney(n: number): string {
  return `${n >= 0 ? "+" : ""}${money(n)}`;
}

/**
 * One of the header's two figures: a label, the number, and what it did.
 *
 * It replaces a pair of stacked mini-columns that lived at the end of the name
 * row, at 11px over 12px, sized to fit a gap rather than to be read. These are
 * the page's headline now, so they take the portfolio page's shape — value
 * first, movement beneath it, the period named — at the size two of them fit
 * in on a 412px screen.
 *
 * `change` is null when there is nothing to say, and the row simply ends. It
 * used to print a bare percentage in that case, which read as zero rather than
 * as unknown.
 */
function HeadFigure({
  label, value, change,
}: {
  label: string;
  value: string;
  change: { text: string; signed: number; word: string } | null;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-neutral-400">{label}</div>
      <div className="text-[22px] font-semibold tracking-tight tabular-nums truncate">{value}</div>
      {change && (
        <div className="flex items-baseline gap-1.5 text-xs mt-0.5">
          <span className={`font-medium tabular-nums inline-flex items-center gap-1 ${
            change.signed >= 0 ? "text-green-500" : "text-red-500"
          }`}>
            {change.signed >= 0
              ? <TrendingUp size={12} aria-hidden />
              : <TrendingDown size={12} aria-hidden />}
            {change.text}
          </span>
          <span className="text-neutral-500">{change.word}</span>
        </div>
      )}
    </div>
  );
}

/**
 * The time scale's own canvas, along the bottom of the container. Measured,
 * not guessed — the corner labels are placed from the plot above it.
 */
const AXIS_PX = 28;
/**
 * Share of the plot reserved above the high and below the low. Equal at both
 * ends, so the high sits at `EDGE` of the plot's height and the low at
 * `1 - EDGE` and each label lands on its own line without measuring.
 */
const EDGE = 0.1;

/** Price history with this portfolio's own buys and sells marked. */
function PriceChart({
  bars, txs, hideValues = false,
}: {
  bars: { t: number; c: number }[] | null;
  txs: Tx[];
  hideValues?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const line = useRef<ISeriesApi<"Area"> | null>(null);
  const markers = useRef<ISeriesMarkersPluginApi<Time> | null>(null);

  useEffect(() => {
    if (!container.current) return;
    const c = createChart(container.current, {
      ...chartTheme(),
      autoSize: true,
      // No price axis, matching the portfolio's chart. `BRAND.md` used to make
      // this one the exception — "a price chart is read against its levels" —
      // and the levels are still there, as the high and low in the corners.
      // What the column actually cost was a fifth of a 390px screen and a
      // second chart idiom in an app with four of them.
      //
      // The margins are pinned for the same reason ValueChart pins them: the
      // two labels are placed from these fractions rather than measured.
      rightPriceScale: { visible: false, scaleMargins: { top: EDGE, bottom: EDGE } },
      timeScale: { timeVisible: false, fixLeftEdge: true, fixRightEdge: true },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    });
    chart.current = c;
    line.current = c.addSeries(AreaSeries, {
      // Recoloured with the data below. The line takes the period's direction,
      // as the portfolio's does; the buy and sell markers keep the same green
      // and red, which is a real overlap — they are triangles at the edge of a
      // bar against a two-pixel line, and the alternative was a third pair of
      // colours nobody has a meaning for.
      ...directionColors(true),
      lineWidth: 2,
      lineType: LineType.Curved,
      // The last value is printed in the header; a third rule competed with
      // the two that carry the range.
      priceLineVisible: false,
    });
    markers.current = createSeriesMarkers(line.current);
    return () => { c.remove(); chart.current = null; line.current = null; markers.current = null; };
  }, []);

  const trades = useMemo(
    () => txs.filter((t) => t.side === "buy" || t.side === "sell").sort((a, b) => a.time - b.time),
    [txs],
  );

  /** The period's high and low, which the corner labels claim. */
  const extent = useMemo(() => {
    if (!bars || bars.length === 0) return null;
    const closes = bars.map((b) => b.c);
    const hi = Math.max(...closes);
    const lo = Math.min(...closes);
    return hi > lo ? { hi, lo } : null;
  }, [bars]);


  useEffect(() => {
    if (!line.current || !bars) return;
    // `shapePoints`, as the portfolio chart uses — the register that makes a
    // week and a year read as the same kind of picture. `targetPoints` drew
    // this one three times as finely as every other line in the app.
    // Extremes are kept because the corner labels claim them.
    const points = thinKeepingExtremes(
      bars.map((b) => ({ t: b.t, v: b.c })),
      shapePoints(container.current?.clientWidth ?? 360),
    );
    line.current.setData(points.map((p) => ({ time: Math.floor(p.t / 1000) as Time, value: p.v })));
    line.current.applyOptions(directionColors(roseOverPeriod(points.map((p) => p.v))));
    const first = bars[0]?.t ?? 0;
    markers.current?.setMarkers(
      trades.filter((t) => t.time >= first).map((t) => ({
        time: Math.floor(t.time / 1000) as Time,
        position: t.side === "buy" ? ("belowBar" as const) : ("aboveBar" as const),
        color: t.side === "buy" ? "#22c55e" : "#ef4444",
        shape: t.side === "buy" ? ("arrowUp" as const) : ("arrowDown" as const),
        text: t.side === "buy" ? "B" : "S",
      })),
    );
  }, [bars, trades]);

  useFitChart(chart, container, bars);

  /**
   * The same press-and-hold reading the portfolio chart has. This chart is a
   * near-copy of `ValueChart` rather than an instance of it — it carries trade
   * markers the shared component has no notion of — so the readout has to be
   * repeated here. Without it this was the one chart in the app where holding
   * a finger down produced a date and no figure.
   */
  const at = useChartReadout(chart, [line]);
  const reading = at && at.values[0] !== null ? { t: at.t, value: at.values[0]! } : null;
  /**
   * What the readout shows: the point under the finger, or — with nothing
   * under it — the latest close, which is the line's own right-hand end.
   */
  const last = bars && bars.length > 0 ? bars[bars.length - 1]!.c : null;
  const price = reading
    ? { value: reading.value, at: reading.t }
    : last !== null ? { value: last, at: null } : null;

  if (bars !== null && bars.length === 0) {
    return <EmptyState>No price history for this asset.</EmptyState>;
  }
  return (
    <div className="relative h-56 md:h-72 border border-neutral-800 rounded">
      <div ref={container} className="absolute inset-0" />
      {/* With the axis gone the levels have to come back somewhere, or the
          shape can flatter or alarm — a 2% wobble and a 40% drawdown draw the
          same curve. `z-10` because lightweight-charts fills the container
          with its own absolutely-positioned canvases and these would otherwise
          be painted behind them: present, sized, and never on screen. */}
      {/*
        The price, at rest and under a finger.
        =====================================

        Left, so it clears the high and low pinned to the right edge.

        Only while a finger is on it. This slot was given a resting state when
        the price had nowhere else to live — the header carried the holding
        alone and what the asset cost was a tile below the chart. The header
        carries the price now, at 22px, so a resting readout would be the same
        figure printed twice on one screen. Dragging is a different question
        ("what was it worth then"), and that is what it answers again.

        It also sits on the line whose right-hand end *is* that price, so
        dragging reads as the same figure at a different date rather than as a
        second control lighting up. Same position and same size in both states,
        for that reason — only the caption under it changes.
      */}
      {price !== null && price.at !== null && !hideValues && (
        <div className="pointer-events-none absolute z-10 left-2 top-2 leading-tight">
          <div className="text-xl font-medium tabular-nums text-neutral-100">
            {fmtMoney(price.value)}
          </div>
          <div className="text-[11px] text-neutral-400">
            {price.at === null
              ? "now"
              : new Date(price.at).toLocaleDateString(undefined, {
                  day: "numeric", month: "short", year: "numeric",
                })}
          </div>
        </div>
      )}
      {extent && !hideValues && (
        <>
          <span
            style={{ top: `calc((100% - ${AXIS_PX}px) * ${EDGE})` }}
            className="pointer-events-none absolute z-10 right-2 -translate-y-full -mt-0.5 text-xs tabular-nums text-neutral-500"
          >
            {fmtMoney(extent.hi)}
          </span>
          <span
            style={{ top: `calc((100% - ${AXIS_PX}px) * ${1 - EDGE})` }}
            className="pointer-events-none absolute z-10 right-2 mt-0.5 text-xs tabular-nums text-neutral-500"
          >
            {fmtMoney(extent.lo)}
          </span>
        </>
      )}
    </div>
  );
}

/**
 * The asset's trade log. Each row says what moved and what it left behind:
 * the position after it, and for a sale what that sale actually made — the
 * two questions a ledger is read for.
 */
const PER_PAGE = 10;

function TransactionTable({ txs, onEdit }: { txs: Tx[]; onEdit: (id: string) => void }) {
  const [newestFirst, setNewestFirst] = useState(true);
  const [page, setPage] = useState(0);

  const rows = useMemo(() => {
    // Annotation runs over the full history in order: a page's "held after"
    // figure depends on every trade before it, not just the ten on screen.
    const annotated = annotateTransactions(txs);
    return newestFirst ? [...annotated].reverse() : annotated;
  }, [txs, newestFirst]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  // Deleting the last row of the last page, or flipping the sort, must not
  // strand the reader on a page that no longer exists.
  const current = Math.min(page, pageCount - 1);
  useEffect(() => { if (page !== current) setPage(current); }, [page, current]);
  const visible = rows.slice(current * PER_PAGE, current * PER_PAGE + PER_PAGE);

  if (txs.length === 0) {
    return <EmptyState>No transactions yet — add one with Add above.</EmptyState>;
  }

  return (
    <>
      <div className="flex items-baseline gap-2 mb-2">
        <button
          onClick={() => { setNewestFirst((v) => !v); setPage(0); }}
          className="text-xs text-neutral-400 inline-flex items-center gap-1"
        >
          {newestFirst ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />}
          {newestFirst ? "Newest first" : "Oldest first"}
        </button>
        <span className="flex-1" />
        {pageCount > 1 && (
          <span className="text-xs text-neutral-500">
            {current * PER_PAGE + 1}–{Math.min(rows.length, (current + 1) * PER_PAGE)} of {rows.length}
          </span>
        )}
      </div>

      {/*
        One row at every width, which is what "in line with the rest" means
        here: `BRAND.md` describes the holdings row as the same row at two
        densities, and this is that row. What it replaces was a single grid
        that reflowed with `order-*` — six parts shuffled into two columns on a
        phone, three visual lines per transaction, and a figure sitting above
        the label explaining it.
      */}
      <ul className="divide-y divide-neutral-800">
        {visible.map((tx) => (
          <TransactionRow
            key={tx.id}
            side={tx.side}
            quantity={tx.quantity}
            price={tx.price}
            fee={tx.fee}
            time={tx.time}
            positionAfter={tx.positionAfter}
            realized={tx.realized}
            onEdit={() => onEdit(tx.id)}
          />
        ))}
      </ul>
      {pageCount > 1 && (
        <nav className="flex items-center justify-between gap-2 mt-3" aria-label="Transaction pages">
          <button
            onClick={() => setPage(current - 1)}
            disabled={current === 0}
            className="text-xs text-neutral-300 inline-flex items-center gap-1 px-2 py-1 rounded
                       border border-neutral-800 disabled:opacity-30 disabled:cursor-default"
          >
            <ChevronLeft size={14} aria-hidden />Previous
          </button>
          <span className="text-xs text-neutral-500">Page {current + 1} of {pageCount}</span>
          <button
            onClick={() => setPage(current + 1)}
            disabled={current >= pageCount - 1}
            className="text-xs text-neutral-300 inline-flex items-center gap-1 px-2 py-1 rounded
                       border border-neutral-800 disabled:opacity-30 disabled:cursor-default"
          >
            Next<ChevronRight size={14} aria-hidden />
          </button>
        </nav>
      )}
      <p className="text-xs text-neutral-600 mt-2">
        Sales show what they realised against the average cost at the time.
      </p>
    </>
  );
}
