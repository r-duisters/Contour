# Previous figures while fresh ones load, and prices warmed under the lock

**Status:** awaiting approval. Decided with Roy on 2026-12-12.

## Intent, and why

Opening a holding and coming back to the portfolio blanks the profit-and-loss
figure on every row while they are re-fetched. Roy reported it from the device.
The totals beside those figures do *not* blank, which is what makes it feel
like a fault rather than a load: `useCachedValuation` keeps last night's
valuation on screen while its request runs, and the per-row changes were never
given the same treatment.

Two halves, both asked for:

1. **Draw the previous figures while the fresh ones load**, with a stated
   maximum age instead of today's all-or-nothing.
2. **Start fetching prices when the app launches**, under the lock, before the
   person has authenticated — so the portfolio is warm by the time it appears
   rather than spending a second filling in.

## Goals

- Coming back to the portfolio shows the figures it showed a moment ago, and
  replaces them when the real ones arrive.
- The maximum age is one named constant, in one place, with a test.
- A cold launch issues its price requests while the lock is still up.
- No figure is ever drawn against a window it does not belong to.

## Non-goals

- **No change to what any figure means.** Same requests, same arithmetic; only
  *when* a number is drawn changes.
- **The data layer's cache is not touched.** Approach B below is a separate
  piece, deliberately after this one.
- **No staleness marker in the UI.** At this maximum age a figure is not
  misleading, and a badge on every row would be louder than the blanking it
  replaces. Roy's call to accept this is recorded; the valuation's existing
  `at` note is unaffected.
- **No warming on the web build.** It has a server and no lock worth the
  trouble. The function is portable; only the device calls it.

## Anti-goals

Things that would make this a failure even if it worked:

- A stale figure that cannot be told from a fresh one *and* can be hours old.
- A warm that can delay the entrance, or throw into the launch path. It is
  fire-and-forget or it is not worth having.
- A cached figure drawn against the wrong range or the wrong portfolio. The
  blank this replaces is a *correct* answer to that hazard — `PortfolioScreen`
  clears the figures precisely so a stale one cannot be read against a window
  it was not computed for. Replacing a blank with a wrong number is worse than
  the bug.

## Constraints

- `packages/core` is pure: no React, no storage, no I/O. The policy lives
  there as a function; the storage lives in the hook, as `valuation-cache`
  and `useCachedValuation` already split it.
- Pricing a portfolio means naming it, so the warm cannot start before SQLite
  is open and the holdings are read. The DB open gates it and cannot overlap
  it.
- The warm names every held ticker **while the phone is still locked**. That is
  consistent with the direction in CLAUDE.md and with the background runner,
  which already does this every half hour with the app closed — but it is a
  stronger claim than "the app fetches prices when you open it", so it goes in
  `docs/security-review-2026-08-30.md`'s egress list as part of this work.

## Approaches

**A — screen-level cache, chosen.** A `useCachedChanges(portfolioId, range)`
hook mirroring `useCachedValuation`, over a pure `changes-cache` module in
`packages/core`. Keyed by portfolio *and* range, so the wrong-window hazard is
answered by the key rather than by blanking. A portable `warmPrices` in
`packages/data`, called from the device's `providers.tsx` the moment the store
is ready, issuing the same requests the screen will issue so that they land in
the data layer's existing cache.

Fixes the screen that was reported and nothing else: the asset page and
insights blank the same way and will keep doing so. Chosen for that reason —
it changes no shared machinery.

**B — stale reads in the data layer, deferred by Roy to a later piece.** Give
`cached()` a read that returns `{value, at}` regardless of expiry, and stop
bucketing the clock into the `chg:` and `daily:` keys so the TTL expires an
entry instead of the key changing out from under every caller at once. Every
screen would then have a previous value. It is the better engineering and it is
what "especially for the daily statistics" points at. It also touches the cache
every source uses, and the bucketed key is currently what forces a periodic
refresh — replacing that with TTL semantics is where a "prices stopped
updating" bug would come from. Deferred until A is measured, since warming may
make the other screens' blanking rare enough that the risk is not worth it.

**C — data layer only, rejected.** The screen draws whatever the cache hands
it. A generic cache cannot express a market-day rule, and a stale value
arriving without its age leaves the screen nothing to apply a maximum age with.

## How, as decided

- **`packages/core/src/changes-cache.ts`** — pure. `changesKey(portfolioId,
  range)`, `readCachedChanges`, `writeCachedChanges` over the same
  `KeyValueStore` shape `valuation-cache` uses, and the policy as its own
  function so it can be tested without a browser:

      usableChanges(at: number, now: number): boolean

- **The maximum age is 15 minutes** (`CHANGES_MAX_AGE_MS`). Not a new number:
  it is the horizon the data layer's own `chg:` key already uses. My call.

- **The day-boundary rule Roy chose is subsumed, and kept as a test.** He
  picked "nothing at `1d`, previous values elsewhere" to avoid a figure drawn
  against the wrong day. At a 15-minute ceiling nothing survives overnight at
  *any* range, so no `1d` special case is needed — the outcome he chose is
  reached by a stronger rule than the one he chose. A test asserts that the
  ceiling is short enough to make an overnight hit impossible, so raising it
  later fails loudly and forces the question back open rather than silently
  reintroducing the case he rejected.

- **One bounded imperfection, accepted and written down.** An equity's day
  change is measured against the previous *close*, which moves at the
  exchange's open. So for at most 15 minutes after an open, an equity row can
  show a change against the previous session's baseline. Per-exchange market
  calendars are something this app deliberately does not have, and the error is
  bounded by the overnight gap. Recorded here and in `carried-forward.md`
  rather than engineered around.

- **`PortfolioScreen`** stops clearing the figures before each fetch. On a
  change of portfolio or range it sets them to the cached map for that pair, or
  `{}` when there is none — so the only blank left is the honest one.

- **`warmPrices(client, portfolioId, range)`** in `packages/data`: calls
  `getValuation` and `getChanges`, swallows every error, returns nothing. The
  device takes the range from the stored key and the portfolio from
  `warmTarget` — the first one listed, which is what `PortfolioScreen`
  selects.

  *Corrected during implementation, 2026-12-12:* this said the device would
  read `KEYS.lastPortfolio`, "so it warms what will actually be asked for and
  does not guess". That was wrong, and the whole-branch review caught it. The
  portfolio screen opens `rows[0]` and never reads the remembered portfolio —
  only the ledger and asset screens do — so on an install with more than one
  portfolio the warm would have fetched a holding set the screen never asks
  for: a clean miss on a cache keyed by the exact symbol set, *and* a
  portfolio's tickers named before authentication for no benefit.

- **The test that proves the warm is worth having** runs `LocalClient` over
  `MemoryStore` + `FakeNet`: warm, then issue the screen's own two requests,
  and assert the second pass makes no further network calls. A warm that does
  not produce a cache hit is decoration.

## Left to the builder

- Whether `useCachedChanges` holds `at` in state the way `useCachedValuation`
  does. Nothing draws it today; if it costs nothing, keep it for B.
- Where exactly in `providers.tsx` the warm hangs off the ready transition, and
  whether it needs a guard against running twice under React's development
  double-effect.
- The shape of the `changes` map is the screen's, not the cache's: follow
  `useCachedValuation`'s generic-over-the-value approach rather than importing
  a service type into `packages/core`.
