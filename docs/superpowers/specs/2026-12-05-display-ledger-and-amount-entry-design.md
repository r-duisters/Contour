# Transaction rows in the display currency, and an amount-first add form

2026-12-05. A small change in two halves, found from one report: a €2.500
Bitcoin buy showed a cost of **€2.661,76**.

## Intent, and the why

Two things, both reached from the same sheet.

**The bug.** `2.661,76` is `2.500` converted to dollars and given a euro sign.
`addTransaction` stores a trade in USD at the rate on the trade's date
(`services/transactions.ts` → `inUsd`), which is correct and deliberate.
`LedgerScreen` and `AssetScreen` then read their rows from
`client.getPortfolio(id)`, which is "storage in, storage out" — no conversion,
and it never looks at `nativePrice`. `TransactionRow` computes `qty * price`
and formats it with `money()`, which only *labels* with the display currency.
So a EUR-settled trade is rendered as its dollar figure wearing a `€`.

Reproduced to five significant figures: `0.06169212 × (39 924 × 1.0807) =
2 661,76`, against `0.06169212 × 39 924 = 2 462,99` and a true cost of
`2 499,95` with the €36,95 fee. The row figure excludes the fee by design
(`const value = qty * price`), which is why it is not near 2 500 either way.

It is wider than the row. `PriceChart`'s buy/sell markers come off the same
unconverted `txs` while the bars underneath them are in the display currency,
so trade arrows sit at the wrong height on the asset chart. The sub-line's
price and fee are wrong the same way. One fix covers all of it.

**The form.** Nobody buys "0.06169212 BTC". You spend €2.500 and the exchange
tells you what you got. The form only accepts quantity and unit price, so
recording a real trade means doing division by hand, and the figure that is
easiest to verify — what left the bank — is the one the form never sees.

**And it has to work with the phone offline.** The device build is the
primary one; a ledger that needs a network to show what a trade cost is not
finished.

## Goals

- A transaction row, its sub-line and its chart marker are in the display
  currency, struck at the rate on the day of the trade.
- Amount, quantity and unit price: fill in any two, the third is computed.
- A cost summary under the fields, before anything is saved.
- All of it works on an Android build with no network.

## Non-goals

- No new database columns. The amount is an input aid; what is stored is
  unchanged (`quantity`, `nativePrice`, `nativeFee`, `nativeCurrency`).
- Cash mode is untouched — one euro is worth one euro, and it has no price
  field to derive against.
- Not fixing `displayContext`'s offline `toDisplay` fallback of `1`. Half B
  below makes it nearly unreachable for the ledger; the rest is its own job.

## Anti-goals

- The preview must never disagree with what is stored. If it says
  `€2.499,95`, the row has to come out at `€2.499,95`. It is computed from the
  same resolved figures `toNewTx` returns, not from a second arithmetic.
- No rate lookup in the browser. `tx-fields.ts` already argues this: two
  screens that each converted would eventually disagree.
- No silent rounding of a typed figure. A derived field may round for display;
  the number stored is the one the arithmetic produced.

## Constraints

- `packages/core/src/boundary.test.ts` — no global `fetch` and no new `/api/`
  literal in `packages/ui`.
- `packages/data/src/client/contract-coverage.test.ts` — a new `DataClient`
  method fails the build until `client-contract.ts` has a case for it. The
  suite runs against `HttpClient`, the stub client and `LocalClient`, so the
  device build is held to the same answers as the server.
- `packages/data/src/layer.test.ts` — a service takes its outside world as
  arguments: no `prisma`, no `next/*`, no global `fetch`, no `@/lib/*`.
- `scripts/lint-budget.mjs` — the lint count may not rise above 21.

## Approaches

**A. A new `DataClient` method. ← chosen**
`getDisplayTransactions(portfolioId)` → `{ currency, transactions }`, over a
service that runs the stored rows through `toDisplayTxs` with `ledgerRates`.
The three screens swap `getPortfolio` for it. The conversion lands in one
place, on the portable side of the seam, and the contract suite proves the
device and the server agree. Costs a route, a contract case and a `LocalClient`
arm.

**B. Put converted transactions on the valuation response.**
No new method and no new round trip — every screen already fetches the
valuation. Rejected: the valuation is cached in `localStorage` by
`useCachedValuation`, and adding 400 transaction rows to a blob that exists to
stop the headline figures blinking is the wrong thing in the wrong cache. It
also conflates "what it is worth" with "what happened".

**C. Convert in the screens.**
Cheapest to write. Rejected outright: the screens have no dated rates, so they
would convert at a single current rate — which is precisely the floating
cost-basis bug `toDisplayTxs`'s header records as fixed, where thirty rows
moved their euro cost by €13.060 with no transaction behind it.

## Half A — the display-currency ledger

`packages/data/src/services/ledger.ts`, new:

```
displayTransactions(store, net, id) → { currency, transactions }
```

