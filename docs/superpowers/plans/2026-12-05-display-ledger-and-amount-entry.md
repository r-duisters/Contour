# Display-currency ledger and amount-first entry — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transaction rows, their sub-lines and their chart markers read in the display currency at the rate on the day of the trade, offline included; and the add sheet derives any one of amount/quantity/price from the other two with a cost summary before saving.

**Architecture:** A new portable service converts stored rows with `toDisplayTxs` + `ledgerRates`, reaching the screens through one new `DataClient` method served by a `GET` on the existing transactions route. The FX source stops discarding the immutable rates it already holds when its refresh fails, which is what makes the first part work with no network. The form's arithmetic is a pure function beside `toNewTx`, read by both the preview and the submit so they cannot disagree.

**Tech Stack:** TypeScript, Next.js App Router, React, Vitest, Zod, Prisma 6 (server) / `@capacitor-community/sqlite` (device).

**Spec:** `docs/superpowers/specs/2026-12-05-display-ledger-and-amount-entry-design.md`

## Global Constraints

- No new database columns, and no migration. What is stored is unchanged: `quantity`, `nativePrice`, `nativeFee`, `nativeCurrency`.
- No global `fetch` and no *new* `/api/` string literal in `packages/ui` — `packages/core/src/boundary.test.ts` fails the build.
- A service takes its outside world as arguments: no `prisma`, no `next/*`, no global `fetch`, no `@/lib/*` under `packages/data` — `packages/data/src/layer.test.ts`.
- A new `DataClient` method fails `packages/data/src/client/contract-coverage.test.ts` until `client-contract.ts` calls it. Interface, contract case, `HttpClient`, `LocalClient` and the route land in one commit.
- `npm run lint` must not exceed its budget of 21 errors (`scripts/lint-budget.mjs`).
- The contract fixture's display currency is **USD** (`FIXTURE.currency`), so a contract case proves shape, order and `NotFoundError` only. Conversion arithmetic is proved in the service's own unit test, where the currency and the rates are controlled.
- Copy follows `BRAND.md`: sentence case, no shouting, 11px floor on sub-text.

## Review Focus

Five conditions the spec implies that no task's happy path exercises. Each has its test placed in the task that owns the code.

1. **A cash row through the ledger service.** `assetType: "cash"`, `nativePrice: 1`, symbol is the currency. It must come back with its amount untouched — converting it would store a euro balance as a dollar one, which `inUsd` already refuses to do on the way in. → Task 2.
2. **`feeIncluded` with a fee larger than the amount.** `net` goes negative and would derive a negative price or quantity. Must resolve to nothing, not to a negative figure. → Task 5.
3. **Offline with rates that stop more than five days ago.** `rateOn`'s lookback is 5 days, so a trade made today finds no dated rate. A row whose native currency is the display currency must still be exact, because it never consults a rate. → Task 2.
4. **A sell's fee direction in the summary.** `annotateTransactions` nets a sale's fee out of what it realised, so the summary must subtract for a sell and add for a buy. → Task 5.
5. **All three fields edited in turn.** The derived field is the one not typed most recently; editing a derived field must free the oldest and never leave a field that cannot be edited or a value that updates itself forever. → Task 5.

---

### Task 1: The FX store serves what it holds when the refresh fails

**Files:**
- Modify: `packages/data/src/sources/fx.ts` (`fetchEcbRates`)
- Test: `packages/data/src/sources/fx.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `fetchEcbRates(net, base, quote, from, to): Promise<Map<number, number>>` — unchanged signature. New behaviour: resolves with the held slice when a refresh throws and the held entry covers `from`. Still rejects when nothing is held.

- [ ] **Step 1: Write the failing tests**

```ts
it("serves the rates it already holds when the refresh cannot reach the feed", async () => {
  const net = fakeNet({ [/* frankfurter range URL */]: { rates: { "2026-11-01": { USD: 1.08 } } } });
  await fetchEcbRates(net, "USD", "EUR", day("2026-11-01"), day("2026-11-02"));
  const offline = fakeNet({}, rejectWith(new NetError("unreachable")));
  const rates = await fetchEcbRates(offline, "USD", "EUR", day("2026-11-01"), Date.now());
  expect(rates.get(day("2026-11-01"))).toBe(1.08);
});

it("still rejects when it holds nothing to serve", async () => {
  const offline = fakeNet({}, rejectWith(new NetError("unreachable")));
  await expect(fetchEcbRates(offline, "USD", "EUR", day("2026-11-01"), Date.now())).rejects.toThrow();
});

