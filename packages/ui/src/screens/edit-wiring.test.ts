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
    expect(src).toMatch(/onEdit=\{\(\) => (openEdit|onEdit)\(tx\.id\)\}/);
    // The prop no longer exists on TransactionRow; the delete lives in the form.
    expect(src).not.toMatch(/onDelete=\{\(\) =>/);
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

  it("saves through updateTransaction, closes, then reloads", () => {
    const save = src.match(/onSave=\{async \(patch\) => \{[\s\S]*?\n\s*\}\}/)?.[0] ?? "";
    expect(save).toMatch(/await client\.updateTransaction\(editRow\.id, patch\);\s*closeEdit\(\);\s*await (reload|reloadTxs)\(\);/);
  });

  it("deletes through deleteTransaction, closes, then reloads", () => {
    const del = src.match(/onDelete=\{async \(\) => \{[\s\S]*?\n\s*\}\}/)?.[0] ?? "";
    expect(del).toMatch(/await client\.deleteTransaction\(editRow\.id\);\s*closeEdit\(\);\s*await (reload|reloadTxs)\(\);/);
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
