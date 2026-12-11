# Making the device's prices arrive sooner — design

**Date:** 2026-12-11
**Size:** small change (three mechanical fixes, no new capability)

## Intent and the why

On the phone, Roy reported that "it takes a long time before the prices are
refreshed and before they show the + and - figures per stock/coin". Reading the
path confirmed it, and the cause is structure rather than any one slow request.

`valuation()` is a chain of serial round trips, not a fan-out:

1. `displayContext` — one FX request
2. `ledgerRates` — a second FX request, the ~9-year daily range (73.6 KB measured)
3. *then* the three price calls, in parallel
4. *then* `valueCash` → `currentCashRates`, a `for` loop with an `await` in it:
   one more serial request per cash currency

Nothing renders until all of it finishes. Measured wired from a desktop, the FX
preamble alone is ~400 ms and the whole chain ~1.2 s; at phone latency
(300-600 ms a leg through `CapacitorHttp`) it is 2-3.5 s.

Steps 1, 2 and 4 do not need to finish before the prices are *asked for*. The
FX rates only convert prices after they arrive, and the set of held symbols does
not depend on them.

## Goals

- Ask for everything the valuation needs at once, so the screen waits for the
  slowest request rather than the sum of all of them.
- One Binance day-stats request per refresh instead of two.
- Make the refresh gesture actually refetch prices.

## Non-goals

- **No change to any figure.** Same requests, same arithmetic, same rounding.
  Every existing valuation test must pass untouched.
- Not the 1d row-figure duplication (deriving each row's `1d` percentage from
  the valuation's own `dayChange` instead of a second `getChanges` trip). That
  changes what a row's percentage means at the default range and gets its own
  conversation.
- Not the `primed` gate in `PortfolioScreen`, for the same reason — its
  justification is server-side contention that does not exist on the device,
  but removing it is a behaviour change on both builds.
- Not device-side startup (DB open, the synchronous cache hydrate). Unmeasured;
  guessing at it here would be guessing.

## Anti-goals

- Caching anything volatile for longer to make the screen look faster.
- Dropping the privacy properties: `privateCoinPrices`, the whole-board request
  and the "tickers do leave the phone" accounting stay exactly as they are.

## Constraints

- `packages/data` services take their outside world as arguments; no new I/O
  anywhere else.
- `packages/ui` may not name a cache key or a host — the volatile-key list
  belongs with the sources that own those keys.
- Immutable history (klines, dated ECB ranges) must stay cached across a
  refresh. Only live figures are invalidated.

## Approaches considered

**A. Fan out the valuation, align the day-stats sets, invalidate on refresh.**
Chosen. Three independent, mechanical changes, each provable by a test that
fails on today's code. No interface changes outside `pricing.ts`'s exports.

**B. Per-pair caching for `fetchPricesSafe` / `fetchDailyStats`.** The real fix
for the duplicate — `binance.ts` already admits the weakness in a comment:
"two callers wanting overlapping sets miss each other entirely". Rejected *for
now*: it needs negative caching to keep request counts bounded, and negatives
must not be written when the network was refused (issue #23) or a blocked
network poisons 30 s of "absent" for every pair. Worth doing; not worth doing
in the same change as a latency fix. Approach A gets the same single request by
aligning the two symbol sets instead.

**C. Thread a `fresh` flag from the refresh gesture through `DataClient` and the
services into the sources.** The conceptually right model of "ask again, ignore
the cache", and far too large: every method signature on the seam changes to
fix one gesture.

## The how, as decided

### 1. The valuation asks for everything at once

`pricing.ts` gains two exports that `displayContext` is then composed from, so
its other six callers are untouched:

- `displaySettings(store)` — the local settings read (currency, provider, key,
  `privateCoinPrices`). No network.
- `displayRate(net, currency)` — `{ toDisplay, displayUsd }`, the spot lookup
  with the dated-series fallback.

`valuation()` then: read the portfolio and the settings (both local), derive the
held set from `computeHoldings(toUsdTxs(assetRows))`, and issue the display
rate, the ledger rates, the three price calls and the cash rates in **one
`Promise.all`**. The display conversion happens after, unchanged.

Deriving the held set from the USD rows is equivalent, not an approximation:
`toUsdTxs` and `toDisplayTxs` are both 1:1 maps preserving `symbol`, `side`,
`quantity` and `time`, and `computeHoldings`' quantity arithmetic reads only
quantities. Its final filter can only drop rows with `quantity <= 1e-12`, which
`held` (`quantity > 0`) excludes anyway.

`currentCashRates`' loop becomes a `Promise.all`: one leg for all currencies
instead of one each.

### 2. One day-stats request, and no cash in it

`valuation` asks `fetchCrypto24hAgo` for every crypto symbol the ledger
mentions rather than only the held ones, and `changes` drops cash symbols from
the set it asks for. The two then produce the identical sorted cache key, so the
second call is a cache hit. The extra symbols cost ~293 bytes each in one
already-batched request and no extra latency.

Dropping cash is also a correctness fix: `changes` was sending `EUR` through
`pricingPair` and asking Binance about `EURUSDT` as though a currency balance
had a 24-hour crypto return.

### 3. The refresh gesture invalidates the live figures

A new `invalidateLivePrices()` in `packages/data`, naming the volatile key
prefixes (`prices:`, `daily:`, `binance:ticker24h`, `quote1:`, `chg:`) and
deliberately not the durable ones (`klines`, the dated FX ranges, `usd-per:`,
`yahoo:session`). A source-scanning test asserts every `cached()` key in
`packages/data/src/sources` and `services` is either covered by a prefix or
listed as durable with a reason, so a new key cannot quietly escape the gesture.

Wired into `onRefresh` on all four screens that carry `PullToRefresh`
(portfolio, markets, insights, asset) — it is the same gesture meaning the same
thing, and fixing one would leave the others lying.

## What is left to the builder

- Whether `displayRate` returns the pair or the two values separately.
- Test shape for the concurrency proof: block the FX route on a deferred that
  the price route resolves, and assert the price request arrives — a valuation
  that still awaits FX first deadlocks and fails with that sentence.