it("still rejects when what it holds starts after the days asked for", async () => {
  // Covered on the right but not the left: serving this would silently answer
  // a 2019 question with 2026 rates.
});
```

Use the file's existing `beforeEach(() => invalidate())` and its existing fake-net helper; `rejectWith` comes from `packages/data/src/testing/fake-net.ts`.

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run packages/data/src/sources/fx.test.ts`
Expected: the first test FAILS with the transport error propagating; the other two PASS already.

- [ ] **Step 3: Make the refresh failure fall back to the held entry**

In `fetchEcbRates`'s retry loop, wrap `await pending` so a rejection is caught; on rejection, re-`peek` the entry and return `slice(held)` when `held.from <= from`, otherwise rethrow. Keep the loop's existing re-check of coverage on the success path — a concurrent refresh may still cover less than this caller needs.

Document why above it: a published ECB rate never changes, which is the premise the 30-day entry already rests on, so stale-on-failure costs only the last few days. That is the whole of the device's offline story for a converted ledger.

- [ ] **Step 4: Run the suite**

Run: `npx vitest run packages/data/src/sources/fx.test.ts packages/data/src/services/pricing.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/data/src/sources/fx.ts packages/data/src/sources/fx.test.ts
git commit -m "The rate store answers from what it holds when the feed is unreachable"
```

---

### Task 2: The ledger service

**Files:**
- Create: `packages/data/src/services/ledger.ts`
- Create: `packages/data/src/services/ledger.test.ts`

**Interfaces:**
- Consumes: `toDisplayTxs` (`@/core/display-tx`), `displayContext` and `ledgerRates` (`./pricing`), `getPortfolio` (`./portfolios`), `Store`, `Net`.
- Produces:

```ts
export type DisplayTransaction = {
  id: string;
  symbol: string;
  assetType: "crypto" | "equity" | "cash";
  side: "buy" | "sell" | "transfer_in" | "transfer_out" | "income";
  quantity: number;
  /** In `currency`. */
  price: number;
  /** In `currency`. */
  fee: number;
  time: number;
  sourceSymbol: string | null;
};

export type DisplayLedger = { currency: DisplayCurrency; transactions: DisplayTransaction[] };

export function displayTransactions(store: Store, net: Net, id: string): Promise<DisplayLedger>;
```

- [ ] **Step 1: Write the failing tests**

Build each case with `MemoryStore` + `FakeNet` from `packages/data/src/testing/`, seeding settings with `displayCurrency: "EUR"` and serving a Frankfurter range body for the dated rates.

```ts
it("keeps what a trade settled in the display currency actually cost", async () => {
  // The reported bug, to the cent. Stored as inUsd writes it: 39924 * 1.0807.
  // Display currency EUR, native currency EUR.
  const { transactions } = await displayTransactions(store, net, "p1");
  const [tx] = transactions;
  expect(tx.quantity * tx.price).toBeCloseTo(2462.996, 2);
  expect(tx.fee).toBeCloseTo(36.95, 2);
});

it("converts a dollar-settled trade at the rate on its own day", async () => {
  // Two rows, same price, bought on days whose rates differ. The older row
  // must not move when today's rate does — this is the whole reason
  // ledgerRates exists rather than a single current rate.
});

it("leaves a cash row's amount alone", async () => {
  // assetType "cash", symbol "EUR", quantity 120, nativePrice 1.
  expect(cashRow.quantity).toBe(120);
});

it("is exact for a trade in the display currency when no rate can be had", async () => {
  // FakeNet rejects every request. The native branch consults no rate.
  expect(tx.quantity * tx.price).toBeCloseTo(2462.996, 2);
});

it("answers newest first, as getPortfolio promises", async () => { /* … */ });

it("throws NotFoundError for a portfolio that does not exist", async () => { /* … */ });
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run packages/data/src/services/ledger.test.ts`
Expected: FAIL — `displayTransactions` is not defined.

- [ ] **Step 3: Implement `displayTransactions` in `packages/data/src/services/ledger.ts`**

Read the portfolio through `getPortfolio` (which is what raises `NotFoundError`), resolve `currency` and `toDisplay` through `displayContext`, fetch `ledgerRates` for **all** rows, run every row through `toDisplayTxs`, and return them sorted newest first. Carry `id`, `assetType` and `sourceSymbol` across from the stored rows — `toDisplayTxs` returns `Tx`, which has no `id`, so pair by index over the same array in the same order and do not re-filter.

A header comment should say why this is not in `transactions.ts`: that file's header states it is storage in, storage out with `addTransaction` as the one network exception, and a second network-touching function would make it false.

- [ ] **Step 4: Run the suite**

