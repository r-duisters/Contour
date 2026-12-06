# Editing a transaction — design

**Status:** awaiting approval
**Date:** 2026-12-05
**Follows:** `2026-12-05-display-ledger-and-amount-entry-design.md`, whose form this reuses
**Builder-checked:** yes — this revision incorporates it; see Corrections

---

## Intent

A transaction you have already saved cannot be changed. The only way to fix a mistyped
figure is the trash icon and retyping the row from scratch.

The owner asked for this as "the feature to adjust previously added transactions", and when
asked what he actually wants to change, answered: **the fat-fingered one.** A figure typed
wrong. Not the date, not which asset it was.

## Why it is not just wiring up the PATCH that already exists

`PATCH /api/transactions/[id]` exists and `store.transactions.update` exists. Putting a form
in front of them would be quick and would be wrong.

`updateTransaction` (`services/transactions.ts:65`) is a pass-through. `addTransaction` is
not: it takes a `Net` and converts the typed figure to a USD `price` at the rate on the
trade's own date, and that USD figure is what every screen reads. A patch that writes
`nativePrice` and leaves `price` alone produces a row whose euro side and dollar side
disagree — the bug of 2026-12-05 rebuilt by hand, by the feature meant to correct mistakes.
**Editing must reconvert.**

The PATCH route has **no caller in app code today**, so there is no existing behaviour to
preserve and no parity baseline at risk.

## Goals

- Correct a mistyped **amount, quantity, price or fee** on a saved row, without retyping it.
- Reuse the add form, so a correction can be expressed as "I spent €2.500" and the rest follows.
- Work on the device with no server.
- Fail visibly rather than silently when it cannot be done correctly.

## Non-goals

- Changing the **date**, **symbol**, **side** or **quote currency**. Those describe a
  different transaction; delete-and-re-add already does it.
- **Delete.** It exists on both screens and is untouched (its *shape* changes — see Decisions).
- Undo, edit history, bulk edits.

## Anti-goals

- **Opening a row and saving it untouched must store exactly what was there.** A form that
  recomputed a figure on load would quietly alter transactions someone only meant to look at.
  The most expensive failure here: it corrupts data nobody has reason to re-check.
- **The stored row must never disagree with itself.** No half-converted rows, ever.
- **A correction must never destroy a figure it was not asked to change.** Specifically: a
  good stored `price` or `fee` must not be zeroed because a rate was unavailable.
- **An edit must not change what kind of thing a row is.** An equity must not become a coin;
  a dividend must not lose the security that paid it.

## Constraints

- **`DataClient` has no update method**, so the device cannot edit at all today. Adding one
  requires a case in `client-contract.ts` (`contract-coverage.test.ts` fails otherwise) and
  implementations in `HttpClient` and `LocalClient`.
- **The `Store` port has no `transactions.get(id)`** — only add/addMany/update/remove/
  removeMany/removeAllIn/countByPortfolio. The service needs the row's existing date,
  currency and asset type to convert correctly, and none of those are in the patch.
- **The display rows deliberately carry no native figures.** `DisplayTransactionDto` has no
  `nativeCurrency`, `nativePrice` or `nativeFee`, with a comment added on 2026-12-05 saying
  why: "A native figure sitting on a display row is an invitation to use it." That rule
  stands; this feature works around it rather than reversing it.
- **Offline is likely, not guaranteed.** `usdRateOn` tries Binance klines first (30-day TTL)
  and falls back to the ECB series for fiat (30-day TTL). Both are process-local `cached()`
  entries, persisted only where a `CacheStore` is attached — the device, not the server. A
  correction therefore usually works offline and sometimes cannot; the design makes that
  case visible instead of silent.
- A service takes its outside world as arguments: no `prisma`, no `next/*`, no global `fetch`.
- A form never converts. Nothing in `packages/ui` calls global `fetch` or adds an `/api/` literal.
- `BRAND.md` governs the affordance and the copy.

## Approaches

**A — reuse `TxForm`, opened pre-filled. Chosen.** A pencil opens the same sheet with the
row's values in it; the button says Save. The amount/quantity/price machinery comes for free.
*Chosen because* the form exists and is tested, and because a mistyped figure is often
exactly the case the amount field was built for.

**B — a separate "correct this figure" sheet.** Smaller surface. *Rejected because* it is a
second form that will drift, and the preview-matches-what-is-stored guarantee would have to
be rebuilt.

**C — delete-then-re-add.** Cheapest; reconversion free. *Rejected because* it is two writes
with no transaction around them on the device, and a half-failure loses the row. Losing a
transaction is the worst thing this application can do.

## Decisions

### Which rows are editable — **the owner's call**

**Every row: trades, cash deposits, dividends and transfers.** The owner chose this over
buys-and-sells-only, having been told it is roughly half again the work and carries two
specific risks, which are therefore requirements:

- The form's **cash mode** is a different shape — no price, no fee, no amount, no summary —
  and `toCashTx` recomputes `symbol` from the currency picker and forces
  `price: 0 / nativePrice: 1`. The edit path must drive that shape for a cash row, not the
  trade shape.
