# Carried forward

> **An income row's amount is drawn with the display currency's symbol but not
converted.** Found by review 2026-12-12, verified, pre-existing and already
shipped in 0.4.0. `incomeBySource` (`packages/core/src/insights.ts`) sums
`t.quantity`, and `toDisplayTxs` (`display-tx.ts`) copies `quantity` through
untouched — correct for a share count, wrong for money. The sample portfolio
has a EUR 20 Shell dividend, so Insights → "What your holdings paid you" shows
it as "$20" for anyone whose display currency is dollars. The comment in
`insights.ts` claimed the opposite and has been corrected to describe the bug;
`ledger.ts` had it right all along.

**Why it is not a one-liner.** A cash row's `quantity` is denominated in its
own currency — `symbol` names it, `nativePrice` is 1 — so converting needs
*that* currency's rate on the row's date, not the USD→display rate
`toDisplayTxs` already computes for `price`. The likely shape is for
`toDisplayTxs` to convert `quantity` only for cash rows, using a rate looked
up from `symbol` rather than from USD, which means it needs a rate table it is
not currently given. `display-tx.ts` is where a EUR 2,500 purchase once read
EUR 2,661.76, so this wants a test with two non-USD currencies and a dated
rate before any edit.

**The figures in this document are illustrative.** It described a repair to a
> real ledger, and the amounts, quantities and ticker have been replaced with
> invented ones that preserve the arithmetic the argument depends on. The
> reasoning is unchanged; the numbers are not anybody's positions.

Work that is known about and not done. Written 2026-08-23, after Phases 1–3 of
the standalone-Android restructure landed.

**Why this file exists.** Each phase ran with a progress ledger that recorded
findings, deferrals and the decisions taken along the way, and each ledger was
deleted when its phase merged — the process treats git history as the record.
That is right for *what changed*, and wrong for *what was deliberately not
changed*. Phase 4's plan has to be written from the second list, so it needs to
survive somewhere other than a conversation.

This is an index first. Where something is already documented properly, the
entry points at it rather than restating it — a second copy of a rule is a copy
that drifts.

---

## Already documented, in the code that has to obey it

Do not restate these here. They live where the person who trips over them will
be standing.

| Gap | Where it is written |
|---|---|
| ~~`Net` cannot do Yahoo's cookie-and-crumb handshake~~ — resolved 2026-09-09, and not by the decided remedy: `NetResponse.header()` turned out to express it, `sources/asset-info.ts` performs it on every build, and `equity-info.ts` is deleted | spec §4.2, "Known gap", superseded note |
| `DataClient` has no export method: the filename lives in a `Content-Disposition` header `Net` does not expose, and a device has no anchor to click | `packages/data/src/client/data-client.ts`, "Export is deliberately absent" |
| Four `/api` URLs live in HTML attributes — `CoinIcon`'s `<img src>` and three export anchors. Each is allowlisted with what Phase 4 must supply | `packages/core/src/boundary.test.ts`, `ALLOWED_API_LITERALS` |
| Which endpoints are deliberately never converted, and why | `CLAUDE.md`, and the header comment in `settings/page.tsx` |
| Seven design-audit findings, all resolved | `docs/design-audit-2026-08-23.md` |
| A possible light mode, and what it would actually cost | GitHub issue #12 |
| Database encryption (M2) is deferred on purpose, and the next move is a Keystore key gated on user authentication — a cold-start problem, not a cipher problem, since SQLCipher is already in the APK | `docs/security-review-2026-08-30.md`, M2, "Reconsidered on 2026-09-18" |
| Anyone who installed the Android build before 2026-09-18 has a debug-signed APK that the signed one cannot upgrade over (issue #21). They must export, uninstall, reinstall — there is no migration that avoids it | same file, H2 |

The allowlist entries are the best of these: the guard fails if a fifth `/api`
literal appears, and each existing one carries a written reason, so the debt is
visible and cannot grow quietly.

---

## Bugs, verified 2026-08-23

### `mqttBrokerUrl` and `mqttTopicPrefix` cannot be set

Both are columns, both are on `Store.Settings`
(`packages/data/src/ports/store.ts:55-56`), and neither appears in the `PUT`
schema in `apps/web/src/app/api/settings/route.ts`. Read-only fields with no
writer. Either wire them up or drop them; MQTT is listed in `CLAUDE.md` as a
viable alternative to the Home Assistant webhook that was never implemented.

---

### Portfolio's first-run empty state flashes on a configured install

Found 12 December 2026 in the Play capture footage (`b7-currency`), not
reported from a device. Filed as issue #37.

Changing the display currency and returning to Portfolio draws, in order:
"Nothing here yet. Create a portfolio to start tracking…" on an install with
ten holdings, then the previous currency's figures, then the converted ones.
Off the recording's frame timestamps the empty state spans 7.089→7.174s — about
**85ms** — and the stale figures about 550ms after it.

The currency change is not the cause. `PortfolioScreen.tsx:642` guards that
block with `!selectedId && portfolios.length === 0`, and `portfolios` is
`useState([])` at line 103, so the condition holds in the gap between mount and
the list resolving. That gap is on every mount, cold start included, where it
lands inside the window `docs/android-launch.md` describes. The screen already
separates degraded data from absent data two branches above — the amber "Could
not work out what this portfolio is worth" — and this branch never got the same
treatment.

85ms is brief, and its length is a function of how fast the store answers: a
cold start, a slower phone or a larger database all stretch it. "Your portfolio
is gone" is a bad thing to say by accident.

The test: a screen that has not yet resolved its list renders neither the
first-run empty state nor a holdings table; the same screen, resolved with zero
portfolios, does.

## Designed, not built

**Equity alerts.** `docs/superpowers/specs/2026-08-24-asset-actions-design.md`
§5 is implemented — see Resolved below. §6 — cash and income — is built; see Resolved below.

**Two corrections to §6**, found while planning it, recorded so the next reader
does not re-derive them:

1. §6 counts 34 branch sites across eight files and calls that "the largest
   single risk". It is really **twelve**, and `asset-info.ts` has **none** — its
   apparent hit is Yahoo's analyst-recommendation keys (`"buy"`, `"sell"`,
   `"hold"`), the same words in a different vocabulary.
