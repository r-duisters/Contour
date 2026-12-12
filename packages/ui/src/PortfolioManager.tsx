"use client";

import { useCallback, useEffect, useState } from "react";
import { usePortfolioSelection } from "@/components/useCachedValuation";
import { AlertTriangle, Download, FlaskConical, Plus, Trash2 } from "lucide-react";
import { useDataClient } from "@/data/client/context";
import { useSaveFile } from "./save-file";
import type { ExportFormat } from "@/data/client/data-client";
import type { ImportReport } from "@/data/services/transfer";
import type { Finding } from "@/core/ledger-audit";
import { SAMPLE_PORTFOLIO_CSV, SAMPLE_PORTFOLIO_NAME } from "@/core/sample-portfolio";
import { forgetPortfolio } from "@/lib/valuation-cache";
import { KEYS } from "@/lib/storage-keys";
import { field } from "./field";
import Button from "./Button";
import SubHeading from "./SubHeading";
import ImportSources from "./ImportSources";
import { importKindOf } from "./setup-steps";
import type { FormatId } from "@/lib/import-formats";

/**
 * A file this app can produce, and what it is for.
 *
 * The names alone were five identical chips in a wrapping row: nothing on the
 * screen said that Backup is the only one Restore reads back, or what
 * Ghostfolio is, so choosing between them meant guessing. The sentence is the
 * point of the row, not decoration on it.
 */
const EXPORTS: [ExportFormat, string, string][] = [
  ["json", "Backup (JSON)", "Everything, and the only file Restore reads back."],
  ["csv", "Transactions (CSV)", "The ledger as rows, for a spreadsheet."],
  ["ghostfolio", "Ghostfolio (CSV)", "For importing into Ghostfolio."],
];

/**
 * One action, and one line saying what it does.
 *
 * `BRAND.md`'s list-row anatomy rather than a button: these were `text-xs`
 * chips of the same width and colour, wrapping two-and-two-and-one down a
 * phone, and which of them imported and which exported came down to reading a
 * 12px icon. A row gives the label room, the sentence somewhere to go, and a
 * tap target that is not eighteen pixels tall.
 */
function ActionRow({
  icon: Icon, label, detail, onClick,
}: {
  icon: typeof Download;
  label: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="text-left w-full border border-neutral-800 rounded p-3 flex items-start gap-3
                 hover:border-neutral-700 active:bg-neutral-900 transition-colors"
    >
      <Icon size={16} aria-hidden className="text-neutral-500 shrink-0 mt-0.5" />
      <span className="min-w-0">
        <span className="block text-sm text-neutral-200">{label}</span>
        <span className="block text-xs text-neutral-500 mt-0.5">{detail}</span>
      </span>
    </button>
  );
}

type PortfolioRow = { id: string; name: string; transactionCount: number };

/**
 * Everything that administers a portfolio rather than reads it: creating,
 * deleting, importing, exporting and restoring. It lives on More so the
 * portfolio screen can be nothing but the money.
 */
/**
 * One plain sentence per finding.
 *
 * Each says what is wrong and what it means for the figures, and none of them
 * says "invalid" — the file is fine. It is the history behind it that has a
 * hole, and telling somebody their export is broken sends them to re-download
 * the wrong thing.
 */
function findingText(f: Finding): string {
  if (f.kind === "underfunded-currency") {
    const when = new Date(f.at).toLocaleDateString();
    return `${f.currency} is short ${f.shortfall.toLocaleString()} by ${when}: more was spent than the ledger shows arriving. Deposits are probably missing.`;
  }
  if (f.kind === "inconsistent-cash-legs") {
    return `Only ${f.withLeg} of ${f.total} ${f.currency} trades record the matching cash movement, so any cash balance drawn from them counts some purchases and not others.`;
  }
  return `${f.symbol}: ${f.shortfall.toLocaleString()} more was sold than was ever bought or received, so some purchases are missing.`;
}

