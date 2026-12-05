import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { TransactionDto } from "@/data/client/data-client";
import { figurePatchFrom, txFieldsFrom } from "./tx-fields";

/**
 * `TxForm`'s edit mode, in this repo's idiom: `packages/ui` has no component
 * tests and none is being added, so the wiring is checked by reading the
 * source and the logic it leans on is checked as pure functions. This proves
 * the code says these things, not that a browser does them; the form is
 * clicked through by hand before the branch is offered.
 */

const src = readFileSync(new URL("./TxForm.tsx", import.meta.url), "utf8");

describe("TxForm edit mode, as written", () => {
  it("is edit mode exactly when `initial` is present", () => {
    expect(src).toMatch(/const editing = initial !== undefined;/);
  });

  it("does not render the Trade/Cash picker while editing", () => {
    // Load-bearing: figurePatchFrom is null when mode and row kind disagree,
    // so a reachable picker would silently kill Save.
    expect(src).toMatch(/const modePicker = !lockedSymbol && !editing && \(/);
  });

  it("says Save, with no Plus, when editing; Plus and Add otherwise", () => {
    expect(src).toMatch(/editing\s*\?\s*<Button onClick=\{submit\} disabled=\{saveBlocked\}>Save<\/Button>/);
    expect(src).toMatch(/:\s*<Button onClick=\{submit\}><Plus size=\{14\} aria-hidden \/>Add<\/Button>/);
    expect(src.match(/<Plus\b/g)?.length).toBe(1);
  });

  it("binds the disabled state to figurePatchFrom returning null", () => {
    expect(src).toMatch(/const saveBlocked = editing && \(saving \|\| deleting \|\| !original \|\| !onSave \|\| figurePatchFrom\(formFields\(\), original\) === null\);/);
  });

  const submit = src.slice(src.indexOf("function submit()"), src.indexOf("function formFields()"));
  const editBranch = submit.slice(submit.indexOf("if (editing) {"), submit.indexOf("// Nothing to hand the transaction"));
  const addBranch = submit.slice(submit.indexOf("// Nothing to hand the transaction"));

  it("calls onSave with the patch in edit mode, and never onSubmit there", () => {
    expect(editBranch).toMatch(/figurePatchFrom\(formFields\(\), original\)/);
    expect(editBranch).toMatch(/await onSave\(patch\)/);
    expect(editBranch).toMatch(/return;/);
    expect(editBranch).not.toMatch(/onSubmit|toNewTx/);
  });

  it("does not clear the fields in edit mode", () => {
    expect(editBranch).toContain("if (editing) {");  // an empty slice would pass vacuously
    expect(editBranch).not.toMatch(/set(Quantity|Price|Fee|Amount|Typed|SourceSymbol|When)\(/);
  });

  it("still calls onSubmit with a NewTx on the add path, and clears afterwards", () => {
    expect(addBranch).toMatch(/onSubmit\(tx\);/);
    expect(addBranch).toContain(
      'setQuantity(""); setPrice(""); setFee(""); setAmount(""); setTyped([]); setSourceSymbol(""); setWhen(localNow());');
    expect(src).toMatch(/onSubmit\?: \(tx: NewTx\) => void;/);
  });

  it("returns before the clears when there is no onSubmit, so nothing looks saved", () => {
    const guard = submit.indexOf("if (!onSubmit) return;");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(submit.indexOf("const tx = toNewTx"));
    expect(guard).toBeLessThan(submit.indexOf('setQuantity("")'));
  });

  it("types onSave to take a TxFigurePatch, so a NewTx cannot reach an edit", () => {
    expect(src).toMatch(/onSave\?: \(patch: TxFigurePatch\) => void \| Promise<void>;/);
  });

  it("draws symbol, side, date and quote as field-classed spans, not inputs", () => {
    expect(src).toMatch(/const readOnly = \(text: string, mono = false\) => \(\s*<span className=\{`\$\{input\} text-neutral-400/);
    expect(src).toMatch(/const symbolControl = editing \? readOnly\(/);
    expect(src).toMatch(/const sideSelect = editing \? readOnly\(/);
    expect(src).toMatch(/const quoteSelect = editing \? \(!isCash && readOnly\(/);
    expect(src).toMatch(/const whenInput = editing \? readOnly\(/);
  });

  it("reads the asset kind from the row in edit mode, not from the prop", () => {
    expect(src).toMatch(/const kind: "crypto" \| "equity" = original\s*\?\s*\(original\.assetType === "equity" \? "equity" : "crypto"\)\s*:\s*assetType;/);
    expect(src).toMatch(/priceCurrency\(lockedSymbol \?\? symbol, kind, quote\)/);
    expect(src).not.toMatch(/priceCurrency\([^)]*assetType/);
  });

  it("labels a stored row with no native currency USD, not USDT", () => {
    expect(src).toMatch(/editing && quote === null\s*\?\s*"USD"/);
  });

  it("never offers the live price in edit mode", () => {
    expect(src).toMatch(/const showLive = !editing && livePrice != null && livePrice > 0;/);
    expect(src).not.toMatch(/\{(!isCash && )?livePrice != null/);
  });

  it("names a cash side the way the cash form does", () => {
    expect(src).toMatch(/const CASH_SIDE_LABEL[^=]*=\s*\{\s*\.\.\.SIDE_LABEL, transfer_in: "Deposit", transfer_out: "Withdrawal"/);
    expect(src).toMatch(/\(isCash \? CASH_SIDE_LABEL : SIDE_LABEL\)\[side\]/);
    expect(src.indexOf("const SIDE_LABEL")).toBeLessThan(src.indexOf("export default function TxForm"));
  });

  it("writes the stored date the way the ledger rows do", () => {
    expect(src).toMatch(/toLocaleDateString\(undefined, \{ year: "numeric", month: "short", day: "numeric" \}\)/);
    expect(src).toMatch(/readOnly\(fmtWhen\(when\)\)/);
  });

  it("awaits onSave, disables Save while it runs, and shows a rejection", () => {
    expect(editBranch).toMatch(/await onSave\(patch\)/);
    expect(editBranch).toMatch(/ inFlight\.current \|\| deleteInFlight\.current\) return/);
    // Armed before the await, released in the finally: a guard that is only
    // consulted is not a guard, and one never released kills Save after a success.
    const armed = editBranch.indexOf("inFlight.current = true;");
    expect(armed).toBeGreaterThan(-1);
    expect(armed).toBeLessThan(editBranch.indexOf("await onSave(patch)"));
    const fin = editBranch.slice(editBranch.indexOf("finally {"));
    expect(fin).toContain("inFlight.current = false;");
    expect(editBranch).toMatch(/catch \(e\)[\s\S]*setSaveError/);
    expect(editBranch).toMatch(/finally \{[\s\S]*setSaving\(false\)/);
    expect(editBranch).not.toMatch(/void onSave/);
    expect(src).toMatch(/saveBlocked = editing && \(saving \|\|/);
    expect(src).toMatch(/const shownError = saveError \?\? error;/);
  });

  it.each(["LedgerScreen", "AssetScreen"])("%s keys the edit form by the row's id", (name) => {
    const screen = readFileSync(new URL(`./screens/${name}.tsx`, import.meta.url), "utf8");
    // `initial` is read once per mount: an unkeyed form re-used for a second
    // row would save the first row's seeded figures onto it.
    expect(screen).toMatch(/<TxForm\s+key=\{[^}]*\bid\}/);
  });
});

describe("what the Save button is bound to", () => {
  const row: TransactionDto = {
    id: "t1", portfolioId: "p1", symbol: "ETH", assetType: "crypto", side: "buy",
    quantity: 2, price: 2000, fee: 1.5, time: Date.UTC(2024, 2, 1, 12),
    note: null, nativeCurrency: "USDT", nativePrice: 2000, nativeFee: 1.5, sourceSymbol: null,
  };
  const when = "2024-03-01T12:00";

  it("is null for an untouched row, so Save is disabled", () => {
    expect(figurePatchFrom(txFieldsFrom(row, when), row)).toBeNull();
  });

  it("is non-null after one changed figure, so Save is enabled", () => {
    const f = { ...txFieldsFrom(row, when), fee: "2" };
    expect(figurePatchFrom(f, row)).toEqual({ nativeFee: 2 });
  });

  it("is null if the mode is forced against the row's kind", () => {
    const f = { ...txFieldsFrom(row, when), mode: "cash" as const, quantity: "3" };
    expect(figurePatchFrom(f, row)).toBeNull();
  });
});

describe("TxForm's delete zone, as written", () => {
  const zoneStart = src.indexOf("const deleteZone =");
  const zone = src.slice(zoneStart, src.indexOf("// Never in edit mode: \"Use X\""));
  const tap = src.slice(src.indexOf("async function tapDelete()"), src.indexOf("function formFields()"));

  it("finds the zone and the handler, so an empty slice cannot pass the rest", () => {
    expect(zoneStart).toBeGreaterThan(-1);
    expect(zone.length).toBeGreaterThan(200);
    expect(tap).toContain("await onDelete()");
  });

  it("is drawn only in edit mode, with an onDelete and the row it would destroy", () => {
    expect(zone).toMatch(/const deleteZone = editing && onDelete && original && \(/);
    expect(src).toMatch(/onDelete\?: \(\) => void \| Promise<void>;/);
  });

  it("is a rule, the heading, the line, then the red button, in that order", () => {
    const rule = zone.indexOf("border-t border-neutral-800");
    const head = zone.indexOf("Delete this transaction");
    const line = zone.indexOf("This cannot be undone.");
    const btn = zone.indexOf("<button");
    expect(rule).toBeGreaterThan(-1);
    expect(rule).toBeLessThan(head);
    expect(head).toBeLessThan(line);
    expect(line).toBeLessThan(btn);
    expect(zone).toMatch(/text-red-500/);
    expect(zone).toMatch(/"Delete transaction…"/);
  });

  it("renders the zone below the error line in both layouts, exactly twice", () => {
    expect(src.match(/\{errorLine\}\n\s*\{deleteZone\}/g)?.length).toBe(2);
    expect(src.match(/\{deleteZone\}/g)?.length).toBe(2);
  });

  it("first tap arms and stops; it cannot reach onDelete", () => {
    const arm = tap.slice(tap.indexOf("if (!armed) {"), tap.indexOf("// Inert until"));
    expect(arm).toContain("setArmed(true);");
    expect(arm).toContain("armedAt.current = performance.now();");
    expect(arm).toContain("return;");
    expect(arm).not.toContain("onDelete");
  });

  it("the armed label names the stored row's quantity, symbol and date", () => {
    const text = src.slice(src.indexOf("const armedText ="), zoneStart);
    expect(text).toMatch(/armedLabel\(formatQuantity\(original\.quantity\), original\.symbol, fmtWhen\(new Date\(original\.time\)\.toISOString\(\)\)\)/);
    expect(zone).toContain("armedText");
  });

  it("keeps the privacy-masked quantity: no raw toString of the figure in the label", () => {
    const text = src.slice(src.indexOf("const armedText ="), zoneStart);
    expect(text).toContain("formatQuantity(");
    expect(text).not.toMatch(/String\(original\.quantity\)|original\.quantity\.to/);
  });

  it("the second tap is gated on the 400ms clock check before anything is sent", () => {
    const gate = tap.indexOf("if (!mayConfirm(armedAt.current, performance.now())) return;");
    expect(gate).toBeGreaterThan(-1);
    expect(gate).toBeLessThan(tap.indexOf("deleteInFlight.current = true;"));
    expect(gate).toBeLessThan(tap.indexOf("await onDelete()"));
  });

  it("arms the in-flight ref synchronously, before any await", () => {
    const armed = tap.indexOf("deleteInFlight.current = true;");
    expect(armed).toBeGreaterThan(-1);
    expect(armed).toBeLessThan(tap.indexOf("await onDelete()"));
    expect(tap.slice(0, armed)).not.toMatch(/await/);
    expect(tap).toMatch(/if \(!onDelete \|\| deleteInFlight\.current( \|\| inFlight\.current)?\) return;/);
  });

  it("clears the ref and the armed state in finally, so a rejection leaves a live button", () => {
    const fin = tap.slice(tap.indexOf("finally {"));
    expect(fin).toContain("deleteInFlight.current = false;");
    expect(fin).toContain("setArmed(false);");
    expect(fin).toContain("setDeleting(false);");
  });

  it("shows a rejection in the form's error line", () => {
    expect(tap).toMatch(/catch \(e\) \{\s*setSaveError\(/);
    expect(src).toMatch(/const shownError = saveError \?\? error;/);
  });

  it("disables the button while a request runs", () => {
    expect(zone).toMatch(/disabled=\{deleting \|\| saving\}/);
  });

  it("stops Save from firing while a delete runs, and a delete while Save runs", () => {
    expect(src).toMatch(/inFlight\.current \|\| deleteInFlight\.current\) return;/);
    expect(src).toMatch(/saveBlocked = editing && \(saving \|\| deleting/);
    // The reverse direction: tapDelete consults Save's ref too.
    expect(tap).toMatch(/if \(!onDelete \|\| deleteInFlight\.current \|\| inFlight\.current\) return;/);
  });

  it("times the arm delay on a monotonic clock, never the wall clock", () => {
    expect(tap).not.toContain("Date.now()");
    expect(tap.match(/performance\.now\(\)/g)?.length).toBe(2);
  });

  it("says Deleting… while the request runs, ahead of the armed label", () => {
    expect(zone).toMatch(/\{deleting \? "Deleting…" : armed \? armedText : "Delete transaction…"\}/);
  });

  it("gives the button a focus ring", () => {
    const btn = zone.slice(zone.indexOf("<button"), zone.indexOf("</button>"));
    expect(btn).toContain("focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500");
  });

  it("announces the armed label through a polite live region that is always mounted", () => {
    const live = zone.slice(zone.indexOf('role="status"'));
    expect(zone).toMatch(/<span className="sr-only" role="status" aria-live="polite">\{armed && !deleting \? armedText : ""\}<\/span>/);
    expect(live.length).toBeGreaterThan(20);  // not an empty slice
    // Not inside a conditional: a region that mounts with its text is not announced.
    expect(zone).not.toMatch(/\{armed && \(\s*<span[^>]*role="status"/);
  });

  it("reverts after 5 seconds, and clears its timer on unmount or re-arm", () => {
    const eff = src.slice(src.indexOf("// \"Tap again\" goes back to rest"), src.indexOf("// Filled after mount"));
    expect(eff).toContain("setTimeout(");
    expect(eff).toContain("CONFIRM_REVERT_MS");
    expect(eff).toMatch(/return \(\) => clearTimeout\(t\);/);
    expect(eff).toMatch(/\[armed\]/);
  });

  it("makes no request of its own: no fetch, no /api/ literal", () => {
    expect(src).not.toMatch(/\bfetch\(/);
    expect(src).not.toContain("/api/");
  });
});