2. **Every service already filters cash out** before reaching `tradeStats`,
   `flowsByYear`, `flowsByBar` or `computeHoldings`. So no screen could show a
   wrong figure on the day `income` landed — and a test that only exercises the
   services would pass whether or not the pure functions were right. That is why
   `income.test.ts` calls them directly.

---

## Untested on a device

### #33's offline valuation is verified; its other two symptoms are not

Checked 12 December 2026 on Roy's Samsung, build 498009, against his own
euro-denominated portfolio. Airplane mode, force-stop, relaunch: **the
portfolio reads the old prices and does not collapse to the cash sum.** The
valuation layer falls back to the last known quote.

Record the procedure, because the obvious one gives a false negative:
`PERSIST_VERSION` went 2 to 3 (`packages/core/src/cache.ts:116`), so the cache
is empty on the first launch after an upgrade. Going offline straight after
installing shows nothing, correctly, and looks exactly like the bug. Warm the
cache with one online launch first.

Still unconfirmed on hardware, and both are in frame in every offline shot the
capture will produce:

- whether display names still degrade to `AAPL — AAPL` offline, which is in
  #33's own title;
- whether anything says the values are old. `StaleNote` renders
  `text-neutral-500`, not the `text-amber-500` the adjacent degraded-data line
  uses, and its copy says "Showing values from … while refreshing…", which is
  true mid-fetch and false in airplane mode. It also prints the time to the
  second.


The Android back button was fixed by registering an `OnBackPressedCallback` in
`MainActivity` — Capacitor 8 ships no back handling and `@capacitor/app` is not
installed, so the system default applied and back finished the activity from
any screen. The Java compiles and the WebView history it walks was verified in
a desktop browser, where client-side routes do accumulate entries and `back()`
moves through them.

**Nobody has pressed the button.** There is no emulator or device in the
development environment, so the one thing that would confirm the fix — a back
press on a phone — has not happened. Worth ten seconds the next time the APK
is installed.

The standalone APK built on 2026-08-28 is that moment: it is the first build
that is worth installing for reasons other than testing this, and it carries
the same `MainActivity`. Alongside it, three things only a handset can settle:
that the app opens and runs in aeroplane mode with prices absent rather than
zero; that an alert fires within a second of the app opening (Task 11); and
that a rule left overnight, face-down and off-charge, either arrives or shows
its silence on the last-checked line (Task 12).

**Settled, and it was the bad case: edge-to-edge on Android 7-14 needs a
guarded window opt-in.** Raised by the whole-branch review 2026-12-12 as
unverified, measured the same day on an Android 14 emulator, fixed.
`getInsets(Type.systemBars())` returns **128/63px while the window still fits
system windows**, and `android.R.id.content` is already 2400-128-63 tall — both
at once. Capacitor's `shouldPassthroughInsets` carries no SDK guard, so on API
24-34 with a current WebView the page was handed insets for bars it was already
clear of: ~73 CSS px of empty ground, every shell that much short, and the
launch step made *worse* than the one the change removes, because the lock's
`50vh` is half a viewport that no longer reaches the top of the screen.

`MainActivity.optInToEdgeToEdgeWhereAndroidWillNot()` opts the window in when
`SDK_INT < 35` **and** the WebView major is at least 140. Both guards are load
bearing and `edge-to-edge.test.ts` pins both: without the version check,
content goes under the status bar on an older WebView (Capacitor's legacy
branch pads nothing below API 35 and injects zeroes); without the SDK check it
is redundant. The WebView floor duplicates Capacitor's private constant, which
is a coupling worth knowing about — if upstream moves it, the symptom is the
double count above.

**What is still unproven:** the passthrough half. WebView 113 on the API 34
emulator takes the legacy branch, and the fix was verified there only
negatively — the guard does not fire and `CapacitorWebView` is still
`0,0-1080,2209`, i.e. today's behaviour is unregressed. Confirming the fixed
path needs a device with WebView >= 140 below API 35, which no image here
provides. Roy's Samsung is API 35+, where Android enforces it anyway.

**The emulator's WebView is too old to test edge-to-edge.** Found 2026-12-12
while fixing the launch step. AVD `contour` (`android-36/google_apis`) ships
**WebView 133**, and Capacitor's safe-area passthrough needs 140 — so it always
runs the legacy inset path and cannot exercise the fixed one. The image has no
Play Store, so WebView cannot be updated in place; a `google_apis_playstore`
image is the obvious next move if edge-to-edge needs changing again.

Its database is also **empty**, so the app opens on the setup wizard, which
renders no `<main>` — there is no page shell to measure until a portfolio
exists. Seeding one would make the emulator useful for per-screen layout
checks. Two things that look like app faults on it and are not: navigating by
`location.href` over CDP is a full document load, which trips the duplicate
native SQLite connection `providers.tsx` already documents and recovers from;
and `readdir`/`stat` errors for the icon cache and backup file are the normal
first-run state. `docs/android-launch.md` records this under "Measuring it on
the emulator".

