# Before real testers: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** A tester can start with a portfolio that shows something, find out
why their alerts are late, and report a problem without leaving the app.

**Architecture:** The example portfolio is pure data in `packages/core` plus a
seeder in `packages/data` that drives the existing `DataClient` — no new write
path, no schema change, and it works on web and device unchanged. Battery
guidance is a pure lookup in `packages/core` keyed on `Build.MANUFACTURER`,
read through a new method on the plugin that already owns the battery
exemption. The report link is a URL.

**Spec:** `docs/superpowers/specs/2026-12-12-before-real-testers-design.md`

## Global Constraints

- Every price in the example data is a **real historical close**, verified
  2026-12-12. Dates and figures are copied verbatim from the table below.
- The example portfolio is its own portfolio, named **"Example portfolio"**.
  It never seeds rows into a portfolio the person made.
- Battery instruction text is phrased as guidance, never as a promise: labels
  change between OS versions and firmware updates revert the setting. Every
  manufacturer, including unknown ones, also gets the system dialog that
  `requestBatteryExemption` already opens.
- No invented settings paths. Honor and Nothing have no published guidance and
  get the generic path only.
- Nothing about a portfolio goes into a report URL — version, API level, device
  model and WebView version only.
- `packages/core` stays pure: no `fetch`, no Prisma, no `next/*`.

## The example portfolio, verbatim

| Date | Symbol | Side | Qty | Native price | Currency | assetType | sourceSymbol |
|---|---|---|---|---|---|---|---|
| 2024-05-15 | BTC | buy | 0.05 | 66274 | USD | crypto | — |
| 2024-05-15 | AAPL | buy | 12 | 187.43 | USD | equity | — |
| 2024-05-15 | NVDA | buy | 16 | 91.36 | USD | equity | — |
| 2024-11-15 | ASML.AS | buy | 3 | 635.00 | EUR | equity | — |
| 2024-11-15 | SHELL.AS | buy | 45 | 31.06 | EUR | equity | — |
| 2025-03-14 | ETH | buy | 0.8 | 2006 | USD | crypto | — |
| 2025-03-14 | MSFT | buy | 6 | 378.77 | USD | equity | — |
| 2025-09-15 | NVDA | sell | 8 | 177.75 | USD | equity | — |
| 2025-09-22 | EUR | income | 14.85 | 1 | EUR | cash | SHELL.AS |

Fees are 0 throughout: a demo should not explain a number nobody chose.

## Review Focus

- Seeding twice (the wizard run again, or a second tap) must not produce two
  example portfolios or doubled rows.
- A seed that fails halfway leaves a portfolio with some rows; the person must
  be able to delete it, and the wizard must not claim success.
- `addTransaction` converts native→USD at the *trade date's* rate over the
  network. With no network the seed fails; the wizard must say so, not hang.
- An unknown manufacturer must render the generic path, never an empty list.
- The income row must not alter the SHELL.AS position's quantity or cost basis.

---

### Task 1: The example rows, as pure data

**Files:**
- Create: `packages/core/src/example-portfolio.ts`
- Test: `packages/core/src/example-portfolio.test.ts`

**Interfaces:**
- Produces: `EXAMPLE_PORTFOLIO_NAME: string`, and
  `exampleRows(): ExampleRow[]` where `ExampleRow` structurally matches
  `NewTransactionInput`'s required fields plus `nativeCurrency`,
  `nativePrice`, `assetType`, `sourceSymbol`. Declared in core, so core does
  not import from `packages/data`.

- [ ] **Step 1: Write the failing test**

Assert, against the table above: nine rows; every `time` is a real ms
timestamp for the stated date; the two EUR rows carry `nativeCurrency: "EUR"`;
`fee` is 0 on every row; exactly one row has `side: "sell"`; exactly one has
`side: "income"` with `assetType: "cash"`, `symbol: "EUR"`, `nativePrice: 1`
and `sourceSymbol: "SHELL.AS"`; the NVDA sell quantity (8) is less than the
NVDA buy quantity (16); rows are in ascending `time` order.

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run packages/core/src/example-portfolio.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the module**

The rows exactly as tabulated. Document in the file header that the prices are
real closes verified on 2026-12-12 and must not be "tidied", because the
insights screen attributes gains to market moves that really happened.

- [ ] **Step 4: Green, then commit**

Run: `npx vitest run packages/core/src/example-portfolio.test.ts` → PASS

---

### Task 2: Seeding it through the DataClient

**Files:**
- Create: `packages/data/src/client/seed-example.ts`
- Test: `packages/data/src/client/seed-example.test.ts`

**Interfaces:**
- Consumes: Task 1's `exampleRows()`, `EXAMPLE_PORTFOLIO_NAME`.
- Produces: `seedExamplePortfolio(client: DataClient): Promise<PortfolioRef>`.

- [ ] **Step 1: Write the failing test**