It reads the portfolio, resolves the display currency and `ledgerRates`, runs
the rows through `toDisplayTxs`, and returns them **newest first**, matching
what `getPortfolio` already documents. Cash rows are included — the ledger
lists them — and are left alone, as `toDisplayTxs` already does for a row whose
native currency is the display currency.

Not added to `transactions.ts`: that file's header says it is storage in,
storage out with `addTransaction` as the one exception that touches the
network. A second network-touching function would make the header false.

`DisplayTransactionDto` carries only what a row needs:
`{ id, symbol, assetType, side, quantity, price, fee, time, sourceSymbol }`,
with `price` and `fee` in `currency`. No `nativePrice` — a native figure on a
display row is an invitation to use it and get this bug back.

Transport: a `GET` on the existing `api/portfolios/[id]/transactions` route,
which is `POST`-only today. No new route group.

Screens: `LedgerScreen`, `AssetScreen` and `PortfolioScreen` stop calling
`getPortfolio`. Their local `LedgerTx`/`Tx` types are already structural
subsets of the new DTO, so they need no change beyond the call and the
`setDisplayCurrency` they already do.

`getPortfolio` keeps returning raw stored rows. Export, backup and the
contract's add-then-read round trip all need the figures as stored.

## Half B — the rates, offline

This is the actual offline blocker, and it is not the conversion.

`sources/fx.ts` already keeps every ECB rate it has ever fetched in a
persisted entry with a 30-day TTL, on the stated premise that a published rate
never changes. But `ledgerRates` asks for days up to `Date.now()`, so once the
held entry is more than an hour old `coversRates` fails, `refreshRates` runs,
the fetch throws, and `fetchEcbRates` **propagates the throw rather than
serving the nine years it is holding**. `ledgerRates` catches it and returns
null, and every row falls back to a single current rate that is itself `1`
when offline.

So: when the refresh fails and a held entry covers the left edge of the
request, `fetchEcbRates` returns that entry's slice instead of throwing. Stale
on failure is right here precisely because the data is immutable — the only
thing missing is the last few days, and the entry's own `until` already records
how far it reaches. Every other caller (`displayContextAt`, benchmarks, equity
conversion) gets the same improvement: a real historical rate beats `null`.

**Known limit, written down rather than hidden:** `rateOn`'s lookback is five
days. A trade made today, read offline on a device whose cached rates stop more
than five days ago, finds no rate and falls back to `toDisplay`. A trade settled
in the display currency is exact regardless — it takes the native branch and
needs no rate at all, which is the case that matters for a hand-typed EUR buy.

## Half C — amount, quantity, price

Three fields where there were two, plus a fee and a checkbox:

```
 ┌──────────┬──────────┬────────────┬────────┐
 │ Quantity │ Price    │ Amount     │ Fee    │
 │ 0.0616…  │ 39924    │ 2500       │ 36.95  │
 └──────────┴──────────┴────────────┴────────┘
 ☑ Amount includes the fee

   0,06169212 BTC at €39.924,00
   Trade value       €2.463,00
   Fee                 €36,95
   Total cost       €2.499,95
```

The summary's first line is "Trade value", not "Amount": the field above it is
already called Amount and holds a different number — what was typed, which may
include the fee — so one word for both would say the two were the same figure.

Any two of amount, quantity and price determine the third:

- quantity + price → `amount = quantity × price` (+ fee when not included)
- amount + price → `quantity = net ÷ price`
- amount + quantity → `price = net ÷ quantity`

where `net = feeIncluded ? amount − fee : amount`.

**Which one is derived** is the one you did not type most recently. The form
remembers the order the three were last edited and computes the oldest. Editing
a derived field makes it typed and frees the one before it. Derived fields are
visibly derived — dimmed, with the value in place rather than a placeholder —
so there is never a question which two are yours.

**The checkbox defaults to on.** "2500" was what left the bank, which is the
figure an exchange confirms and a statement shows, and it is what the report
that started this used.

**Where the arithmetic lives:** a pure `resolveTrade()` in
`packages/ui/src/tx-fields.ts`, beside `toNewTx`, which already owns the rule
that the figure typed is the figure stored. No React, no rates, fully testable,
and the preview and `toNewTx` read the same result — which is how the anti-goal
above is enforced rather than hoped for.

**Fee of a sell.** `annotateTransactions` nets a sale's fee out of what it
realised, so for a sell the summary says "Total proceeds" and subtracts. The
checkbox means the same thing either way: whether the amount already accounts
for the fee.

**Degenerate cases** are no-ops, not errors: a zero or empty price derives no
quantity, a zero quantity derives no price, and the summary is simply absent
until the three resolve. The Add button's existing "returns null, does nothing"
guard is unchanged.

## What is left to the builder

- Whether the three inputs stay on one wrapped row or get their own line on a
  phone. `BRAND.md` governs; the sheet is already `flex-wrap`.
- The exact dimming treatment of a derived field, within `BRAND.md`.
- Whether the summary animates in. Default: it does not.