~~The splash-icon sizing rule was measured on one phone.~~ **Settled
2026-08-30**: an Android 16 emulator at the same 1080×2340 and 480dpi — AOSP
rather than One UI — draws the disc at 336 device pixels, exactly 112.0dp, and
exactly centred. The rule in `docs/android-launch.md` is Android's rather than
Samsung's.

---

## No longer blocked on the Yahoo crumb

- ~~Yahoo's cookie-and-crumb gap blocks the equity half of
  `/api/asset/[symbol]` and every ETF screener.~~ **The gap closed 2026-09-09**
  — see the superseded note under spec §4.2's "Known gap". The equity half now
  goes through the service on every build, with the full four-module profile
  the web server used to keep to itself, and `apps/web/src/lib/equity-info.ts`
  is deleted.

  **ETFs on Markets remain undone, but unblocked**: the screeners answer 401
  without a crumb, and `yahooSession` in `sources/asset-info.ts` can now
  supply one. What is left is passing it to the screener URL and adding the
  third `MarketCategory` — a small task, deliberately split off rather than
  ridden along on the interface change.

---

## Performance, for Phase 4 rather than now

**Insights issues many requests per paint.** Seven `client.*` call sites, which
a Phase 3 task measured at 13 requests on first paint and 12 more per benchmark
change, sequenced in pairs.

This gets *worse* on a device, not better: `LocalClient` makes the series half
free because that data is local, and leaves the benchmark half on the network.
Half the screen will be instant and half will wait on a mobile connection.

**Still unmeasured on hardware.** The APK now exists, so this is measurable
rather than predicted, and the measurement is the next step — not a fix.

