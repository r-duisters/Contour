# Editing a Transaction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct a mistyped figure on any saved transaction — trade, cash or dividend — from the ledger or the asset page, reconverting to USD at the rate on the row's own date, on the server and on the device.

**Architecture:** A read (`transactions.get`) joins the Store port so the service can convert against the row it is patching; `updateTransaction` gains a `Net` and merges the patch onto the stored row before converting, refusing outright when no rate can be had. The existing `TxForm` gains an edit mode seeded so the amount box is the derived slot, and the patch it produces is a whitelist of figures — never the form's whole output.

**Tech Stack:** TypeScript, React 19, Next 15 App Router, Prisma 6 (server) / @capacitor-community/sqlite (device), Vitest, Zod, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-05-editing-a-transaction-design.md`

## Global Constraints

- A service takes its outside world as arguments: no `prisma`, no `next/*`, no global `fetch`, no `@/lib/*` in `packages/data` or `packages/core`. Use `@/core/*`.
- Nothing in `packages/ui` calls global `fetch` or adds a new `/api/` string literal. `packages/core/src/boundary.test.ts` enforces both.
- A `DataClient` method added without a `client-contract.ts` case fails `packages/data/src/client/contract-coverage.test.ts`.
- A form never converts. `price` and `nativePrice` leave the form equal; only the service converts.
- `money()` labels, it does not convert. The edit sheet's figures are in the row's quote currency and carry no currency symbol — name the currency instead (`BRAND.md:317-321`).
- An icon-only button is the bordered circle of `iconButton()` / `deleteButton()` in `packages/ui/src/icon-button.ts`, 36px (`size="sm"`) in a list row — never a bare glyph (`BRAND.md:440-456`). Hover-reveal is `md:`-gated and always visible on touch (`BRAND.md:563`).
- A stored symbol is an asset, not a pair. Nothing glues a quote asset onto a symbol.
- `BigInt` for `barTime`/`time` in Prisma; convert to `number` at every boundary.
- Numbers are `tabular-nums`; the smallest type is 11px.
- `npm run lint`'s error budget is 21 (`scripts/lint-budget.mjs`). It may not rise.

## Review Focus

Five failure modes the design implies that no single task's happy path exercises. Each has its test pinned to the task that owns the code.

1. **A patch that names an identity field** (`assetType`, `symbol`, `side`, `time`, `nativeCurrency`) must be rejected, not applied — otherwise an equity silently becomes a coin. *Task 2.*
2. **A patch that omits `nativeCurrency` or `nativeFee`** must still convert correctly and must not zero the stored fee — the merge is what prevents the half-converted row. *Task 2.*
3. **No rate available** must leave the stored row byte-identical and surface an error, never write `price: 0, fee: 0`. *Task 2.*
4. **A row opened and saved with nothing touched** must store exactly what it held, for a trade, a cash row and a dividend alike. *Task 5 (arithmetic), Task 6 (the form), Task 8 (end to end).*
5. **An income row's `sourceSymbol`** must survive an edit; a zero-price `transfer_in` must remain saveable. *Task 5.*

---

### Task 1: `transactions.get` on the Store port

**Files:**
- Modify: `packages/data/src/ports/store.ts` (the `transactions` block, after `addMany`)
- Modify: `packages/data/src/testing/memory-store.ts`
- Modify: `apps/web/src/lib/store/prisma-store.ts`
- Modify: `apps/mobile/src/lib/store/sqlite-store.ts`
- Test: `packages/data/src/testing/store-contract.ts` — the shared suite, run from three places: `packages/data/src/testing/store-contract.test.ts` (MemoryStore), `apps/web/src/lib/store/prisma-store.test.ts` (PrismaStore) and `apps/mobile/src/lib/store/sqlite-store.test.ts` (SqliteStore). Add the cases there, not in a new file — all three stores are then covered.

**Interfaces:**
- Produces: `transactions.get(id: string): Promise<Transaction | null>` on `Store`. Returns `null` for an unknown id — matching `portfolios.get`, which the contract already pins as "returns null for an unknown portfolio rather than throwing". `time` comes back as `number`, never `BigInt` or `Date`, as the existing contract case requires of every transaction read.

- [ ] **Step 1: Write the failing contract cases** in `store-contract.ts`, beside the existing `applies a partial patch` case:

```ts
it("reads one transaction by id, with native figures and numeric time", async () => {
  const p = await store.portfolios.create("Main");
  const added = await store.transactions.add(p.id, {
    symbol: "BTC", assetType: "crypto", side: "buy", quantity: 0.5, price: 40000,
    fee: 10, time: 1764547200000, nativeCurrency: "EUR", nativePrice: 37000,
    nativeFee: 9, sourceSymbol: null, note: null,
  });
  const got = await store.transactions.get(added.id);
  expect(got).not.toBeNull();
  expect(got!.nativeCurrency).toBe("EUR");
  expect(got!.nativeFee).toBe(9);
  expect(typeof got!.time).toBe("number");
  expect(got!.time).toBe(1764547200000);
});

it("returns null for an unknown transaction rather than throwing", async () => {
  expect(await store.transactions.get("nope")).toBeNull();
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run packages/data/src/testing apps/web/src/lib/store/prisma-store.test.ts`
Expected: FAIL — `store.transactions.get is not a function`.

- [ ] **Step 3: Declare `get(id: string): Promise<Transaction | null>`** on `Store["transactions"]` in `ports/store.ts`, with a one-line doc comment saying it exists so a service can convert against the row it is patching.

- [ ] **Step 4: Implement it in all three stores.** `MemoryStore`: a lookup in its map. `PrismaStore`: `findUnique`, mapped through whatever row-to-`Transaction` helper the file already uses so `BigInt` becomes `number`. `SqliteStore`: a `SELECT … WHERE id = ?` through its existing row mapper.

- [ ] **Step 5: Run the suite to verify it passes**

Run: `npx vitest run packages/data apps/web apps/mobile`
Expected: PASS, including both new contract cases against MemoryStore and PrismaStore.

- [ ] **Step 6: Commit**

```bash
git add packages/data/src/ports/store.ts packages/data/src/testing apps/web/src/lib/store/prisma-store.ts apps/mobile/src/lib/store/sqlite-store.ts
git commit -m "A store can read one transaction, so a patch can be converted against it"
```

---

### Task 2: `updateTransaction` converts, merges, and refuses

**Files:**
- Modify: `packages/data/src/services/transactions.ts:65-67` (replace the pass-through)
- Modify: `packages/data/src/client/data-client.ts` — **type only**: add `TxFigurePatch` here, where Task 4 then adds the methods that take it. Add nothing else to this file.
- Test: `packages/data/src/services/transactions.test.ts`

**Interfaces:**
- Consumes: `store.transactions.get(id)` from Task 1; `usdRateOn(net, currency, timeMs)` from `packages/data/src/services/pricing.ts:273`; the module-local `inUsd` already used by `addTransaction`.
- Produces:
  - `export type TxFigurePatch = { quantity?: number; nativePrice?: number; nativeFee?: number }` — declared in `packages/data/src/client/data-client.ts` beside the method that takes it, not in the service, because `packages/ui` consumes it in Task 5 and the client layer is the seam's nameable surface. The service imports it from there.
  - `export function updateTransaction(store: Store, net: Net, id: string, patch: TxFigurePatch): Promise<Transaction>`
  - It throws `NotFoundError` for an unknown id and `RequestFailedError` (from `packages/data/src/errors.ts`) when no rate can be had.

- [ ] **Step 1: Write the failing tests.** Five cases, with `MemoryStore` and `FakeNet` from `packages/data/src/testing/`. Follow the existing `addTransaction` tests' setup in this file for wiring a `FakeNet` with ECB rates.

```ts
it("reconverts price and fee at the rate on the row's own date", async () => {
  // stored: EUR row, nativePrice 39924.87, nativeFee 36.95, rate on its date 1.08
  // patch:  { nativePrice: 39000 }
  // expect: price === 39000 * 1.08, fee === 36.95 * 1.08 (fee untouched by the patch)
});

it("rejects a patch naming an identity field", async () => {
  await expect(
    updateTransaction(store, net, id, { assetType: "crypto" } as never),
  ).rejects.toThrow(/assetType/);
  // and the stored row is unchanged
});

it("does not zero the stored fee when the patch omits nativeFee", async () => {
  // patch { quantity: 1 } on a row with nativeFee 36.95 → stored fee still 36.95 * rate
});

it("leaves the row untouched and throws when no rate can be had", async () => {
  // FakeNet refusing the rate request
  // expect rejects, and store.transactions.get(id) deep-equals the row from before
});

it("does not convert a cash row", async () => {
  // assetType "cash", nativePrice 1 → price stays 1, not multiplied by any rate
});
```

Also pin Review Focus 5's half: an `income` row patched on `quantity` keeps its `sourceSymbol`.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run packages/data/src/services/transactions.test.ts`
Expected: FAIL — the current signature takes no `net`, and nothing rejects an identity field.

- [ ] **Step 3: Implement `updateTransaction`.** In order: reject the patch if it carries any key outside `quantity`, `nativePrice`, `nativeFee` (throw naming the offending key); read the row, `NotFoundError` if absent; merge the patch onto it; then convert **inline, not through `inUsd`** — return the merged row unconverted if `assetType === "cash"` or `nativeCurrency`/`nativePrice` is absent, else call `usdRateOn(net, nativeCurrency, time)` once and throw `RequestFailedError` when it gives null. `inUsd` cannot be reused here: its return cannot distinguish "no rate" from "converted to zero", which is the whole difference between an add and an edit. Reproduce its two guards once, with a comment naming `inUsd` as the sibling that must stay in step.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run packages/data`
Expected: PASS.

- [ ] **Step 5: Verify the layer rule still holds**

Run: `npx vitest run packages/data/src/layer.test.ts packages/core/src/boundary.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/data/src/services/transactions.ts packages/data/src/services/transactions.test.ts
git commit -m "An edit reconverts against the row it patches, and refuses rather than zero a good figure"
```

---

### Task 3: `nativeFee` and `assetType` reach the wire

**Files:**
- Modify: `apps/web/src/app/api/portfolios/tx.ts:28-42` (`TxPatch`), `:44-58` (`serializeTx`)
- Modify: `apps/web/src/app/api/transactions/[id]/route.ts` (PATCH passes the injected `Net`)
- Test: `apps/web/src/app/api/portfolios/tx.test.ts` (create if absent)

**Interfaces:**
- Consumes: `updateTransaction(store, net, id, patch)` from Task 2; `deps()` from `apps/web/src/lib/deps.ts` for the `Net`.
- Produces: `serializeTx` additionally returns `nativeFee: number | null` and `assetType: "crypto" | "equity" | "cash"`. `TxPatch` becomes a figures-only schema: `z.object({ quantity, nativePrice, nativeFee }).partial()` with `.strict()`, so an identity field is a 400 rather than something the service has to catch.

- [ ] **Step 1: Write the failing tests** — `TxPatch.safeParse({ assetType: "crypto" }).success === false`; `TxPatch.safeParse({ nativePrice: 5 })` yields exactly `{ nativePrice: 5 }` with no `fee` key (the default-stripping this file's comment already explains must hold); `serializeTx` on a fixture row includes `nativeFee` and `assetType`.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run apps/web/src/app/api/portfolios/tx.test.ts`
Expected: FAIL.

- [ ] **Step 3: Rewrite `TxPatch` as the strict figures-only schema, rewrite its doc comment (the existing one documents a `.partial()` fee-default trap that the strict schema removes — keep one sentence of the August fee-erasure history, because that is *why* it is strict), extend `serializeTx`, and change the PATCH handler** to pass `deps().net` into `updateTransaction`, mapping `NotFoundError` to 404 and `RequestFailedError` to 503. Keep the handler a wrapper: parse, call, map, respond.

- [ ] **Step 4: Run to verify they pass, and that nothing else read the old `TxPatch`**

Run: `npx vitest run apps/web && npm run typecheck`
Expected: PASS and clean.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/app/api/portfolios/tx.ts apps/web/src/app/api/portfolios/tx.test.ts apps/web/src/app/api/transactions
git commit -m "The patch body is figures only, and a serialized row carries its fee and its kind"
```

---

### Task 4: The seam — `getTransaction` and `updateTransaction`

**Files:**
- Modify: `packages/data/src/client/data-client.ts` (interface + `TransactionDto`)
- Modify: `packages/data/src/client/http-client.ts`
- Modify: `apps/mobile/src/lib/local-client.ts`
- Test: `packages/data/src/client/client-contract.ts` (runs from `http-client.test.ts` and `apps/mobile/src/lib/local-client.test.ts`)

**Interfaces:**
- Consumes: Task 3's wire shape. `TxFigurePatch` is declared here (see Task 2's Interfaces).
- Also produces: `getTransaction(store: Store, id: string): Promise<Transaction>` in `packages/data/src/services/transactions.ts`, throwing `NotFoundError` on null. Both the new GET route and `LocalClient` go through it — a route may not reach the store directly.
- Produces, on `DataClient`:
  - `getTransaction(id: string): Promise<TransactionDto>` — throws `NotFoundError` for an unknown id.
  - `updateTransaction(id: string, patch: TxFigurePatch): Promise<void>` — the screens refetch; nothing is returned.
  - `TransactionDto` gains `nativeFee: number | null` (matching `nativePrice` beside it and the port's `Transaction`) and `assetType: "crypto" | "equity" | "cash"`.
  - `DisplayTransactionDto` is **unchanged** — no native figures on a display row, per the spec's Constraints.

- [ ] **Step 1: Write the failing contract cases** in `client-contract.ts`:

```ts
it("reads back a transaction's native figures by id", async () => {
  // add a EUR trade through the client, then getTransaction(id)
  // expect nativeCurrency "EUR", nativePrice and nativeFee as typed, assetType "crypto"
});

it("throws NotFoundError for an unknown transaction id", async () => {
  await expect(client.getTransaction("nope")).rejects.toThrow(NotFoundError);
});

it("applies a figures patch and leaves the rest of the row alone", async () => {
  // updateTransaction(id, { nativePrice: 39000 }), then getTransaction(id)
  // expect nativePrice 39000, and symbol/side/time/sourceSymbol unchanged
});
```

- [ ] **Step 2: Run to verify they fail against both implementations**

Run: `npx vitest run packages/data/src/client apps/mobile/src/lib/local-client.test.ts`
Expected: FAIL — the methods do not exist. `contract-coverage.test.ts` must also be satisfied by these cases once the methods are declared.

- [ ] **Step 3: Declare both methods on `DataClient`** with doc comments, following the header's existing conventions: say that `getTransaction` is the stored row (for the edit form to load) as against `getDisplayTransactions`, which is what a screen draws.

- [ ] **Step 4: Implement in `HttpClient`** (`GET /api/portfolios/<id>/transactions` has no by-id read — add `GET /api/transactions/[id]` beside the existing PATCH, as a wrapper over `store.transactions.get` via a service read, mapping null to 404) **and in `LocalClient`** (call the service directly).

- [ ] **Step 5: Run to verify both pass**

Run: `npx vitest run packages/data apps/mobile apps/web && npm run typecheck`
Expected: PASS and clean.

- [ ] **Step 6: Commit**

```bash
git add packages/data/src/client apps/mobile/src/lib/local-client.ts apps/web/src/app/api/transactions
git commit -m "A screen can read one stored transaction and patch its figures, on either platform"
```

---

### Task 5: Seeding the form, and the patch it produces

**Files:**
- Modify: `packages/ui/src/tx-fields.ts`
- Test: `packages/ui/src/tx-fields.test.ts`

**Interfaces:**
- Consumes: `TransactionDto` from Task 4; existing `TxFields`, `NewTx`, `resolveTrade`, `TRADE_FIELDS`.
- Produces:
  - `export function txFieldsFrom(tx: TransactionDto, displayWhen: string): TxFields` — the stored row as form state. For a buy or sell **`typed` seeds to `["quantity", "price"]`**, which makes `amount` the derived field. For every other side, and for any row whose `nativePrice` is not `> 0`, `typed` seeds to `[]` and `amount` is left undefined — the literal path, since `resolveTrade` refuses a non-positive figure. `mode` is `"cash"` when `assetType === "cash"`, else `"trade"`. `displayWhen` is the caller's `datetime-local` rendering of `tx.time`; this function does no timezone work.
  - `export function figurePatchFrom(f: TxFields, original: TransactionDto): TxFigurePatch | null` — the whitelist patch. Returns only the keys whose value differs from `original`, and `null` when nothing differs. For a cash row the single key is `quantity`.

- [ ] **Step 1: Write the failing tests:**

```ts
it("seeds a buy so the amount is the derived field", () => {
  const f = txFieldsFrom(eurBuy, "2026-12-05T14:10");
  expect(f.typed).toEqual(["quantity", "price"]);
  expect(derivedField(f.typed!)).toBe("amount");
});

it("round-trips a stored row untouched", () => {
  const f = txFieldsFrom(eurBuy, "2026-12-05T14:10");
  expect(figurePatchFrom(f, eurBuy)).toBeNull();
  expect(toNewTx(f)!.quantity).toBe(eurBuy.quantity);
  expect(toNewTx(f)!.nativePrice).toBe(eurBuy.nativePrice);
});

it("derives the quantity when only the amount is edited", () => {
  const f = { ...txFieldsFrom(eurBuy, W), amount: "2500", typed: ["quantity", "price", "amount"] as TradeField[] };
  // kept = [price, amount] → derived quantity at the stored price
  expect(toNewTx(f)!.quantity).toBeCloseTo(2500 / eurBuy.nativePrice, 8);
});

it("patches only what changed", () => {
  // edit the fee alone → { nativeFee: 40 } and nothing else
});

it("seeds a zero-price transfer_in on the literal path and keeps it saveable", () => {
  const f = txFieldsFrom(grant, W);   // transfer_in, nativePrice 0
  expect(f.typed).toEqual([]);
  expect(toNewTx(f)).not.toBeNull();
});

it("keeps an income row's sourceSymbol", () => {
  const f = txFieldsFrom(dividend, W);
  expect(toNewTx(f)!.sourceSymbol).toBe("ASML.AS");
});

it("rejects nothing it should carry: a patch never names an identity field", () => {
  const f = { ...txFieldsFrom(eurBuy, W), symbol: "ETH", side: "sell" as const };
  expect(Object.keys(figurePatchFrom(f, eurBuy) ?? {}))
    .not.toEqual(expect.arrayContaining(["symbol", "side", "assetType", "time", "nativeCurrency"]));
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run packages/ui/src/tx-fields.test.ts`
Expected: FAIL — neither function exists.

- [ ] **Step 3: Implement both functions.** Format numbers into the string fields with the file's existing `priceFieldValue` / `amountFieldValue` helpers so a derived BTC quantity is not rounded to nothing.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run packages/ui`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/tx-fields.ts packages/ui/src/tx-fields.test.ts
git commit -m "A stored row becomes form state with the amount as its derived field, and yields a figures-only patch"
```

---

### Task 6: `TxForm` edit mode

**Files:**
- Modify: `packages/ui/src/TxForm.tsx`
- Test: `packages/ui/src/tx-edit-mode.test.ts` (create)

**Interfaces:**
- Consumes: `txFieldsFrom`, `figurePatchFrom` from Task 5.
- Produces: `TxForm` accepts `initial?: TxFields` and `original?: TransactionDto`. With `initial` present it is in edit mode: the button reads **Save** with no `Plus` icon, the Trade/Cash `Segmented` mode picker is not rendered, the fields do not clear on submit, and symbol, side, date and quote currency render read-only the way `lockedSymbol` already renders — a `field()`-classed `<span>`, not a disabled `<input>`. Submit is **disabled while `figurePatchFrom` returns null**. `onSubmit` still receives a `NewTx`; the screen derives the patch.

- [ ] **Step 1: Write the failing tests.** `packages/ui` has no React test infrastructure and none is being added — test in this repo's idiom, which is source-scanning plus pure logic. Model the file on `packages/ui/src/icon-buttons.test.ts`: read `TxForm.tsx` and assert that the mode picker, the `Plus` icon, the "Add" label and the reset-on-submit are each gated on `initial` being absent, and that the submit button's `disabled` is bound to `figurePatchFrom` returning null. Alongside, pure-logic cases on Task 5's functions: `figurePatchFrom` returns null for an untouched row (so the button is disabled) and non-null after one changed figure (so it is not).

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run packages/ui/src/tx-edit-mode.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement edit mode** in `TxForm`, gating the four behaviours above on `initial !== undefined`.

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run packages/ui`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/TxForm.tsx packages/ui/src/tx-edit-mode.test.ts
git commit -m "The add form opens on a saved row, says Save, and will not save what has not changed"
```

---

### Task 7: The pencil, and the trash it sits beside

**Files:**
- Modify: `packages/ui/src/TransactionRow.tsx:117-139`
- Test: `packages/ui/src/icon-buttons.test.ts`

**Interfaces:**
- Produces: `TransactionRow` accepts `onEdit?: () => void`. Both buttons use `packages/ui/src/icon-button.ts` — `iconButton("sm")` for the pencil, `deleteButton("sm")` for the trash — replacing the bare 14px glyph. Each keeps an `aria-label` and its `sr-only` word. Hover-reveal stays `md:`-gated.

- [ ] **Step 1: Write the failing test** in `icon-buttons.test.ts`, asserting `TransactionRow.tsx` contains no bare-glyph delete button and that both affordances go through the helpers. Follow the assertions the file already makes about other rows.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/ui/src/icon-buttons.test.ts`
Expected: FAIL — the row's trash is bare.

- [ ] **Step 3: Rewrite both buttons** through the helpers, adding the pencil (lucide `Pencil`) before the trash.

- [ ] **Step 4: Run to verify, and that no screen's layout test broke**

Run: `npx vitest run packages/ui`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/TransactionRow.tsx packages/ui/src/icon-buttons.test.ts
git commit -m "A row's edit and delete are the bordered buttons the brand guide specifies"
```

---

### Task 8: Wiring both screens

**Files:**
- Modify: `packages/ui/src/screens/LedgerScreen.tsx` (gains a `Sheet`, a `TxForm`, and a form error state — it has none)
- Modify: `packages/ui/src/screens/AssetScreen.tsx:912-975` (its local `TransactionTable`)
- Test: `packages/ui/src/screens/edit-wiring.test.ts` (create)

**Interfaces:**
- Consumes: `onEdit` from Task 7; `getTransaction` / `updateTransaction` from Task 4; `txFieldsFrom` / `figurePatchFrom` from Task 5; `TxForm`'s `initial` / `original` from Task 6; `Sheet` from `packages/ui/src/Sheet.tsx`.
- Produces: tapping the pencil calls `getTransaction(id)`, opens the sheet seeded from it, and on Save calls `updateTransaction(id, patch)` then the screen's existing reload. A `RequestFailedError` is shown in the sheet and the sheet stays open.

- [ ] **Step 1: Write the failing tests.** Source-scanning, in the `icon-buttons.test.ts` idiom (no rendering; see Task 6). Assert of **both** `LedgerScreen.tsx` and `AssetScreen.tsx`: each passes `onEdit` to `TransactionRow`; each calls `getTransaction` before opening the sheet and `updateTransaction` on save; each follows a successful save with its reload; and each renders `TxForm` with `initial`. Assert `LedgerScreen.tsx` now imports `Sheet`. **Runtime behaviour is deliberately not covered here** — the controller hand-verifies it in a running app before the branch is offered, and that is recorded in the ledger as Ruling 7.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run packages/ui/src/screens/edit-wiring.test.ts`
Expected: FAIL.

- [ ] **Step 3: Wire both screens.** `LedgerScreen` gains the sheet, the form and the error state; `AssetScreen`'s `TransactionTable` grows an `onEdit` prop passed from the screen, beside the `onDelete` it already passes.

- [ ] **Step 4: Run the whole suite and the gates**

Run: `npx vitest run && npm run typecheck && npm run build && node scripts/lint-budget.mjs`
Expected: PASS, clean, and the lint count still 21.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/screens
git commit -m "The ledger and the asset page can correct a figure on a row"
```

---

## Self-review notes

**Spec coverage.** Every section maps to a task: the port read → 1; reconversion, merge, refusal, patch whitelist → 2; the wire → 3; the seam and `getTransaction` → 4; the seeding correction and the cash/dividend shapes → 5; the form's edit mode → 6; the affordance and the `BRAND.md` fix → 7; the ledger's missing sheet → 8.

**Two things the spec left to the builder and this plan decides**, because a reviewer would otherwise have nothing to check them against: `transactions.get` returns `null` rather than throwing (matching `portfolios.get`, which the contract already pins), and `updateTransaction` on the client returns `void` with the screens refetching.

**One thing it still leaves open:** how "fee included" is inferred from a stored row, if at all. `txFieldsFrom` may open with the box unticked and `amount = quantity × nativePrice`; the quantity and price alone fully describe the row, so this is a convenience, not a correctness question.

**Proportion.** Eight tasks for a design of 247 lines, with the arithmetic (Task 5) carrying the most test detail because it is where the first draft of the design was wrong.

---

## Amendment: Task 7 revised, Task 7b added, Task 8 revised (2026-12-05)

The owner moved the delete off the row and into the edit form, behind a
two-tap confirmation. See the design doc's "Superseded" section for the
reasoning and the exact behaviour. Task 7 shipped as originally written
(commit 4a7fb72) and is partly reversed here rather than rewritten in
history.

### Task 7b: The trash leaves the row, and becomes a confirmed delete in the form

**Files:**
- Modify: `packages/ui/src/TransactionRow.tsx` — remove the trash entirely;
  the `onDelete` prop goes with it. Keep the pencil exactly as Task 7 built it.
- Modify: `packages/ui/src/TxForm.tsx` — a destructive zone in edit mode only.
- Test: `packages/ui/src/icon-buttons.test.ts` (amend Task 7's assertions),
  `packages/ui/src/tx-edit-mode.test.ts` (the zone and its confirmation).

**Interfaces:**
- Produces: `TransactionRow` loses `onDelete`. `TxForm` gains
  `onDelete?: () => void | Promise<void>`, rendered only in edit mode.
- The zone: a rule, the heading "Delete this transaction", the line "This
  cannot be undone.", then a red Delete button. First tap → "Tap again to
  delete <quantity> <symbol>", reverting after 5s. **The second tap is
  inert for the first 400ms.** A rejection shows in the form's error line;
  the form stays open. The same `inFlight` ref discipline as `onSave`:
  armed synchronously, cleared in `finally`, so a double-submit cannot
  send two DELETEs.

### Task 8, revised

Screens pass `onEdit` to `TransactionRow` and **no longer pass `onDelete`**.
The delete moves to `TxForm`'s `onDelete`, wired to `client.deleteTransaction`
followed by the screen's existing reload and a sheet close. **The
`.catch(() => {})` in both `deleteTx` bodies is removed** — a failure is
surfaced in the sheet rather than swallowed.
