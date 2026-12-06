import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { datetimeLocalFrom } from "../tx-fields";

/**
 * How the two screens wire the edit form, in this repo's idiom: no component
 * tests exist in `packages/ui` and none is being added, so this reads the
 * source. It proves the code says these things, not that a phone does them;
 * that is clicked through by hand against a throwaway database.
 */

const SCREENS = ["LedgerScreen", "AssetScreen"] as const;
const read = (n: string) => readFileSync(new URL(`./${n}.tsx`, import.meta.url), "utf8");

/** The text of the edit `<TxForm key=… />` element, which is the one with a key. */
function editForm(src: string): string {
  const m = src.match(/<TxForm\s+key=\{[\s\S]*?\n\s*\/>/);
  if (!m) throw new Error("no keyed <TxForm …/> element found");
  return m[0];
}

describe.each(SCREENS)("%s wires the edit form", (name) => {
  const src = read(name);

  it("passes onEdit to the row, and no onDelete", () => {
    const row = src.match(/<TransactionRow[\s\S]*?\/>/)?.[0] ?? "";
    expect(row).toMatch(/onEdit=\{\(\) => (openEdit|onEdit)\(tx\.id\)\}/);
    // The prop no longer exists on TransactionRow; the delete lives in the form.
    expect(row).not.toMatch(/onDelete/);
  });

  it("fetches the stored row with getTransaction, and nothing else seeds the form", () => {
    const open = src.match(/const openEdit = useCallback\([\s\S]*?\n  \}, \[client\]\);/)?.[0] ?? "";
    expect(open).toMatch(/await client\.getTransaction\(id\)/);
    expect(open).toMatch(/setEditRow\(row\)/);
    // The display rows are in the display currency; seeding from one would
    // show a converted price as though it were the typed one.
    expect(open).not.toMatch(/\btxs\b|getDisplayTransactions|getPortfolio/);
    expect(editForm(src)).toMatch(/original=\{editRow\}/);
    expect(editForm(src)).toMatch(/initial=\{txFieldsFrom\(editRow, /);
  });

  it("opens the sheet on the pencil, before the row has arrived", () => {
    expect(src).toMatch(/<Sheet open=\{editId !== null\} onClose=\{closeEdit\} title="Edit transaction">/);
    expect(src).toMatch(/setEditId\(id\); setEditRow\(null\); setEditLoadError\(null\);/);
  });

  it("ignores a late answer for a row the person has left", () => {
    expect(src).toMatch(/const seq = \+\+editSeq\.current;/);
    expect(src).toMatch(/if \(seq === editSeq\.current\) setEditRow\(row\);/);
    expect(src).toMatch(/const closeEdit = useCallback\(\(\) => \{\s*editSeq\.current\+\+;/);
  });

  it("shows a failed load in the sheet rather than swallowing it", () => {
    expect(src).toMatch(/setEditLoadError\(e instanceof Error/);
    expect(src).toMatch(/editLoadError \? \(\s*<p className="text-xs text-red-500">\{editLoadError\}<\/p>/);
  });

  it("saves and deletes through runEdit, on the row the form was keyed by", () => {
    const form = editForm(src);
    expect(form).toMatch(/onSave=\{\(patch\) => runEdit\("correction", \(\) => client\.updateTransaction\(editRow\.id, patch\)\)\}/);
    expect(form).toMatch(/onDelete=\{\(\) => runEdit\("deletion", \(\) => client\.deleteTransaction\(editRow\.id\)\)\}/);
  });

  const run = src.match(/async function runEdit\([\s\S]*?\n  \}\n/)?.[0] ?? "";

  it("runEdit captures the sheet's seq before awaiting", () => {
    expect(run).toMatch(/const seq = editSeq\.current;\s*try \{\s*await op\(\);/);
  });

  it("runEdit closes only the sheet it belongs to, then reloads either way", () => {
    expect(run).toMatch(/if \(seq === editSeq\.current\) closeEdit\(\);\s*await (reload|reloadTxs)\(\);/);
  });

  it("runEdit rethrows into the form while the sheet is current, and says it on the page once it is not", () => {
    expect(run).toMatch(/if \(seq === editSeq\.current\) throw e;/);
    // The sentence names the operation that failed: a delete is not a correction.
    expect(run).toMatch(/async function runEdit\(kind: "correction" \| "deletion", op/);
    expect(run).toMatch(/setLateError\(`A \$\{kind\} \$\{kind === "correction" \? "did not save" : "did not go through"\}: /);
    expect(run).not.toContain("A correction did not save");
    expect(src).toMatch(/\{lateError && <p role="alert"/);
    expect(src).toMatch(/setLateError\(null\);/);
  });

  it("says when a refresh failed instead of staying silent", () => {
    expect(src).toMatch(/setRefreshFailed\(detail === null\);/);
    expect(src).toMatch(/\{refreshFailed && \(/);
  });

  it("lets a refusal reach the form: no swallow on save or delete", () => {
    const form = editForm(src);
    expect(form).not.toMatch(/\.catch\(/);
    expect(form).not.toMatch(/\bcatch\b/);
    // The swallow this replaces: a delete that failed looked like one that worked.
    expect(src).not.toMatch(/deleteTransaction\([^)]*\)\.catch/);
    expect(src).not.toMatch(/\.catch\(\(\) => \{\}\)/);
  });

  it("does not pass assetType: the form reads it off the row", () => {
    expect(editForm(src)).not.toMatch(/assetType/);
  });

  it("gives the form no add-path onSubmit", () => {
    expect(editForm(src)).not.toMatch(/onSubmit/);
  });
});

describe("LedgerScreen, which had no sheet", () => {
  const src = read("LedgerScreen");
  it("imports Sheet and TxForm", () => {
    expect(src).toMatch(/import Sheet from "@\/components\/Sheet";/);
    expect(src).toMatch(/import TxForm from "@\/components\/TxForm";/);
  });
  it("refreshes the accounting rows too, not only the list", () => {
    const re = src.match(/const reloadTxs = useCallback\([\s\S]*?\n  \}, \[[^\]]*\]\);/)?.[0] ?? "";
    expect(re).toMatch(/getDisplayTransactions/);
    expect(re).toMatch(/getValuation/);
    expect(re).toMatch(/setTotals\(val\.totals\)/);
  });
});

describe("AssetScreen's reload", () => {
  const src = read("AssetScreen");
  const reload = src.match(/const reload = useCallback\([\s\S]*?\n  \}, \[[^\]]*\]\);/)?.[0] ?? "";
  it("keeps the table when its own fetch failed", () => {
    expect(reload).toMatch(/if \(detail\) setTxs\(/);
    expect(reload).not.toMatch(/detail\?\.transactions \?\? \[\]/);
  });
  it("drops the holding when the valuation answers without it", () => {
    expect(reload).toMatch(/if \(val\) setHolding\(found \?\? null\);/);
  });
});

describe("LedgerScreen's reload", () => {
  it("sets the list before waiting on pricing", () => {
    const src = read("LedgerScreen");
    const re = src.match(/const reloadTxs = useCallback\([\s\S]*?\n  \}, \[[^\]]*\]\);/)?.[0] ?? "";
    expect(re.indexOf("setTxs(detail")).toBeGreaterThan(-1);
    expect(re.indexOf("setTxs(detail")).toBeLessThan(re.indexOf("await pricing"));
  });
});

describe("the refused-conversion sentence", () => {
  it("says the transaction was not saved", () => {
    const svc = readFileSync(new URL("../../../data/src/services/transactions.ts", import.meta.url), "utf8");
    expect(svc).toMatch(/`Not saved: there is no \$\{merged\.nativeCurrency\}\/USD exchange rate for `/);
    expect(svc).toMatch(/"The transaction is unchanged\."/);
  });
});

describe("AssetScreen's table", () => {
  it("takes onEdit and no longer takes onDelete", () => {
    const src = read("AssetScreen");
    expect(src).toMatch(/function TransactionTable\(\{ txs, onEdit \}: \{ txs: Tx\[\]; onEdit: \(id: string\) => void \}\)/);
    expect(src).toMatch(/<TransactionTable txs=\{txs\} onEdit=\{openEdit\} \/>/);
  });
});

describe("datetimeLocalFrom", () => {
  it("round-trips to the minute in the device's timezone", () => {
    const t = new Date(2026, 4, 3, 7, 9, 45).getTime(); // local 07:09:45
    expect(datetimeLocalFrom(t)).toBe("2026-05-03T07:09");
    expect(new Date(datetimeLocalFrom(t)).getTime()).toBe(t - 45_000);
  });
});