**The portfolio screen's latency, partly fixed on 2026-12-11.** Roy reported
that prices and the per-row +/- figures took seconds to appear on the phone.
Three causes were structural and are fixed (PR #26): `valuation` ran five
network legs in sequence where two would do, the valuation and `changes` each
fetched the same rolling-24h window under different cache keys, and the
pull-to-refresh gesture cleared no cache so it could not refresh anything.
Measured 1509 ms to 604 ms for the valuation at 300 ms a leg, and 2112 ms to
906 ms including the row figures.

Four were deliberately left, and
`docs/superpowers/specs/2026-12-11-android-price-latency-design.md` carries the
reasoning for each rather than repeating it here:

| Left undone | Why it was left |
|---|---|
| The row figures at `1d` are a second request for data the valuation already holds (`dayChange`, and `prevClose` for shares) | Changes what a row's percentage means at the default range |
| `PortfolioScreen`'s `primed` gate serialises the chart and the row figures behind the valuation | Its justification is single-threaded server contention, which does not exist on the device — but removing it changes both builds |
| `fetchPricesSafe` / `fetchDailyStats` cache by the exact set asked for, so any two overlapping callers share nothing | The per-pair fix needs negative caching, and a negative must not be written when the network was refused (issue #23) or a blocked network poisons 30 s of "absent" for every pair |
| Device startup: the database open and the synchronous cache hydrate both gate the splash | Unmeasured on hardware. The entry above applies — measure before fixing |

**A missing exchange rate is silent, and should not be (2026-12-12).** The
two mechanical halves are fixed; the honesty is not.

Roy's display currency is EUR and his portfolio showed dollars. The ledger was
correct — the deposit and the Shell sale both recorded euros — and so was the
setting. `displayRate` had simply come back with no rate, which leaves every
figure in USD and relabels the page, by design and with the reasoning written
down. What was wrong: the failed lookup was cached as though it were an answer
for a full hour and persisted to `localStorage`, so one unreachable moment at
launch outlived the process; and cash, which bypasses that rate when it is
already in the display currency, stayed in euros while the holdings were
dollars, so the total added the two together under a dollar label.

**What is still open is that nothing says so.** The app has the machinery —
`priceFailure` for a refused price host, `StaleNote` for a figure that is not
current — and a portfolio silently redenominated into another currency is a
larger misstatement than either. A person reading dollars where they chose
euros has no way to tell that from the market having moved, and the only cue
today is the thousands separator. It wants a line under the total naming what
could not be fetched, and it is a design question rather than a bug: Roy's
call, asked 2026-12-12.

From the same investigation, and **half fixed (2026-12-12)**: a manually
entered equity's currency was guessed from its ticker suffix and could not be
corrected. The add form now guesses and lets the guess be adjusted — Roy's
decision — and the suffix map covers every exchange whose currency the app can
display, where it used to know 17 and read Helsinki, Dublin and Athens as
dollars.

**What is still open is repairing a row already stored that way.** The edit
form keeps the currency read-only, and deliberately: `TxFigurePatch` carries
exactly three numeric figures and `checkPatch` throws on any other key, with
the reasoning written down in `transactions.ts`. Letting an edit change the
currency means widening that type, its guard, the web route's Zod schema and
the client contract — `updateTransaction` already reconverts from the row's own
date and already refuses when no rate is available, so the service half is
there. Until then a row whose currency is wrong has to be deleted and
re-entered, and its cost basis is out by the exchange rate meanwhile.

**The chart omits a holding it has no history for, and says nothing
(2026-12-12).** One half is fixed, one half is open.

Roy reported a total of 250,600 under a chart whose whole band sat at
141,001-142,001 — about 44% of the portfolio missing from the line. The cause
is general: `portfolioValueSeries` adds nothing for a symbol it has no close
for (`if (px !== undefined)`), so a holding whose history does not arrive is
valued at zero at every point while the total above, priced from quotes, still
counts it. There are three ways in.

- **Fixed: an exchange that has not opened today.** At an intraday range the
  equity call is `history(symbol, "1d", <intraday interval>)`, and a shut
  market answers with no bars. The seeding that exists for exactly this seeded
  from `bars[0]`, so an empty array had nothing to seed from. Overnight in
  Europe, with coins trading around the clock, the line was the crypto alone.
  Now seeded flat at the last close from `fetchEquityPricesUsd` — the same
  function `valuation` prices the total with, so the two agree by construction.
- **Open: a provider with no `history` method at all.** `TwelveDataSource` and
  `AlphaVantageSource` implement `quotes` and not `history`, and `series` asks
  `source.history ? … : []`. On those providers *every* share and ETF is
  absent from the line at *every* range, permanently. Reproduced in a test
  (since removed rather than committed red): one coin at 100 plus ten shares
  at 200 draws a line ending at 100 against a total of 2,100. The intraday fix
  does not answer this one and should not — flat-lining a year at today's
  price would be inventing history. Either give the two providers a real
  `history` (both have time-series endpoints), or fall back to Yahoo's, which
  needs no key.
- **Open: a request that simply fails.** `Promise.allSettled` drops a rejected
  per-symbol history, and a non-USD listing whose ECB rate fetch fails has
  every row mapped to null by `rateOn`. Both end as a silently shorter line.

**What the open halves share is the silence**, and that is the part worth
building: when a held symbol contributed no history, the series should say so
and the screen should name it under the chart, the way a holding with no price
already reports `price: null` and says so in its row. Roy's preference,
2026-12-12: draw the line with a note naming what is missing, rather than
refusing to draw it — a short line still shows the shape of what is there,
provided it is not pretending to be the whole thing.

**The row figures and the launch warm are done (2026-12-12).** Roy reported
both from the device: coming back from an asset page blanked every row's
profit-and-loss figure, and the portfolio spent its first second filling in.
Built as approach A of
`docs/superpowers/specs/2026-12-12-price-cache-and-warm-design.md` —
`changes-cache.ts` plus `useCachedChanges`, keyed by portfolio *and* range with
a 15-minute ceiling, and `warmPrices`, which the device fires when SQLite opens
and therefore while the lock is still up. The new egress timing is in
`docs/security-review-2026-08-30.md` under M1.

One bounded imperfection was accepted rather than engineered around: an
equity's day change is measured against the previous close, which moves at the
exchange's open, so for up to 15 minutes after an open a remembered row can
show a change against the previous session's baseline. Per-exchange market
calendars are something this app deliberately does not have, and the error is
bounded by the overnight gap.

**Still open: approach B, the data layer's own stale reads.** The deferred half
of that design, and the one Roy asked to keep in view rather than lose. What A
did not touch:

- ~~`cached()` is binary — fresh or absent. `peek` respects expiry too, so
  nothing in the data layer can serve a *stale but usable* value. The piece is
  a read that returns `{value, at}` regardless of expiry, and lets the caller
  judge the age the way the screen now does.~~ **Done** (issue #33, `0110dd8`):
  `stale(key, maxAgeMs)` returns `{value, at}`, each entry carries its write
  time, and `STALE_WINDOW_MS` is seven days. `cached()` is untouched and still
  refuses anything past its TTL, so nothing is served silently.

  This entry was right about the shape and missed the harder half:
  `attachCacheStore` **discarded every expired entry on hydrate**, on the
  argument that "a cache that resurrects yesterday's prices would be worse
  than an empty one". With a 30-second price TTL that is every relaunch, so
  the stale read alone would have found nothing to read — the prices were
  already gone before any caller could ask. Anyone doing the `chg:`/`daily:`
  half below should expect the same: the retention policy and the read policy
  are two decisions, and only the read one is obvious from the call sites.
- `chg:` and `daily:` bucket the clock into the cache **key**
  (`chg:${symbol}:${range}:${Math.floor(Date.now() / 900_000)}`, and 300_000
  for the day stats). A bucketed key is a cliff rather than a max age: when the
  bucket flips there is no entry at all, for every caller at once. De-bucketing
  them and letting the TTL expire an entry is the other half.
- The payoff is the screens A left alone — the asset page, insights and markets
  blank the same way the portfolio used to, because the fix A shipped is a
  screen-level cache rather than a shared one.
- The risk, and the reason it was deferred: the bucketed key is currently what
  *forces* a periodic refresh. Replacing that with TTL semantics is where a
  "prices stopped updating" bug would come from, in the cache every source
  uses. Measure A on the device first — warming may make the other screens'
  blanking rare enough that this is not worth its risk.

Whatever is decided, the day-boundary policy cannot move down there: a generic
cache cannot know about market days, so the age rule stays with the screen.

**`cached()` is no longer a Phase 4 risk.** It was an unbounded `Map` with
time-bucketed keys and no eviction, which was fine on a server that restarts
and would have grown for as long as the app stayed installed. It now holds a
thousand entries and evicts by expiry; `cache.test.ts` pins the bound.

---

## Deferred review findings

Reconstructed from commit messages and code comments; the ledgers that held the
full list are gone, so **treat this as incomplete**. Nothing here blocked a
merge.

- **`packages/ui` still calls global `fetch` in three components** —
  `PortfolioManager`, `SymbolPicker`, `AssetInfoPanel` were converted, but the
  portability guard covers `packages/core` and `packages/data` only for the
  fetch rule. Named in `boundary.test.ts`.
- **`scripts/` is unlinted.** It is not a workspace, so the lint loop misses it.
- **21 pre-existing lint errors** — 7 `react-hooks/set-state-in-effect` in
  `packages/ui`, 14 in `apps/web`. All predate Phase 1 and were deliberately
  left; `npm run lint` therefore exits non-zero by design.
- **`cached()` never evicts.** `packages/core/src/cache.ts` is an unbounded
  `Map` with time-bucketed keys, so a long-lived process accumulates entries
  indefinitely. Harmless on a server that restarts; a device process lives for
  weeks.
- **Four different "record missing" behaviours** survive across the services,
  each faithful to the route it replaced. `DataClient` normalises them at its
  own boundary, but the services below still disagree.
- **The lint loop hardcodes three workspace names**, so `apps/mobile` will be
  skipped silently when it lands.
- **`/api/setup` reads and writes the settings row through Prisma directly.**
  Deliberate — see the ruling in the route — but it is the one converted-era
  route that still bypasses the port.

---

## Decisions that need a person

From `docs/strategy/2026-08-22-delta-exit.md` §10. The first blocks the rest.

1. ~~**There is no `LICENSE` file.**~~ Resolved 2026-08-28: AGPL-3.0-or-later,
   with `NOTICE` carrying the copyright line and the exceptions. Section 13 is
   why AGPL rather than GPL — a modified version run as a service owes its
   users the source.

   ~~**It left one thing behind.**~~ **Resolved 2026-08-30, and it was never
   real.** NOTICE said `samples/risk-metric.pine` was Oakley Wood's work and
   the port derived from it. It is not, and the error blocked publishing this
   repository for months.

   His "Risk Metric" is a twenty-line *indicator*: one sub-metric,
   `(close − 1460d SMA) / 1460d stdev`, normalised by `−35.64·ln(t) + 1008.1`,
   against four flat lines. The file here is a *strategy* with three
   sub-metrics, different coefficients (`−38.12·ln(t) + 1078.5` for the one
   that corresponds), latched entries, tiered exits, sizing and a trading
   window. Only the idea behind metric 1 is his.

   The mistake was reading a bare `// Oakley Wood` header — naming the lineage
   — as naming the author. Both files were rewritten to say what is actually
   true; NOTICE now records the lineage as an acknowledgement rather than a
   disclaimer. **The repository can go public in full.** #41 is the only thing
   still in the way.
1b. **The purged backup is still retrievable, and GC will not fix it.** The
   history rewrite held — `main` is clean — but the blob is reachable from
   `refs/pull/25|35|37/head`, which GitHub keeps permanently. Verified 2026-08-29
   by fetching a pull ref into a fresh clone and getting all 150,272 bytes.
   A support request must name those refs; a plain garbage collection correctly
   changes nothing. Details and the text to send are in #41. **Settle before the
   repository goes public, not after.**
2. Support policy — stated on day one, not after the first complaint.
3. ~~Whether the public app keeps the name Contour.~~ Resolved 2026-08-29: it
   keeps the name.
4. **Public repository, or public builds only — and if a repository, which
   one.** Explored 2026-08-29; `scripts/offline-tree.mjs` computes the answer
   from the real import graph rather than from directory names.

   The offline app is a strict subset: 135 source files, 780 KB, reaching
   **no** indicator, PineScript or backtest file. So an offline-only repository
   sheds decision 1's licence question entirely — the port is simply not in it.
   The script exits non-zero if that ever stops being true.

   **But a second repository is not a second working copy.** Seven guards
   compare the two builds against each other, and each would lose half its
   input in a split: `more-menu.test.ts` (every web destination considered for
   the device, or a written reason), `contract-coverage.test.ts` and
   `local-client.test.ts` (one interface, two implementations),
   `store-contract.ts` (`MemoryStore` and `PrismaStore`), and
   `shared-units.test.ts`, `icon-buttons.test.ts` and `links.test.ts`, which
   all scan both apps. `client-contract.ts` says the point itself: a contract
   that only ever runs against one implementation proves that implementation
   agrees with itself.

   So: **one source of truth, and a derived public repository** — generated
   from this one and never edited in place. CI runs the cross-app guards here,
   before the export; the public repo is an output, the way the APK is. A
   hand-maintained fork is the option that looks cheapest and is the one that
   drifts.
5. Whether the mobile build ever gets the strategy tools. Recommendation on
   record: no. Reinforced by 4: they are the licence question, and the offline
   build already reaches none of them.

---

## Resolved since the ledgers were written

Kept so a reader of an old note does not chase them.

- **The ledger drew dollars wearing a euro sign** (2026-12-05). A €2.500 Bitcoin
  purchase read **€2.661,76** as its total cost. The ledger, the asset page and
  the portfolio's transaction table all read `getPortfolio`'s rows, which are
  stored in USD, and `money()` only *labels* a figure with the display
  currency's symbol — it has never converted one. The asset chart's buy and
  sell markers shared the error, and worse for being quiet: the price bars
  under them were already converted, so a marker sat visibly off the line it
  was meant to mark. Fixed by `getDisplayTransactions` on `DataClient`, over
  `services/ledger.ts`, which converts each row at the rate on *its own* date;
  the three screens stopped calling `getPortfolio` for rows. `getPortfolio`
  still returns rows as stored, which export, backup and round trips need, and
  must not be drawn as money. Verified in a running app against a throwaway
  database: a row typed the old way (quantity 0.06169212, price 39924, fee
  36.95) reads €2.463,00 with a €36,95 fee and a cost basis of €2.499,95, and
  what the add form's summary promised is what the stored row read back.

  Two things a reader should not mistake for faults. **A cash deposit used to
  render "—"** where it now shows its amount: a form-made cash row stores
  `price: 0` and `TransactionRow` guards `value > 0`, but under a display
  currency matching the row's own it now takes the native branch and gets
  `price: 1`. Accepted as an improvement. And **two rows for one purchase can
  differ by a few cents** without either being wrong — the add form takes any
  two of amount, quantity and price and derives the third, and the owner's
  three figures (2500 spent, 0.06169212 received, 36.95 fee, "a price of
  39924") do not agree with each other, because the quoted price is itself
  rounded. Quantity plus price gives €2.463,00 / €2.499,95; amount plus
  quantity gives €2.463,05 / €2.500,00 and a price of 39.924,87.

  **The two halves of a screen now convert through one rate.** The valuation
  resolved its rate from the hourly spot lookup and the ledger's rows from the
  thirty-day dated series, so an hour into an offline session the tiles were
  USD figures and the rows beside them were euros — while one module-level
  `setDisplayCurrency` drew a single sign over both. `displayContext` now falls
  back to the dated series when the spot lookup fails
  (`packages/data/src/services/pricing.ts`, shared with `displayContextAt`),
  which is also what makes the owner's "it must work offline" hold for the
  whole screen rather than the rows alone. `displayUsd` is 0 only when neither
  source has anything — a cold install opened before the phone has network, or
  a session offline for longer than `rateOn`'s lookback. In that state
  `valuation` relabels itself USD, and `displayTransactions` now does the same,
  **per row**: a trade settled in the display currency took the native branch
  and is exact, as is a row whose own day is still in the held series, so only
  a row that genuinely fell through to `toDisplay` forces the label. One of
  each means no single sign is right, and the unconverted row wins — it is the
  one that would otherwise be read as money it is not.

  **What remains, offline:** `rateOn`'s lookback is five days
  (`packages/core/src/fx.ts`). A trade dated today, read on a device whose
  cached rates stop more than five days back, finds no dated rate and falls
  back to `toDisplay`. A trade settled in the display currency is exact
  regardless — it takes the native branch and consults no rate — which is the
  case that matters for a hand-typed euro buy. Under a *non*-native display
  currency a form-made cash row's `price` falls back to zero and the row
  renders "—" rather than a wrong figure — that is `price: 0` from the form
  (`tx-fields.ts`) times any rate, and the guard in `TransactionRow` doing its
  job, not a mis-scaling. An *imported* cash row carries a USD-per-unit price
  and converts correctly. No balance depends on either, since cash balances
  come from the valuation's separate `CashRow` path.

  **Two things ruled acceptable rather than fixed, so they are visible rather
  than silent.** First, a *successful* dated fallback can store `until` in the
  future: `displayContext` asks for `Date.now() + DAY_MS`, and `refreshRates`
  persists `wantedTo`, so `coversRates` then answers for about twenty-four
  hours without refreshing and `ledgerRates` can miss a rate published in
  between. Bounded at a day's staleness, and `rateOn` walks back regardless.
  `displayContextAt` never did this, and the asymmetry is not an oversight: its
  `at` is a past date, so `at + DAY_MS` is still in the past. Reachable at all
  because a failed spot lookup caches `null` for an hour, so the fallback runs
  repeatedly inside that hour. Second, `AssetScreen.tsx` (`:147`/`:220`) and
  `PortfolioScreen.tsx` (`:161`/`:191`) still carry the two-`setDisplayCurrency`
  shape the ledger shed — a render-time call from the cache and an effect-time
  call from the valuation, the first clobbering the second on the next render,
  which matters when the valuation failed and the cache was written under a
  different display currency. Only `LedgerScreen` is pinned to a single call
  (`screens/ledger-currency.test.ts`). The cheapest win left in this area.

  **The held-rates coverage check tests the wrong edge.** `coversRates` and the
  stale fallback in `packages/data/src/sources/fx.ts` both compare against
  `held.from`, which is the left edge an *earlier caller requested* rather than
  the earliest rate actually held. A wide request that Frankfurter answered
  with fewer early days than asked for therefore passes the check while holding
  nothing for an early trade. It cannot serve a *wrong* rate: `rateOn` walks
  back at most five days and then returns null, so the row falls through to
  `toDisplay` unconverted — the case above. Recording the earliest key held,
  rather than the earliest day wanted, is the fix when it matters.

  **An unvalidated display currency enters at the device's store.**
  `apps/mobile/src/lib/store/sqlite-store.ts` spreads the raw SQLite row and
  casts it `as Settings`, where `apps/web/src/lib/store/prisma-store.ts`
  launders the value through `asDisplayCurrency`. So a string nothing in the
  app would write — a hand-edited database, a row from an older schema —
  reaches every screen as a currency. Pre-existing, and the one-line fix is the
  same call the web store already makes; doing it in both stores is what closes
  the hole, because the seam above them trusts the port.

- **Alerts fire for equities** (2026-08-29, #19/#20/#21). `/api/cron/evaluate`
  priced everything through Binance, so an alert on `ASML.AS` saved, listed and
  never evaluated — silently, because `fetchPricesSafe` omits what it cannot
  price. `apps/web/src/lib/alert-pricing.ts` now asks each venue for its own
  half, and `Alert.assetType` records the kind rather than sniffing it: a US
  ticker carries no exchange suffix, so `AMD` would otherwise go to Binance as
  `AMDUSDT` and could fire on an unrelated token's price. Verified end to end
  against a copy of the database: an ASML.AS target fired at 1494.4, which is
  what Yahoo says.

  The asset page asks for the alert itself now, through optional
  `listAlerts`/`createAlert` on `DataClient` — optional for the same reason
  `sendTestNotification` is, since dispatch needs a server the device build
  does not have.

- **Dividends were dropped at import** and **cash could not be added by hand**
  (spec §6). Both fixed 2026-08-27. `income` is a side of its own: a cash row
  attributed to a security through `sourceSymbol`, which never moves a
  position. The importer reads Delta's `DIVIDEND`/`DIVIDENDS`/`INTEREST`, the
  form has a Cash mode, and a delivery (`STAKING`, `AIRDROP`, Delta's own
  `INCOME`) now keeps the price the export names instead of being zeroed.
  Three things the real Delta sample taught that the spec had not anticipated:
  a dividend row's `Base amount` is **empty** (so the income branch has to sit
  above the base-amount guard, or the row is lost as malformed rather than as
  an unsupported type), the security is in the base column while the money is
  in the quote columns, and **a dividend carries a withholding** — kept in
  `fee`, with `cashBalances` crediting the difference.

- The two Shell employee-share grants were recorded at price 0, so 21% of the
  position was held at no cost and the average cost read €12.00 — a price Shell
  has not traded near in the five years of history the app holds. Repaired
  2026-08-24 by a one-off script, since removed — it was hard-coded to one
  ledger's rows and would do the wrong thing against any other: 300 shares at the 2024-12-31
  close (€25.005) and 20 at the 2026-01-09 close (€25.00), €8,001.50 in all.
  **Two columns changed, not one.** The rows were stored as `buy`, and a
  purchase spends money — pricing them as buys told `ledger-audit` that
  €8,001 left a euro account that never held it, taking the reported EUR
  shortfall from €40,000.00 to €48,001.50. They are inbound deliveries, so the
  side is now `transfer_in`; the audit is byte-identical before and after.
  Cost basis €18,000.00 → €26,001.50, average cost €12.00 → €17.33, realised
  P&L €15,000.00 → €12,500.00, unrealised €35,000.00 → €29,498.50. The
  holding's value did not move, and realised plus unrealised fell by exactly
  €8,001.50. **The design doc's projected figures were wrong** — it added the
  grant value straight onto the cost basis, but the 2025 grant sits before the
  Feb and Mar 2026 sells, so under average-cost those disposals now consume
  basis at a higher average and realise €2,500.00 less. §6 has been corrected.

- A manual transaction could not say which currency its price was in — the
  form's figure silently meant USD, so a European stock typed at its euro price
  was stored as dollars. Fixed 2026-08-24: the input, the route and the service
  carry `nativeCurrency`/`nativePrice`, converted at the trade's own date.
  Existing rows are untouched; any hand-added European equity predating this is
  still overstated by roughly the exchange rate.
- The symbol column recorded a pricing pair rather than the asset owned — 130
  of 200 crypto rows carried a `nativeCurrency` contradicting the `USDT` in
  their own symbol. Migrated 2026-08-24: 200 crypto rows, 23 symbols renamed,
  cost basis and realised P&L identical to the cent. `Alert.symbol` keeps its
  pair by design, and both `/portfolio/ETH` and `/portfolio/ETHUSDT` resolve.
- `RequestFailedError` could not distinguish a refused request from an
  unreachable one — fixed in Phase 3, and `Net` now throws a typed error
  carrying the distinction.
- The asset page ignored the portfolio selected on `/portfolio` and defaulted
  to the first — fixed in `86b8b2a`. It is how a scratch-portfolio test deleted
  a real transaction.
- `PATCH` on a transaction zeroed the fee, because Zod applies a default
  through `.partial()`. Fixed 2026-08-23: the route parses a `TxPatch` whose
  `fee` has no default, so an absent field stays absent. **The data was
  audited before the fix and no row was damaged** — all 400 transactions
  reconcile against the 2026-08-21 backup with no fee changed, and no row
  shows the `fee=0` with `nativeFee>0` signature the bug would leave. The
  regression test asserts `TxPatch.parse({}) === {}`, which catches the next
  default added to `TxInput` rather than only this one.
- `/ledger` and `/portfolio/[symbol]` blocked on a bare `Loading…` where a
  cached value existed — design-audit finding #1, fixed 2026-08-23. The three
  screens that render a valuation now share one cache, and each says when its
  figures are from.
- The primary button, the secondary button and the form-field class were
  re-typed across sixteen and nine sites — design-audit findings #2 and #3,
  fixed 2026-08-23 with `Button` and `field()`. Whether a button dimmed when
  disabled is no longer a coin flip.
- `backtest` padded a quantity to six decimals outside the display layer —
  finding #7, fixed the same day.
- Nine empty states varied in tier, spacing and helpfulness — finding #6,
  fixed 2026-08-23. `EmptyState` owns the tier; four sentences now say what to
  do. Verified against an emptied copy of the database, not the real one.
- An undocumented third heading tier was spelled three ways — finding #4,
  fixed 2026-08-23 as `SubHeading`. That closes the design audit: all seven
  findings resolved.
- The app rendered on a white ground for anyone whose machine was set to light
  — fixed in `584ef15`.

## Publishing on Play, and what it costs

The channel is Google Play (decided 2026-08-30). `docs/play-release.md` is the
procedure; two things from it belong here because they are decisions, not steps.

**Two permissions were removed to be publishable**, and the app lost no
feature. `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` bought the one-tap "run in the
background" dialog; Play permits it only where doze breaks an app's core
function, and a price-alert tracker is not on Android's list of those. The
plugin now opens the battery-optimisation *list* instead — same destination, no
permission, one tap further away, and the copy says so.
`SCHEDULE_EXACT_ALARM` was never ours: two Capacitor plugins declare it and the
merger folded it in, and every `LocalNotifications.schedule` call here omits the
`schedule` field. But "nothing in this app sets an alarm", which this paragraph
used to claim, was wrong: `@capacitor/background-runner`'s Android side posts
*every* notification through an `AlarmManager` alarm, `scheduleAt` defaulting
to now — and without the permission that alarm is `setAndAllowWhileIdle`,
inexact and Doze-deferred. So the background runner would evaluate in a
maintenance window, "send", and Android would hold the notification until the
phone woke — alerts that only ever seemed to arrive when the app was opened
(reported 2026-09-06). `patches/@capacitor+background-runner+3.0.0.patch`
makes an immediate notification post directly, inside the run Android already
granted; `scripts/runner-notify.test.ts` pins the patch, the `postinstall`
that applies it, and the patched state of `node_modules`.
`scripts/android-manifest.test.ts` fails on either of them now, because both
would otherwise build, install and run perfectly and be caught weeks later by a
review queue.

Removing the exact-alarm permission was nearly a silent regression, and the
shape is worth remembering: `isExactNotification` defaults to `true` in
@capacitor/local-notifications, and the plugin checks that flag *before* it
checks whether anything is scheduled — so every immediate notification would
have opened Android's "Alarms & reminders" screen instead of posting.
`scripts/exact-alarm.test.ts` pins the option that avoids it. Nothing else in
the repository could have caught it: it type-checked, built, and passed every
other test, and it misbehaves only on a physical Android 12+ phone at the moment
an alert fires. The background-runner deferral above is the same shape of
regression in the second notification path, found later for the same reason.

**#67 is the user-facing half of the same cost.** Without the one-tap dialog,
lifting battery optimisation is something a person does themselves, and on
Samsung, Xiaomi, Huawei, Oppo and Vivo there is a *second*, proprietary
restriction on top of doze that no Android API can read or request. The app
cannot detect it and must not claim to.

**The timeline is not a code problem.** A personal Play account created after
13 November 2023 has no production access until it has run a closed test with
12 testers opted in for 14 continuous days. Nothing in this repository shortens
that. The other gate is the AGPL source offer: the binary cannot go out before
its corresponding source is reachable, and since #53 is blocked, that means
publishing the offline subset — which `scripts/offline-tree.mjs` confirms
reaches 0 PineScript-derived files.

- **`inUsd` zeroes a supplied USD `fee` on a row with a null `nativeFee`
  (`services/transactions.ts:56`) — decided not a bug, 2026-12-05.** No form or
  importer path produces that shape: `toNewTx` and `toCashTx` always set
  `nativeFee`, and the Delta importer goes through `services/transfer.ts:211`
  to `store.transactions.addMany`, bypassing `inUsd`. The only producer is a
  hand-written POST. The asymmetry — add zeroes it, edit preserves it — is
  correct in each direction, so no code change; do not re-derive it.

## Parked by the transaction-edit branch (2026-12-06)

Four findings the whole-branch review raised and I parked deliberately. None
corrupts data; each is recorded here because the branch's own ledger is deleted
when it merges, and a parked finding nobody wrote down is just a forgotten one.

- **`lateError` is drawn inside the "has transactions" branch.**
  `AssetScreen.tsx` renders it in the `notHeld ? <EmptyState> : …` else-arm and
  `LedgerScreen.tsx` inside `ledgerRows.length === 0 ? … : …`. Latent, not live:
  no state reaches a late failure with an empty list, because a failed operation
  leaves its row and the failure path skips the reload. Worth one line of `&&`
  restructuring if either branch grows.
- **`lateError` has no dismissal.** Cleared only by `openEdit`, so the sentence
  stays until the next pencil tap. Arguably right — an unacknowledged failure
  should persist — but it is the only error on these screens with no way out.
- **The edit form seeds a USD fee into a native-currency field for one imported
  shape.** `tx-fields.ts:322` reads `tx.nativeFee ?? tx.fee`, and
  `delta-csv.ts:351` produces `nativeCurrency: "EUR"` with no `nativeFee` when
  the fee was charged in a third asset (a Bitvavo EUR buy whose fee was taken in
  BTC). Cosmetic only: retyping the same number yields no patch key, and a real
  correction means the typed figure *is* native.
- **A dismissed-then-reopened row can briefly show stale figures.**
  `openEdit`'s `getTransaction` can resolve before an in-flight PATCH commits.
  No corruption follows, and that is the design working rather than luck:
  `updateTransaction` merges onto the row it reads from the store, not onto the
  client's view, so a later fee-only save from a stale form still leaves a
  newly-saved price intact. Display only.

**Also measured, and now a written rule:** 11px text on `neutral-500` is 4.18:1
and on `neutral-600` is 2.53:1, both under WCAG AA's 4.5:1 for text that size.
Roy chose to lift all 22 sites to `neutral-400` (7.85:1) rather than fix one
screen; `BRAND.md` carries the rule and
`packages/ui/src/small-text-contrast.test.ts` enforces both greys. The change
chip's red on its own `/10` tint is 4.88:1 — clearing the bar by 0.38, so a
darker tint or a dimmer red would break it.