Against a `DataClient` built over `MemoryStore` + `FakeNet` (the pattern
`client-contract.ts` uses): seeding creates one portfolio named
`EXAMPLE_PORTFOLIO_NAME` holding nine transactions; seeding twice returns the
*existing* portfolio and does not add a second one or duplicate rows; when
`addTransaction` rejects on the fourth row the call rejects and the portfolio
it created is removed again, so a half-seeded example is never left behind.

- [ ] **Step 2: Run it and watch it fail**

- [ ] **Step 3: Implement**

Look for an existing portfolio by that exact name before creating one. Add the
rows in order. On any rejection, delete the portfolio it created and rethrow —
`deletePortfolio` already exists.

- [ ] **Step 4: Green, then commit**

Run: `npx vitest run packages/data/src/client` → PASS

---

### Task 3: Offering it in the setup wizard

**Files:**
- Modify: `packages/ui/src/screens/SetupScreen.tsx`
- Test: `packages/ui/src/setup-example.test.ts`

**Interfaces:**
- Consumes: Task 2's `seedExamplePortfolio`.

- [ ] **Step 1: Write the failing source-scan test**

The established pattern here (`page-shell.test.ts`, `safe-area.test.ts`): no
component test stack exists. Assert `SetupScreen.tsx` imports
`seedExamplePortfolio`, that the import step offers it, and that the handler
sets an error rather than advancing when seeding rejects.

- [ ] **Step 2: Run it and watch it fail**

- [ ] **Step 3: Implement**

A third choice on the import step, beside the file picker and "Start empty":
"See it with example data". It calls `seedExamplePortfolio`, sets the
portfolio id, and advances to `alerts` — the same shape `importFile` already
has, including its error handling and its busy caption. Copy follows BRAND.md.

- [ ] **Step 4: Green, then commit**

---

### Task 4: Which phone is this, and where its battery setting lives

**Files:**
- Create: `packages/core/src/battery-guidance.ts`
- Create: `packages/core/src/battery-guidance.test.ts`
- Modify: `android/app/src/main/java/app/contour/local/BatteryOptimizationPlugin.java`
- Modify: `packages/ui/src/screens/SetupScreen.tsx` (alerts step)

**Interfaces:**
- Produces: `batteryGuidance(manufacturer: string): { brand: string; steps: string[]; caveat?: string }`
  and `BATTERY_GUIDANCE_GENERIC`. Matching is case-insensitive on
  `Build.MANUFACTURER`.
- Produces: plugin method `manufacturer()` resolving `{ manufacturer, model }`.

- [ ] **Step 1: Write the failing test**

Nine manufacturers resolve to non-empty `steps`: samsung, xiaomi, oneplus,
oppo, huawei, google, motorola, vivo, sony. Case and padding are ignored
(`"SAMSUNG"`, `" Samsung "`). An unknown manufacturer ("Fairphone", "Honor",
"Nothing", "") returns the generic guidance rather than an empty list.
Huawei and Motorola carry a `caveat`, because their documented settings are
not sufficient on their own and the app must not imply otherwise. No `steps`
entry is longer than 80 characters, so it fits a phone.

- [ ] **Step 2: Run it and watch it fail**

- [ ] **Step 3: Implement the lookup, then the plugin method**

Paths from dontkillmyapp.com, read 2026-12-12. The file header records that
they are community-reported, version-dependent, and reverted by firmware
updates — which is why the wording is "look for" and the system dialog is
always offered too.

- [ ] **Step 4: Show it on the alerts step**

Under the existing "allow background" button: the brand's steps, and the
caveat where there is one.

- [ ] **Step 5: Green, then commit**

Run: `npx vitest run packages/core/src/battery-guidance.test.ts` → PASS

---

### Task 5: Reporting a problem

**Files:**
- Modify: `packages/ui/src/AboutSection.tsx`
- Create: `packages/core/src/report-url.ts`
- Create: `packages/core/src/report-url.test.ts`
- Test: extend `packages/ui/src/about-section.test.ts`

**Interfaces:**
- Produces: `reportProblemUrl(env: { version: string; android?: string; model?: string; webView?: string }): string`

- [ ] **Step 1: Write the failing test**

The URL points at the repository's issue form, carries the version, and
URL-encodes the body. Given an env with a model and WebView version, both
appear. Given an env with neither, the URL is still valid and simply omits
them. **A row is asserted absent:** nothing resembling a holding, a ticker, a
total or a portfolio name is included — the function takes no portfolio
argument at all, which is the structural half of that guarantee.

- [ ] **Step 2: Run it and watch it fail**

- [ ] **Step 3: Implement, and add the About row**

- [ ] **Step 4: Green, then commit**

Run: `npx vitest run` → PASS

**Not in this plan:** the support email address, which Roy has not supplied
yet. It is one string in the About section when it arrives.