Run: `npx vitest run packages/data/src/services/ledger.test.ts packages/data/src/layer.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/data/src/services/ledger.ts packages/data/src/services/ledger.test.ts
git commit -m "A service that reads the ledger in the display currency"
```

---

### Task 3: `getDisplayTransactions` across the seam

**Files:**
- Modify: `packages/data/src/client/data-client.ts` (interface + `DisplayLedgerDto`)
- Modify: `packages/data/src/client/client-contract.ts` (fixture + case)
- Modify: `packages/data/src/client/http-client.ts`
- Modify: `apps/mobile/src/lib/local-client.ts`
- Create: `apps/web/src/app/api/portfolios/[id]/transactions/route.ts` — add `GET` to the existing file
- Test: the contract suite, run by `http-client.test.ts`, `stub-client.test.ts` and `apps/mobile/src/lib/local-client.test.ts`

**Interfaces:**
- Consumes: `displayTransactions` from Task 2.
- Produces: `getDisplayTransactions(portfolioId: string): Promise<DisplayLedgerDto>` on `DataClient`, where `DisplayLedgerDto` re-states `DisplayLedger`'s shape in client terms. Required, not optional — both platforms can answer it. Throws `NotFoundError` for an unknown portfolio.

- [ ] **Step 1: Write the failing contract case**

Add to `client-contract.ts`, under the transactions group:

```ts
it("reads the ledger in the display currency, newest first", async () => {
  const ledger = await makeClient().getDisplayTransactions(PORTFOLIO_ID);
  expect(ledger.currency).toBe(FIXTURE.currency);
  expect(ledger.transactions.map((t) => t.id)).toEqual([TRANSACTION_ID, "t-0"]);
  expect(ledger.transactions[0]!.price).toBe(40_000);
});

it("throws NotFoundError for a portfolio that does not exist", async () => {
  await expect(makeClient().getDisplayTransactions(MISSING_PORTFOLIO_ID)).rejects.toThrow(NotFoundError);
});
```