export default function PortfolioManager() {
  const client = useDataClient();
  const saveFile = useSaveFile();
  const [portfolios, setPortfolios] = useState<PortfolioRow[]>([]);
  // The same selection the portfolio tab, Insights and the ledger use. This
  // screen had a second, independent one: it read `My portfolio (0)` while the
  // portfolio tab read `Sample portfolio`, and changing it here changed
  // nothing anywhere else. Issue #27.
  const { selectedId, settle, select } = usePortfolioSelection();
  const [newName, setNewName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  /** A previewed import waiting on a decision: the file, and what it found. */
  const [pending, setPending] = useState<
    { csv: string; format?: FormatId; report: ImportReport } | null
  >(null);
  /** Set while a file is being read, so the sources cannot be tapped twice. */
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const rows = await client.listPortfolios().catch(() => null);
    if (!rows) return;
    setPortfolios(rows);
    settle(rows.map((p) => p.id));
  }, [client]);
  useEffect(() => { load(); }, [load]);

  async function createPortfolio() {
    if (!newName.trim()) return;
    try {
      const created = await client.createPortfolio(newName.trim());
      setNewName("");
      await load();
      select(created.id);
      setMsg(`Created "${created.name}".`);
    } catch (e) {
      // Same shape as the import and restore branches below. Without it a
      // refused or unreachable write leaves the screen silent: the name stays
      // in the box and nothing says why nothing happened.
      setMsg(`Could not create the portfolio: ${(e as Error).message}`);
    }
  }

  /**
   * A ledger to look at, for somebody who has not got one here yet.
   *
   * It goes in through `importCsv` like any other file, which is deliberate:
   * the button demonstrates the importer rather than working around it, and
   * cannot drift from the format the app claims to read.
   *
   * **Its own portfolio, and the same one every time.** A sample must never
   * land among real transactions, so this never imports into the selection;
   * and it reuses the portfolio it made before rather than making a second,
   * because the importer's duplicate check then makes a second tap a no-op
   * instead of a mess.
   */
  async function loadSample() {
    setBusy(true);
    try {
      const existing = portfolios.find((p) => p.name === SAMPLE_PORTFOLIO_NAME);
      const target = existing ?? (await client.createPortfolio(SAMPLE_PORTFOLIO_NAME));
      // See `SetupScreen`: an offline load must write nothing rather than store
      // the euro rows at no cost. Issue #28.
      const report = await client.importCsv(target.id, SAMPLE_PORTFOLIO_CSV, {
        format: "delta",
        requireRates: true,
      });
      await load();
      select(target.id);
      const held = (await client.getPortfolio(target.id).catch(() => null))?.transactions.length ?? 0;
      setMsg(
        report.imported > 0
          ? `Added ${report.imported} invented transactions to "${SAMPLE_PORTFOLIO_NAME}".`
          : report.warnings.length > 0 && held === 0
            ? "Some of the sample's trades are priced in euros, and the exchange rates for their dates could not be fetched. Nothing was saved — try again when you have a connection."
            : `"${SAMPLE_PORTFOLIO_NAME}" already has the sample in it. Nothing was changed.`,
      );
    } catch (e) {
      setMsg(`Could not load the sample: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function deletePortfolio() {
    if (!selectedId) return;
    // Named, because the selector that chose it has usually scrolled off
    // screen by the time this appears, and "this portfolio" is not something
    // you can check. Reported alongside issue #27.
    const target = portfolios.find((p) => p.id === selectedId);
    const what = target
      ? `Delete "${target.name}" and all ${target.transactionCount} of its transactions?`
      : "Delete this portfolio and all its transactions?";
    if (!window.confirm(what)) return;
    try {
      await client.deletePortfolio(selectedId);
      // The record is gone; what the browser remembers about it must go too.
      // Otherwise the ledger and asset screens keep opening on its cached
      // valuation, and the fetch that would correct them answers "not found",
      // which those screens read as "not yet" and fall back to the cache for.
      forgetPortfolio(localStorage, selectedId, KEYS.lastPortfolio);
      // Nothing to select until the reload says what is left.
      await load();
      setMsg("Portfolio deleted.");
    } catch (e) {
      // The selection is deliberately left alone: the portfolio is still
      // there, so clearing it would tell the opposite of the truth.
      setMsg(`Could not delete the portfolio: ${(e as Error).message}`);
    }
  }

  /**
   * Import in two beats: preview, then commit.
   *
   * The preview is skipped silently when the audit finds nothing, which is the
   * common case — a clean file should not cost a confirmation. A person only
   * meets the panel when their ledger will not balance, and then they are
   * choosing with the findings in front of them rather than after the fact.
   */
  /*
   * One handler for whatever was picked, because the tiles offer one gesture.
   *
   * This screen used to have two buttons and two hidden file inputs — "Import
   * Delta CSV" and "Restore backup…" — while the first-run flow already
   * offered eight sources through `ImportSources`. The importer had grown
   * readers for Binance, Coinbase, Kraken, Trading 212 and DEGIRO, plus a
   * column mapper for anything else, and none of them were reachable here:
   * the everyday screen named the one format the app started with.
   *
   * A pinned source is always a CSV reader, so it settles the question a sniff
   * would otherwise answer — the same rule the setup flow follows, from the
   * same function.
   */
  async function importFile(file: File, format?: FormatId) {
    if (!selectedId) return;
    setPending(null);
    setBusy(true);
    try {
      const text = await file.text();
      if (!format && importKindOf(text) === "backup") {
        await restoreBackup(text);
        return;
      }
      setMsg("Checking the file…");
      const preview = await client.importCsv(selectedId, text, { dryRun: true, format });
      if (preview.audit.length > 0) {
        setPending({ csv: text, format, report: preview });
        setMsg(null);
        return;
      }
      await commitImport(text, format);
    } catch (e) {
      // A refused import used to be reported from the response body here; the
      // client now carries that same sentence on the error, so both the refusal
      // and an unreachable server land in this one branch.
      setMsg(`Import failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function commitImport(csv: string, format?: FormatId) {
    if (!selectedId) return;
    setPending(null);
    setMsg("Importing…");
    try {
      const d = await client.importCsv(selectedId, csv, { format });
      const parts = [`Imported ${d.imported} transactions`];
      if (d.duplicates) parts.push(`${d.duplicates} already present (skipped)`);
      if (d.skipped.length) {
        const shown = d.skipped.slice(0, 3)
          .map((x) => `line ${x.line}: ${x.reason}`).join("; ");
        parts.push(`skipped ${d.skipped.length} (${shown}${d.skipped.length > 3 ? "; …" : ""})`);
      }
      if (d.warnings.length) parts.push(`${d.warnings.length} without a price`);
      // A file that produced nothing is not a success, however cleanly it
      // parsed. Saying so is the difference between "your data is in" and a
      // portfolio someone finds empty a week later.
      setMsg(d.imported === 0
        ? `Nothing was imported. ${parts.slice(1).join(" · ") || "No row in that file was recognised as a transaction."}`
        : parts.join(" · "));
      await load();
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  }

  async function clearImported() {
    if (!selectedId) return;
    if (!window.confirm("Remove every transaction that came from a CSV import into this portfolio?")) return;
    try {
      const deleted = await client.clearImported(selectedId);
      setMsg(`Removed ${deleted} imported transactions.`);
      await load();
    } catch (e) {
      setMsg(`Could not remove the imported transactions: ${(e as Error).message}`);
    }
  }

  async function restoreBackup(backup: string) {
    setMsg("Restoring…");
    try {
      const d = await client.restoreBackup(backup);
      setMsg(`Restored ${d.restored} transactions into "${d.name}".`);
      await load();
      select(d.id);
    } catch (e) {
      setMsg(`Restore failed: ${(e as Error).message}`);
    }
  }

  async function exportAs(format: ExportFormat) {
    if (!selectedId) return;
    try {
      await saveFile(await client.exportFile(selectedId, format));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not export this portfolio.");
    }
  }

  // No heading of its own. Both callers are the "Portfolio data" screen, whose
  // PageLabel already says exactly that — and once the Android link and the
  // chart credit moved to Settings, this became that screen's only content, so
  // the second copy read as a stutter rather than a section.
  return (
    <section className="space-y-6">
      {portfolios.length > 1 && (
        <label className="block text-sm">
          <span className="text-neutral-400">Portfolio</span>
          {/* Labelled, because everything below acts on whichever one this is.
              A bare select at the top of a screen of buttons left that
              unsaid — and "Delete portfolio…" is not a question to answer
              from context. */}
          <select
            className={`mt-1 ${field()}`}
            value={selectedId ?? ""}
            onChange={(e) => { if (e.target.value) select(e.target.value); }}
          >
            {portfolios.map((p) => (
              <option key={p.id} value={p.id}>{p.name} ({p.transactionCount})</option>
            ))}
          </select>
        </label>
      )}

      {pending && (
        <div className="border border-amber-900/60 bg-amber-950/20 rounded p-3 space-y-2">
          <p className="flex items-center gap-2 text-sm text-amber-500">
            <AlertTriangle size={14} aria-hidden />
            This file imports cleanly, but the ledger it produces does not balance
          </p>
          <ul className="space-y-1 text-xs text-neutral-400 list-disc pl-4">
            {pending.report.audit.map((f, i) => <li key={i}>{findingText(f)}</li>)}
          </ul>
          <p className="text-xs text-neutral-500">
            {pending.report.imported > 0
              ? `${pending.report.imported} new ${pending.report.imported === 1 ? "transaction is" : "transactions are"} ready to import.`
              : "This file adds nothing new — every row is already here."}
            {" "}Nothing has been written yet. Importing is safe either way; the
            figures will simply be wrong in the ways listed above until the
            missing rows are added.
          </p>
          <div className="flex gap-2 flex-wrap">
            <Button onClick={() => commitImport(pending.csv, pending.format)}>Import anyway</Button>
            <Button variant="secondary" onClick={() => { setPending(null); setMsg("Import cancelled. Nothing was changed."); }}>
              Cancel and fix the export
            </Button>
          </div>
        </div>
      )}

      {/* Outside the selection gate on purpose: the person most likely to want
          this is the one who has nothing here yet, and therefore nothing
          selected. */}
      <div>
        <SubHeading className="mb-2">Look around first</SubHeading>
        <ActionRow
          icon={FlaskConical}
          label="Load a sample portfolio"
          detail="Invented transactions in a portfolio of their own, so every screen has something to show without you entering anything. Delete it whenever you like."
          onClick={() => void loadSample()}
        />
      </div>

      {selectedId && (
        <>
          <div>
            <SubHeading className="mb-2">Bring data in</SubHeading>
            {/* The same grid the first-run flow shows. Pinning a source is how
                a file the sniffer misreads gets in anyway, and it is the only
                route to the column mapper behind "Other". */}
            <ImportSources onFile={(file, format) => void importFile(file, format)} busy={busy} />
            <p className="text-xs text-neutral-500 mt-2">
              Transactions already here are skipped, so re-importing the same
              export adds only what is new. A Contour backup replaces a
              portfolio rather than adding to one.
            </p>
          </div>

          {/* Buttons, not `<a download>` anchors. An anchor cannot work on a
              device — there is no download the viewer can start — so the
              screen asks the client for bytes and hands them to whatever this
              app does with a file. */}
          <div>
            <SubHeading className="mb-2">Take data out</SubHeading>
            <div className="grid gap-2 sm:grid-cols-2">
              {EXPORTS.map(([format, label, detail]) => (
                <ActionRow
                  key={format}
                  icon={Download}
                  label={label}
                  detail={detail}
                  onClick={() => exportAs(format)}
                />
              ))}
            </div>
          </div>
        </>
      )}

      <div>
        <SubHeading className="mb-2">Portfolios</SubHeading>
        <div className="flex gap-2 flex-wrap items-center">
          <input
            className={`${field()} flex-1 min-w-40`}
            placeholder="New portfolio name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createPortfolio()}
          />
          <Button onClick={createPortfolio}>
            <Plus size={14} aria-hidden />Create
          </Button>
        </div>

        {/* Red text and a trailing ellipsis, not a red block: `BRAND.md` wants
            these serious rather than alarming, and each says what it destroys.
            They sit last because that is the order a person reads in, and
            first is not where an irreversible thing belongs. */}
        {selectedId && (
          <div className="flex gap-4 flex-wrap items-center mt-3">
            <button onClick={clearImported} className="text-xs underline text-red-500 inline-flex items-center gap-1">
              <Trash2 size={12} aria-hidden />Remove CSV-imported transactions…
            </button>
            <button onClick={deletePortfolio} className="text-xs underline text-red-500 inline-flex items-center gap-1">
              <Trash2 size={12} aria-hidden />Delete portfolio…
            </button>
          </div>
        )}
      </div>

      {msg && <p className="text-xs text-neutral-400">{msg}</p>}
    </section>
  );
}
