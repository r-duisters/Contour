# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Where a document goes

**This repository is public, and a new document is internal until somebody
argues otherwise.** Write it to `docs/internal/`. That is the default, and it
is not a formality: before 2026-12-13 `docs/` published 42 working files —
plans, specs, store copy, launch steps — not because anyone decided to, but
because the repository went public whole and `docs/` was in it. Two of them had
been carrying launch logistics and a company registration identifier in the
open for months.

| Tree | Published | Holds |
|---|---|---|
| `docs/` | yes | only what a stranger needs: the eleven files in `PUBLIC_DOCS` |
| `docs/internal/` | no | launch (`internal/launch/`), strategy, audits, explorations, `carried-forward.md` |
| `docs/superpowers/` | no | plans and specs, where the superpowers skills write them |

Both internal trees are gitignored, which settles the documents that exist and
settles nothing about the next one: `docs/new-thing.md` lands outside both and
`git add -A` publishes it. So `scripts/docs-boundary.test.ts` enumerates the
public set with a reason per entry and **fails on a tracked file under `docs/`
that is not in it**. When it fails, move the file to `docs/internal/` or write
why somebody cloning Contour would be worse off without it. Never widen the
allowlist to make the test pass — that is the one move that turns the guard
back into a rule nobody wrote down.

The reason is the mechanism. Most candidates do not survive being asked.

**Prose a stranger reads has a punctuation budget.** `scripts/public-prose.test.ts`
counts em dashes per public markdown file and fails when a count rises, or falls
without being recorded. The README is pinned at **zero**: it carried 37 on
2026-12-13 and read as machine-written to the person who owns it. The
engineering notes are pinned at their current counts instead, because technical
documentation is a register where joining a term to its definition with a dash is
normal, and rewriting ten thousand words to a rule that register does not impose
is churn. The same test fails if the README names a document under `docs/` that
is not published, which is how a reference goes stale. `BRAND.md` has the rest of
the rule, including the structural tells: the point made twice, the closing
maxim, the label that tells a reader how to take a sentence.

## Brand and layout

`docs/internal/carried-forward.md` lists what is known about and not done: verified
bugs, the capability gaps Phase 4 inherits, deferred review findings, and the
decisions waiting on a person. Read it before planning a phase — the per-phase
ledgers that used to hold this are deleted when their phase merges.

`docs/android-launch.md` is what a cold start on Android actually does — the
four times the mark is drawn before the portfolio appears, which of them are
ours, and how Android really sizes a splash icon (not the way the drawable
says). Read it before touching an icon, `MainActivity`'s splash handling or
`lock-timing.ts`; the rules there were measured off screen recordings and are
not guessable from the code.

`docs/asset-logos.md` covers where an asset's logo comes from — a proxy on the
web, a bundle on the device, and that difference is a privacy property rather
than plumbing — and why the background behind one is measured per logo rather
than set once. Read it before changing `CoinIcon`, the bundler or anything that
draws a ticker's mark.

`BRAND.md` is the guide for anything user-facing: the app's name, voice,
colour, layout rules, established components and the anti-patterns already
removed once. Read it before writing UI or copy.

BRAND.md is the single authority for design: name, voice, colour, type,
numbers, charts, the established components, timeframes, privacy mode and the
anti-patterns already removed once. There is no second design document, and
there should not be — two files restating the same values is how they drift.

## What this is

A Next.js (App Router, TypeScript) **self-hosted portfolio tracker** for crypto and equities, for one
user on their own machine. The screens are portfolio (holdings, valuation, history), ledger
(transactions), insights (benchmarks, what made the money, concentration) and settings, with
import from a Delta-by-eToro CSV export and export back out again. It is passkey- or
password-locked, installs as a PWA, and pushes notifications.

Alongside that it keeps the tool it grew out of: a port of **one specific PineScript**, this project's
own "Risk Metric Strategy" for Bitcoin (`samples/risk-metric.pine`; lineage in NOTICE), with a live candlestick chart and risk-metric pane, historical
backtesting, a PineScript analyzer, and alerts that POST to **a webhook you choose** — a
trading bot, an automation flow, a chat relay, or Home Assistant, which fans out
to mobile push, Telegram and the rest. That part is one section of the app now, not the whole of it.

Market data: **Binance** public REST + WebSocket for crypto (no API key required), Yahoo /
Twelve Data / Alpha Vantage for equities, and Frankfurter/ECB for fiat rates.
Persistence: **SQLite via Prisma 6**.

Where it is going: the logic was moved out of the server so the same code runs inside an Android
APK with no server behind it. Phase 2 built that seam — see **The data seam** below — and Phase 4
shipped the device build. The plan is
`docs/superpowers/specs/2026-08-22-standalone-android-design.md`, internal like
the rest of that tree.

## The direction, and what it rules out

**Local first, private by default, and a server only ever optional.** Decided 2026-08-28; every
design question below resolves against it.