Add the `GET /api/portfolios/:id/transactions` body to the `FakeNet` seed in `http-client.test.ts`, built from `FIXTURE.transactions` so it cannot drift from the assertions. Note in a comment that `FIXTURE.currency` is USD, so this case pins shape and order and the conversion is proved in `ledger.test.ts`.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/data/src/client apps/mobile/src/lib/local-client.test.ts`
Expected: FAIL — `getDisplayTransactions` is not a function, and `contract-coverage.test.ts` passes only once the interface declares it.

- [ ] **Step 3: Declare it on `DataClient` and implement all three sides**

- `data-client.ts`: the method in the transactions group with its `@throws`, and `DisplayLedgerDto`. State in the doc comment that `price` and `fee` are in `currency` and that the DTO carries **no** `nativePrice` — a native figure on a display row is how the bug it fixes comes back.
- `http-client.ts`: `GET /api/portfolios/${id}/transactions`, unwrapping `{ ledger }`, with `subject: portfolio(id)` so a 404 becomes `NotFoundError`.
- `local-client.ts`: call `ledger.displayTransactions(store, net, id)` inside the existing `attempt(...)` wrapper.
- the route: a `GET` beside the existing `POST`, `NotFoundError` → 404 `{ error: "not found" }`, answering `{ ledger }`. Keep it a wrapper — parse, call, map, respond.

- [ ] **Step 4: Run every suite that holds the seam together**

Run: `npx vitest run packages/data/src apps/mobile/src/lib && npm run typecheck`
Expected: PASS, `contract-coverage.test.ts` included.

- [ ] **Step 5: Commit**

```bash
git add packages/data/src/client apps/mobile/src/lib/local-client.ts "apps/web/src/app/api/portfolios/[id]/transactions/route.ts"
git commit -m "A screen can ask for the ledger in the currency it is drawing in"
```

---

### Task 4: The three screens read the converted rows

**Files:**
- Modify: `packages/ui/src/screens/LedgerScreen.tsx:105,125`
- Modify: `packages/ui/src/screens/AssetScreen.tsx:217,267`
- Modify: `packages/ui/src/screens/PortfolioScreen.tsx:177`
- Test: `packages/ui/src/screens/ledger-currency.test.ts` (create)

**Interfaces:**
- Consumes: `getDisplayTransactions` from Task 3.
- Produces: nothing new.

- [ ] **Step 1: Write the failing test**

A test over the screens' source text, in the register `more-menu.test.ts` and `screen-boundary.test.ts` already use — the thing worth pinning is that no screen goes back to the raw rows for a figure it will format with `money()`:

```ts
it("draws no transaction figure from the stored rows", () => {
  // getPortfolio returns USD prices with no conversion. A screen that formats
  // one with money() prints a dollar figure wearing a euro sign, which is the
  // bug this replaced.
  for (const file of ["LedgerScreen.tsx", "AssetScreen.tsx", "PortfolioScreen.tsx"]) {
    expect(read(file)).not.toMatch(/getPortfolio\(/);
  }
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/ui/src/screens/ledger-currency.test.ts`
Expected: FAIL — all three still call `getPortfolio`.

- [ ] **Step 3: Swap the call in all three screens**

Each screen replaces `client.getPortfolio(id)` with `client.getDisplayTransactions(id)` and reads `.transactions`. All three read the detail for `transactions` and nothing else — not `name`, not `createdAt` — so none keeps a `getPortfolio` call.

`LedgerScreen` also takes its `setDisplayCurrency` from the ledger's `currency` where it currently takes it from the valuation, so the rows and the sign in front of them can never come from two different answers.

`PortfolioScreen` reads only `symbol` and `time`, and shows no price, so it needs none of this — it switches anyway to leave one path rather than two, and it costs no extra request: it already calls `getValuation` in the same `Promise.all`, and `cached()` collapses concurrent callers of a rate key onto one in-flight promise.

- [ ] **Step 4: Run the suites**

Run: `npx vitest run packages/ui packages/core/src/boundary.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/screens
git commit -m "A transaction row, its fee and its chart marker read in the display currency"
```

---

### Task 5: `resolveTrade` — any two of amount, quantity and price

**Files:**
- Modify: `packages/ui/src/tx-fields.ts`
- Test: `packages/ui/src/tx-fields.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces:

```ts
/** Which of the three a person typed, most recently last. */
export type TradeField = "quantity" | "price" | "amount";

export type TradeInput = {
  quantity: string;
  price: string;
  amount: string;
  fee: string;
  /** Whether `amount` already contains `fee`. */
  feeIncluded: boolean;
  /** Edit order, oldest first. The last two are kept; the first is derived. */
  typed: TradeField[];
};

export type ResolvedTrade = {
  quantity: number;
  price: number;
  /** What leaves the account for a buy; what arrives for a sell. */
  amount: number;
  fee: number;
  /** Which field this computed, so the form can show it as derived. */
  derived: TradeField;
  /** `quantity * price` — the cost before the fee. */
  net: number;
  /** For a buy `net + fee`; for a sell `net - fee`. */
  total: number;
};

export function resolveTrade(input: TradeInput, side: NewTx["side"]): ResolvedTrade | null;
```

- [ ] **Step 1: Write the failing tests**

```ts
it("derives the quantity from an amount that includes the fee", () => {
  const r = resolveTrade({ amount: "2500", price: "39924", quantity: "", fee: "36.95",
                           feeIncluded: true, typed: ["quantity", "price", "amount"] }, "buy")!;
  expect(r.quantity).toBeCloseTo(0.06169212, 8);
  expect(r.total).toBeCloseTo(2500, 2);
  expect(r.derived).toBe("quantity");
});

it("derives the unit price from an amount and a quantity", () => {
  const r = resolveTrade({ amount: "2500", quantity: "0.06169212", price: "", fee: "36.95",
                           feeIncluded: true, typed: ["price", "amount", "quantity"] }, "buy")!;
  expect(r.price).toBeCloseTo(39924, 0);
  expect(r.derived).toBe("price");
});

it("derives the amount from a quantity and a price", () => {
  // feeIncluded true, so the amount is net + fee.
  expect(r.amount).toBeCloseTo(2499.95, 2);
  expect(r.derived).toBe("amount");
});

it("adds the fee to the amount when the amount excludes it", () => {
  // Same quantity and price, feeIncluded false: net 2462.99619888, total
  // 2499.95, amount 2462.99619888. The amount is what was typed; the total is
  // what it cost.
});

it("subtracts a sell's fee from what it made", () => {
  // Review Focus 4. side "sell": total === net - fee.
});

it("resolves to nothing when the fee is larger than an amount that includes it", () => {
  // Review Focus 2. Otherwise this derives a negative quantity.
  expect(resolveTrade({ amount: "20", price: "39924", quantity: "", fee: "36.95",
                        feeIncluded: true, typed: ["quantity", "price", "amount"] }, "buy")).toBeNull();
});

it("resolves to nothing on a zero or empty divisor", () => {
  // price "0" deriving a quantity, quantity "0" deriving a price.
});

it("derives the field edited longest ago", () => {
  // Review Focus 5. The same three values under two different `typed` orders
  // derive two different fields, and `typed` always names all three.
});
```

Also extend `toNewTx` and its tests: it takes the resolved figures so the stored `quantity` and `nativePrice` are the ones the summary showed. Pin that directly — `toNewTx` and the preview agree by construction, which is the spec's anti-goal.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run packages/ui/src/tx-fields.test.ts`
Expected: FAIL — `resolveTrade` is not defined.

- [ ] **Step 3: Implement `resolveTrade` in `packages/ui/src/tx-fields.ts`**

Pure, no React, no rates. `net = feeIncluded ? amount - fee : amount` when amount is kept; the derived field is `typed[0]`. Return null rather than a figure whenever the arithmetic would produce a non-finite, zero or negative quantity, price or net.

Then rework `toNewTx` to resolve first and read `quantity` and `price` off the result, keeping `nativePrice`/`price` equal as its header requires and `nativeFee`/`fee` the typed fee.

- [ ] **Step 4: Run the suite**

Run: `npx vitest run packages/ui/src/tx-fields.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/tx-fields.ts packages/ui/src/tx-fields.test.ts
git commit -m "Amount, quantity and price: any two give the third"
```

---

### Task 6: The add sheet

**Files:**
- Modify: `packages/ui/src/TxForm.tsx`
- Test: `packages/ui/src/tx-form-summary.test.ts` (create)

**Interfaces:**
- Consumes: `resolveTrade`, `TradeField`, `ResolvedTrade` from Task 5.
- Produces: nothing new.

- [ ] **Step 1: Write the failing test**

The summary's wording and its agreement with what is submitted, as a pure function so it needs no DOM:

```ts
// Extracted from the component for the same reason alert-wording.ts was.
it("spells out the cost of the reported trade", () => {
  expect(summaryLines(resolved, "buy")).toEqual([
    { label: "Trade value", value: 2462.99619888 },
    { label: "Fee", value: 36.95 },
    { label: "Total cost", value: 2499.95 },
  ]);
});

it("calls it proceeds for a sell", () => { /* "Total proceeds" */ });
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run packages/ui/src/tx-form-summary.test.ts`
Expected: FAIL — `summaryLines` is not defined.

- [ ] **Step 3: Add the fields, the checkbox and the summary**

In `tx-fields.ts` (beside the arithmetic, which is what the test imports): `summaryLines(resolved: ResolvedTrade, asset: string, currency: string, side: NewTx["side"]): { label: string; value: number }[]`.

In `TxForm.tsx`:
- an `Amount` input and a `fee included` checkbox, trade mode only, defaulting to checked;
- `typed: TradeField[]` state, pushed on each edit and truncated to three, so `typed[0]` is the derived field;
- each of the three inputs shows its resolved value when it is the derived one, dimmed, and becomes typed when edited;
- the summary under the row, drawn only when `resolveTrade` returns non-null, using `money()`-free formatting in the field's own currency — the figure is in the quote currency the picker names, not the display currency, exactly as the existing `Use <price>` button's comment requires;
- `submit()` passes the same resolved figures to `toNewTx`.

Reset `amount` and `typed` alongside the existing resets after a successful add.

- [ ] **Step 4: Run the suites**

Run: `npx vitest run packages/ui && npm run typecheck && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/ui/src/TxForm.tsx packages/ui/src/tx-fields.ts packages/ui/src/tx-form-summary.test.ts
git commit -m "Type what you spent, and see what it cost before you add it"
```

---

### Task 7: Verify end to end, and record what changed

**Files:**
- Modify: `docs/carried-forward.md`
- Modify: `CLAUDE.md` (the `services/` and `api/` lines)

- [ ] **Step 1: Run everything**

Run: `npx vitest run && npm run typecheck && npm run build && node scripts/lint-budget.mjs`
Expected: PASS, lint count not above 21.

- [ ] **Step 2: Check the reported figures by hand**

The parity harness cannot catch a proportional shift, and this change moves a currency conversion — so check by hand, against the running app, that the Bitcoin row reads **€2.463,00** with a **€36,95** fee and a cost basis of **€2.499,95**, and that the asset chart's buy marker sits on the line rather than above it.

- [ ] **Step 3: Record it**

In `docs/carried-forward.md`, under the fixed entries: what the bug was, the figure it produced, that the chart markers shared it, and the five-day `rateOn` limit that remains offline. In `CLAUDE.md`, add `ledger` to the `services/` list and note the `GET` on the transactions route.

- [ ] **Step 4: Commit**

```bash
git add docs/carried-forward.md CLAUDE.md
git commit -m "What the display-currency bug was, and what is still owed offline"
```