- A **dividend carries `sourceSymbol`**, naming the security that paid it. `toNewTx` sets
  `sourceSymbol: null`. The edit must preserve it. An income row that loses its attribution
  is silent data loss.

### What is editable within a row

| Row kind | Editable | Locked but shown |
|---|---|---|
| Buy / sell | amount, quantity, price, fee, fee-included | symbol, side, date, quote currency |
| Transfer in/out | quantity, price (cost basis) | symbol, side, date, quote currency |
| Cash deposit / withdrawal | quantity (the amount) | currency, side, date |
| Income (dividend, interest) | quantity (the amount) | currency, source security, date |

### Loading the row — the amount box is the derived slot

`TxForm` gains `initial?: TxFields`. **`typed` seeds to `["quantity", "price"]`** for a
buy or sell, which makes the amount the derived field: dimmed on open, showing
`quantity × price` (plus the fee when the row's figures imply it was included).

This is a **correction to the first draft of this design**, which said `typed` must start
empty. That was wrong in the way that matters most: `keptFields` returns null unless **two**
distinct fields have been typed, so from an empty start a person who edits only the amount
leaves `typed = ["amount"]`, the gate fails, and `toNewTx` takes the seeded quantity and
price literally — **silently saving the old row.** That is the owner's headline flow.

Seeding `["quantity", "price"]` makes it work: editing the amount alone derives quantity at
the stored price, which is what "actually I spent €2.500" means.

The first anti-goal is then held by two things rather than by the `typed` trick:

1. `resolveTrade` with `derived === "amount"` passes quantity and price through unchanged, so
   an untouched save stores the stored figures.
2. **Save is disabled until a figure differs from the loaded row.** Structural, not incidental.

**Rows that cannot go through the amount arithmetic** — `resolveTrade` refuses any row where
quantity, price, amount or net is not `> 0`, which includes a zero-price `transfer_in` share
grant — seed `typed` empty and do not offer the amount box. These use the literal path, where
quantity and price are taken as given.

### The service, and what happens when no rate can be had

`updateTransaction(store, net, id, patch)`.

1. Read the stored row (`transactions.get(id)`, added to the port).
2. **Merge the patch onto it** before converting. A patch missing `nativeCurrency` would
   otherwise short-circuit `inUsd` and write a new native figure beside a stale USD `price`;
   a patch missing `nativeFee` would zero the USD fee. Merging makes both impossible.
3. Convert at the rate on the row's **existing** date.
4. **If no rate can be had, refuse the edit** and throw, leaving the stored row untouched.
   The sheet shows the error.

Point 4 **deliberately diverges from `addTransaction`**, reversing this design's first draft,
which said "whatever `addTransaction` does here, this does". `inUsd` returns
`{ ...tx, price: 0, fee: 0 }` when `usdRateOn` gives nothing. For an *add* that is an
incomplete new row. For an *edit* it overwrites a correct stored price **and fee** with zero —
the signature of the August PATCH bug in `carried-forward.md:404-412` — and it tells the
person nothing, which the third anti-goal forbids. An edit that cannot be done correctly must
not be done at all.

A cash row is exempt from conversion, as `inUsd` already exempts it.

### The patch is a whitelist, never a whole `NewTx`

The screen builds the patch from named fields only — for a trade `quantity`, `nativePrice`,
`nativeFee`; for cash `quantity`. It never passes `toNewTx`'s whole output, because that
hardcodes `assetType: "crypto"` (`tx-fields.ts:244`) and `sourceSymbol: null`
(`tx-fields.ts:250`): patching an equity through it would rewrite it as a coin, which then
prices via Binance, and would wipe a dividend's attribution. The service rejects a patch
carrying `assetType`, `symbol`, `side`, `time` or `nativeCurrency`, so this cannot be
reintroduced by a future caller.

### The seam

- `DataClient.getTransaction(id)` — returns the stored row **with** native figures, for the
  form to load. A narrow, purpose-named read, chosen over widening `DisplayTransactionDto`
  (which would reverse the 2026-12-05 decision) or `TransactionDto` (which lacks `nativeFee`
  and `assetType`, and whose `serializeTx` omits both on the wire).
- `DataClient.updateTransaction(id, patch)` — returns `void`; the screens refetch through the
  reload each already has. One row, and it satisfies the third anti-goal: what is drawn after
  a save is what was stored, not an optimistic guess.
- `HttpClient` calls the existing PATCH; `TxPatch`'s Zod schema and `serializeTx` both need
  `nativeFee` and `assetType` added to carry these fields.
- `LocalClient` calls the service.
- A case in `client-contract.ts`, run against both implementations.
- A case in `store-contract.ts` for `transactions.get`, with `PrismaStore`, `SqliteStore` and
  `MemoryStore` implementations.

### The affordance — **the owner's call**

A pencil beside the trash, and **both become the bordered circle `BRAND.md:440-456`
specifies** (`iconButton()`, 36px in a list row). The shipped row has a bare 14px glyph in
`text-neutral-700`, which is the anti-pattern that file names as already removed once — "a
bare bin whose only signal that it destroyed anything was a hover state". `icon-buttons.test.ts`
passes it only because the row ships an `sr-only` word and the glyph takes no `size` prop.

The owner chose to fix both rather than add a second bare glyph. This touches a button that
already ships, slightly beyond the feature's scope, and is recorded here as his decision.
Hover-gating stays as it is: `md:`-gated, always visible on touch, per `BRAND.md:563`.

### The ledger needs a sheet it does not have

`TxForm` is mounted in exactly two places — `PortfolioScreen.tsx:465` and
`AssetScreen.tsx:427`. `LedgerScreen` has no `TxForm`, no `Sheet` and no form error state, so
"reuse the add sheet's container" is not available there. The ledger gains all three.

An edit sheet must **not** render the Trade/Cash mode `Segmented` picker, which `TxForm` shows
whenever `lockedSymbol` is absent — the row's kind is fixed. `TxForm` also clears every field
on submit and hardcodes the "Add" label and `Plus` icon; all three become add-mode-only.

## Corrections to the first draft

Recorded because each was wrong in a way a builder would have inherited:

1. "Once a person edits a field, the normal edit-order behaviour resumes" — **false.** Two
   distinct fields are required. The amount-only edit would have silently saved the old row.
2. "Whatever `addTransaction` does here, this does" — **withdrawn.** It zeroes the fee too,
   and silence is not acceptable for an edit.
3. "Matches `addTransaction`'s behaviour: storing `price: 0`" — **incomplete**; `fee: 0` as well.
4. "The rate lives in a 30-day store" — right about the TTL, wrong about the store, and the
   "works offline" claim was a likely case stated as a guarantee.
5. The reason given for choosing A over B did not hold on the empty-`typed` path, where
   `resolveTrade` is never called and **no summary is drawn at all**. Seeding
   `["quantity", "price"]` fixes that too: the edit sheet opens with a preview.
6. "A pencil following the same pattern" would have copied an affordance `BRAND.md` forbids.

## Open to the builder

- How "fee included" is inferred from a stored row, if it can be. If it cannot be inferred
  honestly, open with the box unticked and the amount equal to `quantity × nativePrice` — the
  quantity and price alone fully describe the row.
- Whether the edit sheet is a separate `Sheet` instance or the add sheet in another mode.
- Test placement, within the conventions of the files being changed.
- Whether `transactions.get` returns null or throws `NotFoundError` on an unknown id, matching
  whichever the neighbouring port methods already do.

## What this does not answer

The device holds a second, unsynced ledger. Editing the same row in both places produces two
different transactions with the same id and no way to reconcile them. That is the sync
question the project direction already names as open: not made worse by this feature, and not
addressed by it.

---

## Superseded: the delete moves off the row and into the form (2026-12-05, owner's call)

The design above put a pencil and a trash side by side on every transaction
row, both as `BRAND.md`'s bordered circle. Task 7 built exactly that, and its
own implementer flagged the consequence: the trash went from a faint
hand-drawn 14px glyph to a 36px red circle — a far easier target, sitting
next to the button a person actually means to press, under a thumb on a phone.

Then the thing that settled it. **Deleting a transaction has no confirmation
today, and never has.** `LedgerScreen.tsx:147` and `AssetScreen.tsx:285` both
read:

```ts
await client.deleteTransaction(id).catch(() => {});
await reload();
```

One tap destroys a row, and the failure is swallowed — so a delete that does
not happen looks exactly like one that did, until the reload disagrees. Making
that button bigger and red was making a one-mis-tap data-loss path easier to
hit.

**So:**

- `TransactionRow` keeps **only** the pencil. The trash is removed from the
  row entirely.
- Deleting happens inside the edit form, in a destructive zone below the
  fields, separated by a rule: a red **Delete** button under the heading
  "Delete this transaction" and the line "This cannot be undone."
- **Confirmation is two taps, no typing** (the owner's choice over typing the
  ticker or the word `delete`). The first tap turns the button into
  "Tap again to delete 0.0617 BTC" — naming the row, so the second tap is
  confirming *this* transaction and not merely confirming. It reverts after
  five seconds.
- **The second tap does not arm for 400ms.** This is my addition, not the
  owner's, and it exists because two taps in one place is precisely what a
  fat-fingered double-tap produces — the failure mode this whole feature was
  requested to fix. A double-tap now lands on an unarmed button and does
  nothing.
- **The swallowed error goes.** A failed delete is shown in the sheet, which
  stays open. `.catch(() => {})` was defensible when nothing could report a
  failure; the sheet can.

**What this costs.** Deleting a row now takes a pencil tap, a scroll, and two
taps, where it used to take one. That is the point. Deletes are rare and
irreversible; corrections are common. The old arrangement optimised the rare
irreversible one.

**What it rules out:** bulk deletion from the ledger. Nobody asked for it, and
a multi-select on a list of financial records is a larger design than this.