- **The app is complete without a server.** The device build holds its own SQLite database and
  answers every screen from it; prices come from public endpoints that need no account.
  **Values, quantities, cost bases and history never leave the phone. The tickers do** —
  pricing a portfolio means naming it: Binance receives the whole coin set in one
  `ticker/price?symbols=[…]`, Yahoo one request per equity, and the background runner
  repeats both every half hour with the app closed. That cannot be otherwise without a
  proxy the owner runs, and it is written here rather than glossed because the stronger
  claim — that nothing about the portfolio leaves — was made for months and was not true.
  **Logos are a third egress, added deliberately on 2026-08-31.** They used to be bundled
  in the APK precisely because asking a CDN for a coin's icon tells it what is held; that
  bundle was a redistribution of artwork this project has no licence to — CoinGecko forbids
  it and parqet grants nothing — so the device fetches each held asset's logo once and
  caches it. Fetching the whole set instead would have leaked nothing, and was not chosen.
  `docs/asset-logos.md` argues both halves. `Net` is still injected rather than reached for,
  so what talks to the outside is countable. `docs/security-review-2026-08-30.md` has the full
  egress list.
- **A server may be added; it may never be required.** Alerting and sync are the two things a
  server would genuinely earn, and both must arrive as *capabilities that can be absent*, the way
  `sendTestNotification` already is: optional on the interface, feature-detected by the screen,
  and drawing nothing when missing. See "How a screen asks for data".
- **This rules things out.** No account, no telemetry, no third-party analytics, no crash
  reporting that ships a payload, and no feature whose only implementation needs a service this
  project runs. A feature that cannot degrade to the local build does not go in the shared
  package.
- **Two builds, and the difference is deliberate.** `packages/ui/src/more-menu.test.ts` fails if a
  web destination is neither offered on the device nor accompanied by a written reason, and
  `packages/data/src/client/contract-coverage.test.ts` fails if a `DataClient` method is added
  without a contract case. Both exist because the drift this session found was never in the shared
  screens — it was in the per-app tables and in one implementation quietly diverging from the
  interface it claimed.

The open question the direction does not answer is **sync**: the device holds a second, unsynced
ledger today, and two portfolios that can disagree is a larger practical risk than any missing
feature. Whatever answers it has to keep the phone usable with the server switched off.

## The indicator

`riskMetric = mean(riskOne, riskTwo, riskThree)` ∈ ~[0, 1], with three sub-metrics defined in
`packages/core/src/indicator/index.ts`:

| Sub-metric | Formula | Normaliser (function of bar's open-time-in-ms) |
|---|---|---|
| `riskOne` | `(close − sma(close, 1460)) / stdev(close, 1460) / maxRiskOne` | `−38.12·ln(t) + 1078.5` |
| `riskTwo` | `(ln(close / w20_sma) + minRiskTwo) / maxRiskTwo` | `min = −3.719·ln(t) + 105`, `max = −6e-12·t + 10.93` |
| `riskThree` | `sma(close, 50) / sma(close_weekly, 50) / maxRiskThree` | `−12.55·ln(t) + 355.15` |

The hard-coded time curves are kept verbatim from the Pine source — values will only match
TradingView if `t` stays as **bar open time in milliseconds**.

Weekly closes come from `dailyToWeekly()` in `packages/core/src/indicator/resample.ts` (Monday anchor, matching
Binance's weekly klines). `projectWeeklyOntoDaily()` puts the most-recently-*closed* weekly value on
each daily bar — lookahead-safe, mirroring Pine's `request.security(..., "W", ...)`.

**Signals are latched DCA buys** (`riskMetric < 0.30 / 0.25 / 0.20 / 0.10` → size fractions
`0.30 / 0.30 / 0.40 / 0.80` of available capital) and **tiered sells** (`> 0.80 / 0.90 / 0.95` → size
fraction `0.50` of capital). A sell resets all buy latches; a buy resets the sell latches. The
`> 0.95` tier has no latch — it fires every bar above that level.

Warm-up is **1460 daily bars** before `riskMetric` becomes finite. The chart page fetches two
1000-bar pages from Binance to satisfy this on first load.

## Common commands

| Task | Command |
|---|---|
| Dev server | `npm run dev` (delegates to the `apps/web` workspace, default port 3000) |
| Type-check | `npm run typecheck` (root `tsconfig.json` for the packages, then `-p apps/web` and `-p apps/mobile`) |
| Production build | `npm run build` |
| Lint | `npm run lint` (loops over all three workspaces — see below) |
| Tests (Vitest) | `npx vitest` from the repository root (e.g. `npx vitest run packages/core/src/indicator`) |
| Prisma migration | `npx prisma migrate dev --name <change>` (run from `apps/web`, where `.env` lives) |
| Regenerate Prisma client | `npx prisma generate` (repository root — see below) |
| Inspect DB | `npx prisma studio` (run from `apps/web`) |
| Manually evaluate alerts | `curl http://localhost:3000/api/cron/evaluate` |

Prisma is pinned to **v6** (not v7) so the classic `datasource { url = env(...) }` setup works.
Don't run `npm i prisma@latest` without re-doing the Prisma 7 adapter migration.

The root `package.json` carries a `prisma.schema` pointer at `apps/web/prisma/schema.prisma`, so
`npx prisma generate` finds the schema from the repository root with no `--schema` flag. `migrate`
and `studio` also resolve the schema that way, but they additionally need `DATABASE_URL` (and the
other secrets) from `apps/web/.env`, which only loads when the CLI's cwd is `apps/web` — run those
two from there. A fresh clone needs `npx prisma generate` at least once before the app will start.

`npm run lint` is a loop with a sticky failure flag, not `--workspaces` — npm's `--workspaces` flag
stops at the first failing workspace, which was silently skipping `apps/web`. The list of
workspaces is **derived from `npm query .workspace`** rather than written out: the hardcoded list it
replaced skipped `@contour/mobile` in silence the moment that workspace existed, which is the same
bug in a new place. **It currently exits non-zero**: 21 pre-existing lint errors (7 in `packages/ui`,
14 in `apps/web`) predate this restructuring and were deliberately left alone rather than fixed as a
drive-by. Don't mistake that non-zero exit for something the restructuring broke.

**CI runs all of this** — `.github/workflows/ci.yml`, on every push and pull request.
`npm run lint` cannot be a CI step as it stands, because it exits non-zero by design, so
`scripts/lint-budget.mjs` runs it and compares the count to a budget of 21. It fails when the count
*rises*, and also when it falls: good news that is not recorded stops the number meaning anything,
and the next regression then hides inside the slack. Lower the budget in that file when you fix one.

The second job builds the APK and uploads it as an artifact. It exists because two shipped bugs
were invisible to every other check — a native plugin declared in the wrong `package.json`, which
`cap sync` reveals only in the plugin count it prints, and a missing PostCSS config, which produced
a stylesheet with no utilities in it. Neither failed a test, a typecheck or a build.

`eslint.config.mjs` ignores build output as `**/out/**` and `**/.next/**`, matched at any depth.
The unprefixed forms eslint-config-next ships with resolve relative to the config file, so they only
ever covered the repository root — `apps/mobile/out` was linted as source and added 96 errors of
generated code.

## Architecture

```
packages/core/src/       Pure logic — no I/O, no framework. Runs in the browser, on the
                          server, and inside the Android APK.
  types.ts                Bar, Signal, Timeframe
                          (No transport lives here. Binance, Frankfurter/ECB, the equity
                          providers and CoinGecko are all in packages/data/src/sources/,
                          behind the injected Net; boundary.test.ts enforces it.)
  indicator/
    primitives.ts           sma, ema, rma, stdev, highest, lowest, crossover, crossunder, change, nz
    resample.ts             dailyToWeekly, projectWeeklyOntoDaily
    index.ts                run(bars) → { signals, series } — Risk Metric Strategy port
    risk-metric.test.ts     Vitest specs (primitives + resampler + warm-up behaviour)
  backtest.ts              simulate(bars, signals, { initialCapital, compounding })
                          DCA-aware: signals carry sizeFraction; multiple partial buys/sells.
  pinescript/
    analyze.ts               analyzePineScript(source) → Finding[] (rule-based linter)
    apply.ts                 applyImprovements(source, ids) → rewritten source + applied/skipped
    *.test.ts                Vitest specs (rules + transforms, 23 tests)
  boundary.test.ts         Fails the build if anything above imports Prisma, `node:fs`,
                          `web-push`, `ws` or `next/server`, or calls the global `fetch`
                          — see Workspaces below.
  portfolio.ts, delta-csv.ts, insights.ts, performance.ts, display.ts, display-tx.ts,
  export.ts, fx.ts, cash.ts, ranges.ts, chart-data.ts, asset-info.ts, asset-names.ts,
  alerts.ts, equity.ts, cache.ts, session.ts, storage-keys.ts, round-trips.ts,
  attribution.ts, currencies.ts, change.ts
                          Portfolio maths, the Delta-by-eToro CSV importer, benchmark and
                          contributor insights, and the other pure logic shared by every screen.
                          `currencies.ts` is the single authority on what a currency is —
                          the thirty the app can display in, which are the ECB's list plus
                          the dollar it quotes against. `attribution.ts` splits a gain into
                          what the asset did and what the exchange rate did; it needs
                          `display-tx.ts`'s dated conversion to mean anything.

packages/data/src/        The data seam (Phase 2) and the UI's data client (Phase 3) —
                          portable, and depends on packages/core. See "The data seam"
                          and "How a screen asks for data" below.
  ports/
    store.ts                Store — everything persisted (portfolios, transactions, settings)
    net.ts                  Net — everything fetched
  services/               valuation, series, portfolios, transactions, ledger, transfer,
                          pricing, lookup, settings, markets. `ledger` is the display-currency
                          read of the transactions: each row converted at the rate on its own
                          date, which is what a screen draws. Each takes a Store and/or a Net and does no
                          I/O of its own; the route handlers are thin wrappers over these.
    (guarded by ../layer.test.ts — fails if a service imports @/lib/* or
     next/*, reaches Prisma, or calls global fetch.)
  client/
    data-client.ts          DataClient — everything a screen is allowed to ask for, plus
                          the rules every implementation obeys. Read this one first.
    http-client.ts          HttpClient — calls today's routes over an injected Net.
    context.tsx             DataClientProvider / useDataClient.
    client-contract.ts      One suite, run against every implementation.
                          Run from http-client.test.ts and, for the device's LocalClient,
                          apps/mobile/src/lib/local-client.test.ts.
  sources/                binance, fx (Frankfurter/ECB), equity, asset-info, markets
                          (CoinGecko + Yahoo screeners) — the only
                          transport in packages/core and packages/data, all of it behind
                          the injected Net. Nothing in packages/ui calls global fetch any
                          more; boundary.test.ts enforces that.
  testing/                MemoryStore, FakeNet, and store-contract.ts — one contract suite
                          run against both MemoryStore and the app's PrismaStore.
  errors.ts               NotFoundError, which routes map to a 404, and
                          RequestFailedError, which a screen shows to a person.

packages/ui/src/          Shared React components (18) plus useFitChart, usePrivacy and
                          useStoredRange. Depends on packages/core, not on apps/web.
                          The components that need data take a DataClient from context;
                          none names a route. Four /api/ URLs survive in markup rather
                          than in fetch calls (CoinIcon's <img src>, PortfolioManager's
                          three export anchors) — pinned by name in boundary.test.ts as
                          Phase 4 debt.

apps/web/src/             The Next server app.
  app/
    page.tsx                Redirects to /portfolio — the app's home is the portfolio,
                          and the tab bar and More page already list every destination.
                          Tab bar (TabBar.tsx): portfolio, markets, insights, and a
                          More button that opens MoreMenu over the page.
    portfolio/page.tsx      Holdings, valuation, day change and the history chart
    portfolio/[symbol]/     One asset. The half about the asset — price, chart,
                          background panel — renders whether or not it is held,
                          which is what Markets links into; the tiles and the
                          transaction table need a holding. Takes ?type= for the
                          asset kind, since without a holding there is nothing
                          to read it off.
    insights/page.tsx       Benchmarks, what made the money, concentration, activity
    markets/page.tsx        An index strip (two cards drawn, the rest behind "More"),
                          then the ranked table — ten rows, sortable, ten more per
                          tap out of the fifty the board carries — then the day's
                          winners and losers
    markets/[index]/        Routing only; the screen is `packages/ui/src/screens/
                          IndexScreen.tsx`, which the device renders too at
                          `/markets/index?slug=` — the same query-parameter
                          trick the asset page uses, because a static export
                          has no dynamic segment. It shows one exchange: its
                          figures from the index's own chart metadata, where it
                          sits in its 52-week range, and its major members.
                          Membership is a fixed list — Yahoo's components
                          module needs a crumb session it may refuse, and a
                          page whose members can vanish is worse — and the page
                          says so. A crypto card links to the asset page
                          instead; a coin is not an exchange
    chart/page.tsx          Live candlestick chart with indicator overlay. Takes
                          ?symbol=, which a crypto holding's sparkline links to.
                          Off BTCUSDT the risk line is drawn but its ladder is
                          not — the curves are fitted to Bitcoin. Reached from
                          More, not from a tab.
    more/page.tsx           "Portfolio data" — the import and the exports, and
                          nothing else: the Android build and the TradingView
                          credit moved to Settings → About, which is where a
                          person looks for them and where the credit (a licence
                          condition) stays reachable. The destinations that
                          used to live here are `MoreMenu`, opened from either nav
                          Reached from More:
    ledger/page.tsx         Every transaction, with Delta CSV import and export
    settings/page.tsx       Four sections, one question each: Display (currency,
                          equity provider), Notifications (Home Assistant and
                          this device's push, merged — they answer "where do
                          alerts reach me"), Security (passkeys and password),
                          About (version, licence, the Android build, credits)
    alerts/page.tsx         CRUD for alerts + "Evaluate now"
    backtest/page.tsx       Run backtest, view stats and trades
    analyze/page.tsx        Library selector + analyzer + apply-fixes + save-as
                          Unauthenticated:
    login/page.tsx          Password or passkey
    setup/page.tsx          First run — sets the password
    providers.tsx           Mounts DataClientProvider with HttpClient over WebNet. The one
                          place in apps/web that names an implementation.
    globals.css             Tailwind entry point; its `@source` directive names
                          packages/ui/src so Tailwind scans the shared components too.
    api/                  Twenty-three route groups. The converted ones are wrappers over
                          packages/data/src/services — see "The data seam" below; the
                          rest are listed there as deliberately server-only.
      portfolios/             CRUD, plus [id]/{valuation,series,changes,insights,
                          snapshot,export,import,transactions} and restore.
                          [id]/transactions has a GET as well as the POST: the
                          ledger in the display currency (see "How a screen asks
                          for data"), not the stored rows
      transactions/[id]/      PATCH/DELETE one transaction
      symbols/ asset/ history/ benchmark/
                          Symbol search, per-asset background, price history, benchmarks
      settings/               GET/PUT settings; POST sends a test signal to HA + Web Push
      markets/                The movers board, and [index] for one exchange —
                          wrappers over services/markets
      login/ logout/ setup/ webauthn/ push/
                          Auth, first-run and notification subscriptions — server-only
      candles/ backtest/ risk/ analyze/ scripts/ scripts/[name]/ cron/evaluate/
                          The strategy tooling and the alert evaluator — server-only
      icon/ app/download/     Cached asset icons; the built APK — server-only
  components/              BackgroundAlerts, PwaSetup — the only components that stayed
                          app-local instead of moving to packages/ui.
  lib/
    db.ts                    Prisma client singleton (avoids HMR connection leaks)
    auth.ts, webauthn.ts     Session and passkey auth — server-only, can't live in packages/core.
    repo-root.ts             Resolves repository-level paths (samples/, android/, the icon
                          cache) from this module's own location, not `process.cwd()` —
                          the server's cwd is apps/web, but those directories stayed at the
                          repository root. Any new root-relative path must go through it.
    notifier/
      index.ts                 Notifier interface + NotifierPayload
      webhook.ts               WebhookNotifier — POSTs the alert as JSON to a URL
                          somebody chose, plus `webhookUrl()`, which turns the
                          two stored fields into that URL. A Home Assistant
                          webhook id still appends HA's fixed path, so existing
                          setups keep firing; without one the URL is used as
                          typed, which is what a bot or an automation expects.
    pinescript/
      library.ts               List/read/write samples/*.pine (filesystem-backed)

apps/web/prisma/
  schema.prisma            Alert, AlertEvent, BacktestRun, Settings
  migrations/               Auto-generated
  dev.db                    Local SQLite file (gitignored)

samples/                  Bundled PineScripts; new versions are written here as
                          <stem>.fixes.pine (auto-incremented on conflict). Stayed at the
                          repository root — see repo-root.ts above.
apps/mobile/src/            The device build: the same screens with no server behind them.
  app/                      A static export (`output: "export"`), so every route is
                          prerendered and the shell loads it from the APK. No API
                          routes, no middleware, no login — see providers.tsx.
    providers.tsx             Mounts LocalClient over SqliteStore + CapacitorNet, plus
                          the device routing, save-file and icon strategies.
    nav.tsx                   A client boundary for the More menu: lucide icons are
                          functions, which a Server Component cannot pass across.
  lib/
    store/schema.ts           Hand-owned migrations — no Prisma on a device.
    store/sqlite-store.ts     Store over @capacitor-community/sqlite
    net/capacitor-net.ts      Net over CapacitorHttp, which resolves any status and so
                          has to have unreachable/refused inverted back out of it.
    local-client.ts           DataClient over the services. Passes client-contract.ts,
                          the same suite HttpClient passes.

android/, scripts/, capacitor.config.ts
                          The Capacitor shell. Also stayed at the repository root.
                          `capacitor.config.ts` bundles `apps/mobile/out` and declares
                          no server; setting CONTOUR_URL restores the old LAN wrapper
                          for comparison.
```

## Workspaces

Three workspaces, and the rule that keeps them apart:

- `packages/core` — pure logic. Runs in a browser, on a server, and inside an
  Android APK. `packages/core/src/boundary.test.ts` fails the build if
  anything here imports Prisma, `node:fs`, `web-push`, `ws` or `next/server`.
  When that test fails, the fix is to move the file to `apps/web`, never to
  add the module to the allowed list.
- `packages/ui` — shared React components. Tailwind only sees them because
  `apps/web/src/app/globals.css` names them in an `@source` directive; a
  second app needs its own.
- `apps/web` — the Next server app: pages, API routes, Prisma, middleware,
  and the four modules that cannot leave a server.

`packages/*` are consumed through tsconfig path aliases, not node resolution.
There is no build step and no `main` field, and `@/lib/*` and `@/components/*`
still resolve exactly as they always did.

## The data seam

Phase 2 moved the logic out of the route handlers into a portable service layer so the same code can
answer an HTTP request today and run inside an APK with no server in Phase 4. The rule is short:
**a service takes its outside world as arguments.**

**Two ports, in `packages/data/src/ports/`.**

- `Store` (`store.ts`) — everything persisted: portfolios, transactions, settings. Methods, not
  tables: `portfolios.list/get/create/rename/remove/count`, `transactions.add/addMany/update/remove/
  removeMany/removeAllIn/countByPortfolio`, `settings.get/save/exists`.
- `Net` (`net.ts`) — everything fetched. `net.json(url)` for the common case, `net.request(url)` when
  a caller needs to tell a non-2xx apart from a transport failure.

They are injected because the implementations differ per platform and nothing else does. The server
wires them once in `apps/web/src/lib/deps.ts` (`PrismaStore` + `WebNet`); tests wire `MemoryStore` +
`FakeNet` from `packages/data/src/testing/`; Phase 4 wires `SqliteStore` + `CapacitorNet`. The
service in between cannot tell which it got, which is the whole point.

**Services are pure of HTTP and persistence.** No `prisma`, no `next/*`, no global `fetch`, and no
`@/lib/*` — that alias is a fallback array under `apps/web`'s tsconfig and reaches the server-only
`apps/web/src/lib`, so portable code uses the unambiguous `@/core/*`.
`packages/data/src/layer.test.ts` fails if one of those appears, naming the rule that
broke. `packages/core/src/boundary.test.ts` guards the packages more broadly; the overlap is
deliberate, since the failure worth catching is a service quietly reaching for `prisma` because the
route it was extracted from used to.

**Route handlers are wrappers, and must stay that way.** Parse the request, call the service, map
errors to statuses, respond. Response *shaping* (a display order, a legacy `id: 1`, an ISO string) is
a route's job — a service has no route to please. Business logic is not. If a handler grows past
about forty lines, the excess almost certainly belongs in a service.

Shaping is not a licence to read the database. `GET /api/settings` has to tell a virgin install from
a configured one, and reached for `prisma.settings.findUnique` to do it; that is a *persistence read
used to make a decision*, and it became `settings.exists()` on the port. The test is whether Phase
3's `DataClient` could answer the same question — if it could not, the route is deciding something
the seam cannot carry, and the mobile build will silently differ.

**Deliberately left inline, permanently:** the alerts routes, the strategy tooling (`backtest`,
`candles`, `risk`, `analyze`, `scripts`, `cron/evaluate`), auth (`login`, `webauthn/*`, `setup`),
push, the icon and APK-download routes, and `POST /api/settings` — all server-only integrations the
mobile build will never call, and moving them would drag Home Assistant, web-push and the filesystem
into a package that has to run inside an APK with none of them available. The one partial exception
is gone: `GET /api/asset/[symbol]` is fully converted, both kinds. Yahoo's cookie-and-crumb
handshake runs portably in `sources/asset-info.ts` through `NetResponse.header()` — the history and
the rejected cookie-jar alternative are in spec §4.2's superseded note.

**The parity harness** is how "this conversion changed no behaviour" becomes checkable:

```bash
npm run build && npm run start -- -p 3001 &
node scripts/parity.mjs capture .parity-baseline.json /api/portfolios /api/settings ...
# convert, rebuild, restart
node scripts/parity.mjs compare .parity-baseline.json
```

**What it cannot catch**, and this matters more than the green tick: a constant proportional shift
under a tolerance. The `rel` bounds are per-leaf and relative, so an error scaling every number by
the same small factor passes every one of them — a systematic 1% error across all 365 points of
`series[]` looks exactly like ordinary price drift at each point. That is the most likely way a
currency conversion or a fee treatment goes wrong. It also only issues GETs, so write paths have no
coverage at all. A green `compare` is necessary, not sufficient: on anything touching valuation or
series maths, check two or three absolute figures by hand against the previous build.

Capture and compare on the **same UTC day**. Every windowed endpoint (`series`, `history`,
`benchmark`) is anchored to "now", so a baseline from yesterday shifts the whole array one position
and reports a DIFF on all of them for no reason at all. If a compare lights up across exactly those
routes, check the baseline's `capturedAt` before reading anything into it.

`/api/asset/<symbol>` is the one endpoint that drifts no matter what: its market cap, volume and
From-ATH figures are formatted strings, so no tolerance is expressible, and they refresh hourly.
A DIFF confined to those, the sentiment score and the news list is the expected state; the harness
header says what to check before waving it through.

**What comes next.** Phase 3 replaced the UI's `fetch("/api/…")` call sites with a `DataClient` —
see the next section. Phase 4 adds `SqliteStore` and `CapacitorNet`, writes `LocalClient` over the
services, and builds the APK against the same three interfaces.

## How a screen asks for data

Phase 3 finished the seam at the other end. Phase 2 moved the logic behind `Store` and `Net`;
Phase 3 stopped the screens naming routes. **A screen takes a `DataClient` from React context and
calls a method. It never names an implementation, a URL or a status code.**

`packages/data/src/client/data-client.ts` is the interface, and its header comment is the
authority — the rules below are the summary, not the source.

- **`HttpClient`, over the routes.** `HttpClient` (`http-client.ts`) calls the existing routes over an
  injected `Net`. It is the last file in the tree that knows about response envelopes
  (`{ portfolios }`, `{ settings }`) and status codes. `apps/web/src/app/providers.tsx` mounts it,
  and is the only place in `apps/web` that says its name.
- **A second implementation holds the same contract.** `apps/mobile/src/lib/local-client.ts`
  builds a client from the services over SQLite and runs `client-contract.ts` unchanged, from
  `apps/mobile/src/lib/local-client.test.ts`; `http-client.test.ts` runs the same suite against
  `HttpClient`. A contract that only ever runs against `HttpClient` proves that `HttpClient`
  agrees with itself; this is what proves the interface is not HTTP-shaped. It replaced
  `stub-client.test.ts`, the test-only stand-in the contract was first proved against, as
  `data-client.ts` said it would.
- **Draw `getDisplayTransactions`, never `getPortfolio`'s rows.** `getPortfolio` returns the
  transactions *as stored* — `price` and `fee` in USD — for export, backup and round trips.
  `money()` only labels a figure with the display currency's symbol; it does not convert one, so
  a screen that draws a stored row shows dollars wearing a euro sign (a €2.500 purchase once read
  €2.661,76). `getDisplayTransactions` converts each row at the rate on its own date, and is the
  method a ledger, an asset page or a chart marker asks for.
- **Errors are typed.** A method that names a record throws `NotFoundError`; everything else throws
  `RequestFailedError`, which carries `kind: "unreachable" | "refused"` so a screen can tell "no one
  answered" from "someone answered and said no". Nothing resolves to `undefined` to mean failure.
- **A capability one platform cannot have is absent, not throwing.** `sendTestNotification` is
  optional (`method?()`) because Home Assistant and Web Push do not exist inside an APK; the settings
  screen feature-detects it and does not draw the button when it is missing. Any future web-only
  capability follows the same rule, and the default answer is still that it does not belong on this
  interface at all. The full argument is in `data-client.ts`.

**Deliberately unconverted, permanently.** These screens keep raw `fetch`, and
`apps/web/src/screen-boundary.test.ts` allows them by name with a written reason:

| Screen | Why |
|---|---|
| `chart`, `backtest`, `analyze`, `alerts` | The strategy tooling. Server-side Binance proxying, the filesystem under `samples/`, and Home Assistant dispatch — the mobile build renders none of it. |
| `login/LoginForm.tsx` | Session auth and passkeys. A device build has no login screen to convert. |
| `settings` (nine of its twelve requests) | `/api/logout`, `/api/settings/password`, `/api/webauthn/*`, `/api/push/*` — browser-and-server mechanisms rather than data. The settings row itself does go through the client. |
| `components/BackgroundAlerts.tsx` | Polls the same server-only alerts route. |

The allowlist is per file, and `settings` is allowed only its four named route prefixes, so a tenth
request cannot arrive under cover of the same exemption. A `fetch` whose URL is computed counts as
unnamed and only a whole-file exemption covers it. Adding an entry means writing why — that is the
whole mechanism, and the point at which most would-be entries turn out not to have a reason.

`packages/core/src/boundary.test.ts` carries the matching rule for the shared components: no global
`fetch` in `packages/ui` at all, and no *new* `/api/` string literal either. Four such literals
survive — `CoinIcon`'s `<img src>` and `PortfolioManager`'s three export anchors — because each
needs a mechanism Phase 4 has to design (a device-capable icon strategy; a way to save a file, and a
`DataClient` method to feed it). They are listed literally, with what each needs, so the debt is
visible and cannot grow.

## The load-bearing contract

`packages/core/src/indicator/index.ts` exports **`run(bars: Bar[]): { signals, series }`** — a pure function
with no I/O that expects **daily** bars. The same call is used by the chart (live), the backtester
(historical), and the cron evaluator (alerts). Reusing one implementation everywhere is the entire
point of porting the script.

`Bar = { t, o, h, l, c, v }` with ms timestamps — what Binance returns and what `lightweight-charts`
consumes; no translation layers.

Verifying parity against TradingView: open the Risk Metric Strategy on BTCUSDT 1d in TradingView, note
the dates/prices of a few signal events, then check that our backtest produces the same `tag` and
similar bar timestamps. The hard-coded time curves are sensitive to the exact `time` value Pine uses —
if signals drift, suspect the weekly-resample anchoring first (Pine's "W" vs. Binance Monday-anchor).

## Alert evaluation

`/api/cron/evaluate` (GET) iterates enabled alerts, fetches recent closed bars from Binance, runs the
indicator, and dispatches new signals through the configured `Notifier`.

Dedupe lives in two places:
1. **DB unique constraint** on `(alertId, barTime, signal)` in `AlertEvent` — guarantees no duplicate dispatches even under races.
2. **`Alert.lastBarTime`** is advanced each tick so re-scans of the same history are skipped early.

Always drop the *in-progress* bar before running the indicator (`bars.slice(0, -1)`). Acting on an
unclosed bar leads to flickering signals.

Wire this route to a real schedule — Vercel Cron, a systemd timer hitting the URL, or a
Home Assistant `rest_command` automation. The route itself is stateless and idempotent.

## Webhooks

An alert is a JSON POST to an address the owner sets in Settings → Notifications.
The receiver decides what it means: a trading bot can act on it, an automation
flow can branch on it, a chat relay can post it. Contour decides *when*, and
nothing more.

`WebhookNotifier.send()` POSTs `{ alertId, symbol, timeframe, signal, price,
time, text?, meta? }` to that URL. `text` is a title and body the evaluator has
already composed, for receivers that just want to show something; ignore it and
compose your own from the fields.

`webhookUrl()` resolves the two stored fields — still named `haUrl` and
`haWebhookId`, because they are columns in two databases and a rename is a
migration. With an id, HA's fixed `/api/webhook/{id}` path is appended and an
existing automation keeps firing. Without one, the URL is posted to verbatim.
Anything that is not absolute http(s) resolves to null and no notifier is added,
so a relative path cannot post alerts back to Contour itself.

**Keep the endpoint on a trusted network, or authenticate it at the receiver.**
The POST carries no secret — a webhook that anybody can call is the receiver's
problem to solve, and most of them offer a token in the path or a header.

### Home Assistant, as one destination

The original integration, and still the easiest fan-out to mobile push,
Telegram and the rest:

1. In HA, create an automation: trigger = Webhook (ID e.g. `trader_signal`), action = `notify.<device>`
   templating `{{ trigger.json.symbol }}`, `{{ trigger.json.signal }}`, etc.
2. In the app's Settings page, set `HA URL` and the webhook ID, then **Send test** to verify the
   automation trace fires and the notification reaches the device.

Set the HA base URL and the webhook id in Settings and the id is appended to
HA's path for you. No long-lived HA token is needed — webhook endpoints are
unauthenticated by design, which is the reason for the warning above.

MQTT is a viable alternative (publish to `trader/signals/<symbol>`), but isn't implemented yet.

## Conventions

- **Bar timestamps are ms** internally; convert to seconds (`/1000`) only when handing to `lightweight-charts`.
- **Indicator series return `NaN` during warm-up** (matching Pine's `na`). Strip with `Number.isFinite` before plotting.
- **`BigInt` for `barTime` in Prisma**. Convert to `number` at API boundaries.
- **A device evaluates its own alerts, twice over.** The alerts *routes* are
  server-only and stay that way — Home Assistant, web-push and FCM all need a
  server — but the rules are rows on the `Store` port.
  `apps/mobile/src/app/device-alerts.tsx` checks them on every foreground, and
  `apps/mobile/public/runner/alerts.js` checks them every half hour in
  Capacitor's background runtime. The foreground pass is the one that is
  guaranteed; the runner is the fallback, because Android treats a periodic
  job as a target and a battery-optimised phone may defer it forever — which
  is why the setup flow offers a way to lift it
  (`BatteryOptimizationPlugin`, which opens Android's
  battery-optimisation list — the one-tap dialog needs a permission
  Google Play forbids this app; see `docs/internal/launch/play-release.md`).
  Both write dedupe marks in the same shape to different stores, so one
  condition can notify once from each: a duplicate is a cheaper failure than
  silence. That is why `alert-rules.ts` is pure and `alert-pricing.ts` is a
  service taking a `Net`. Not FCM: push needs Firebase, Google and a server to
  push *from*, which the direction above rules out as a requirement. Indicator
  alerts stay on the desktop — 1,460 daily bars of warm-up is not work for a
  phone, and the port has no column that would invite one.
- **Thirty minutes is the floor on a phone, and anything faster is the
  server's.** Decided 2026-08-31. The background check runs every half hour
  *when Android allows it*, and Android treats a periodic job as a suggestion —
  so a rule phrased in minutes cannot be honoured on a device however it is
  configured. Shortening the interval does not fix that; it spends battery and
  data to make the same promise less often kept, and every check names the
  tickers held.

  The consequence for anything sudden-move shaped: it is server-only, dropped
  by `expandRules` the way `indicator` is, and for the same class of reason —
  not "the phone is slow" but "the phone cannot answer this question honestly".
  A window measured in minutes, checked every thirty, is a slow alert wearing a
  fast name, and offering it would be the failure this file already names as
  the worst: a notification that never arrives looks exactly like a market that
  did not move.
- **A rule that names no symbol means every holding.** `Alert.symbol` null
  plus `portfolioId` set is the shape the setup flow's "tell me about big
  moves" switch creates, and `expandRules` resolves it against what is held at
  the moment of the check — so something bought next week is covered by a rule
  written today. Each expanded check carries its own `assetType`, taken from
  the valuation and never inferred: the filter this replaced dropped anything
  with a dot in it, which caught `ASML.AS` and missed `AMD`, sending it to
  Binance as `AMDUSDT` — a market that answers, with an unrelated token's
  price.
- **An alert records how to price itself.** `Alert.assetType` is `"crypto"` or
  `"equity"`, written when the alert is made, and the evaluator branches on it
  — Binance for coins, `makeEquitySource` for shares. It is not inferred from
  the ticker: `isEquityTicker` looks for an exchange suffix, and `AMD`, `NVDA`
  and every other US listing have none, so a guess sends them to Binance as
  `AMDUSDT` — a symbol that may answer, with an unrelated token's price.
  `alert-pricing.ts` holds the branch and `assetTypeOf` keeps the old sniff
  only as a fallback for rows written before the column.
- **A stored symbol is an asset, not a pair.** `Transaction.symbol` holds `ETH`;
  `pricingPair()` in `packages/core/src/symbols.ts` builds `ETHUSDT` for a
  request and nothing stores the result. `assetOf()` goes the other way, and
  both are idempotent so either form may be read. `Alert.symbol` is the
  documented exception — an alert addresses a Binance market, so it keeps the
  pair. `boundary.test.ts` fails the build if a quote asset is glued onto a
  symbol anywhere else.
- **An income row is a cash row attributed to a security.** `side: "income"`
  is a dividend, bank interest or a fiat staking payout: `assetType: "cash"`,
  `symbol` is the currency, `quantity` the amount, `nativePrice` 1, and
  `sourceSymbol` names the security that paid it (null for interest, which is
  paid by nothing). It **never touches a position** — not quantity, not cost
  basis, not average cost — because the income row and the shares that paid it
  name the same security, and a dividend that lowered their cost would be the
  one mistake worth guarding against. An asset *arriving* is not this: a
  staking reward or a share grant is `transfer_in`, which has carried a
  cost-basis price all along.
- **A manual transaction records what it was paid in.** `nativeCurrency` /
  `nativePrice` carry the typed figure; `addTransaction` converts to the USD
  `price` at the rate on the *trade's* date, which is why that service takes a
  `Net`. A form never converts — two screens would then disagree about a rate.
  Currency classification lives in `packages/core/src/currencies.ts` and
  nowhere else; `boundary.test.ts` fails the build on a second copy.
- API route bodies are validated with **Zod** at every entry point.
- `export const dynamic = "force-dynamic"` on routes that read live data or DB, to opt out of build-time evaluation.
