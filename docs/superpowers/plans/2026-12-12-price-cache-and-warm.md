# Price Cache and Launch Warm Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The portfolio's per-row change figures survive a remount instead of blanking, bounded by a 15-minute maximum age, and the device starts fetching prices while the lock is still up.

**Architecture:** A pure cache module in `packages/core` (key, read, write, age policy) with a React hook in `packages/ui` over `localStorage`, exactly mirroring the existing `series-cache.ts` / `useCachedSeries.ts` pair, which is already keyed by portfolio *and* range. `PortfolioScreen` stops clearing its figures and derives what it draws as `fresh ?? cached ?? {}`, the way it already derives `valuation ?? cached`. Separately, a free function in `packages/data` issues the screen's own two requests at launch so they land in the data layer's cache; the device calls it when SQLite opens.

**Tech Stack:** TypeScript, React 19, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-12-price-cache-and-warm-design.md`

## Global Constraints

- `CHANGES_MAX_AGE_MS = 900_000` (15 minutes) is the only age constant, defined once in `packages/core/src/changes-cache.ts` and imported everywhere else.
- `packages/core` is pure: no React, no `localStorage`, no I/O. Storage arrives as the existing `KeyValueStore` type from `valuation-cache.ts`. `packages/core/src/boundary.test.ts` enforces this.
- A cache failure is never an error: absent, unparseable, blocked and full storage all answer `null` or do nothing. Follow `valuation-cache.ts`'s `try`/`catch` shape.
- No UI staleness marker, no dimming, no badge. The figure is drawn as if fresh or not at all.
- `warmPrices` is a free function taking a `DataClient`, **not** a method on the interface — adding a method would require a `client-contract.ts` case and bind both builds.
- The warm must never reject into the launch path and never block the entrance.
- Cache keys are unprefixed (`changes:<id>:<range>`), matching `seriesKey` and `valuationKey`; the reason is in `valuation-cache.ts`'s comment on `valuationKey`.

## Review Focus

- **A figure cached under one portfolio or range drawn under another** — the hazard the blanking existed to prevent; the hook must answer `null` until its own read for the current pair lands (Task 2).
- **A fresh answer of `{}`** — a portfolio with no period changes available is a legitimate empty answer and must not fall back to the cached map forever (Task 2).
- **Blocked or full `localStorage`** — private browsing and quota exhaustion must leave the screen working, not throw (Task 1).
- **The warm with no portfolio, no network, or a refused request** — it must resolve quietly; an unhandled rejection in the launch path is the one failure that could cost a cold start (Task 3).
- **A corrupt or legacy entry under the key** — JSON from an older shape answers `null` rather than crashing the row that reads it (Task 1).

---

### Task 1: The cache module and its age policy

**Files:**
- Create: `packages/core/src/changes-cache.ts`
- Test: `packages/core/src/changes-cache.test.ts`

**Interfaces:**
- Consumes: `KeyValueStore` and the key-naming rationale from `packages/core/src/valuation-cache.ts`; `RangeKey` from `packages/core/src/ranges.ts` (as `series-cache.ts` imports it).
- Produces:
  - `CHANGES_MAX_AGE_MS: number` (900_000)
  - `type CachedChanges = { at: number; changes: Record<string, number> }`
  - `changesKey(portfolioId: string, range: RangeKey): string`
  - `readCachedChanges(store: KeyValueStore, portfolioId: string, range: RangeKey): CachedChanges | null`
  - `writeCachedChanges(store: KeyValueStore, portfolioId: string, range: RangeKey, changes: Record<string, number>, at: number): void`
  - `usableChanges(at: number, now: number): boolean`

- [ ] **Step 1: Write the failing tests**

Model the file on `packages/core/src/series-cache.test.ts` (same fake store, same describe style). Cases, with these exact assertions:

```ts
// the key
expect(changesKey("p1", "1d")).toBe("changes:p1:1d");

// a round trip
writeCachedChanges(store, "p1", "1d", { BTC: 1.5 }, 1000);
expect(readCachedChanges(store, "p1", "1d")).toEqual({ at: 1000, changes: { BTC: 1.5 } });

// ranges and portfolios do not share an entry
writeCachedChanges(store, "p1", "1d", { BTC: 1.5 }, 1000);
expect(readCachedChanges(store, "p1", "1w")).toBeNull();
expect(readCachedChanges(store, "p2", "1d")).toBeNull();

// every failure answers null, never throws
// (absent key; "not json"; JSON.stringify({ at: "soon", changes: {} }); JSON.stringify({ at: 1 }))
expect(readCachedChanges(store, "p1", "1d")).toBeNull();

// blocked storage is not an error
const blocked = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
expect(() => writeCachedChanges(blocked, "p1", "1d", { BTC: 1 }, 1000)).not.toThrow();

// the age policy
expect(usableChanges(1000, 1000)).toBe(true);
expect(usableChanges(1000, 1000 + CHANGES_MAX_AGE_MS - 1)).toBe(true);
expect(usableChanges(1000, 1000 + CHANGES_MAX_AGE_MS)).toBe(false);
// a clock that went backwards is not a fresh figure
expect(usableChanges(2000, 1000)).toBe(false);
// a figure left over from the previous session never draws
expect(usableChanges(0, 8 * 60 * 60 * 1000)).toBe(false);
// the ceiling cannot be raised to where an overnight gap would pass:
// Roy chose "nothing at 1d rather than a figure against the wrong day", and
// this is the rule that reaches it. Raising it reopens that question.
expect(CHANGES_MAX_AGE_MS).toBeLessThanOrEqual(900_000);
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run packages/core/src/changes-cache.test.ts`
Expected: FAIL — cannot resolve `./changes-cache`.

- [ ] **Step 3: Implement the module**

Write the six exports above in `packages/core/src/changes-cache.ts`. Mirror `series-cache.ts` for structure and `valuation-cache.ts` for the validation shape — `readCachedChanges` rejects anything whose `at` is not a number or whose `changes` is absent. `usableChanges` is true iff the age is non-negative and strictly under the ceiling. Carry a file-header comment saying what the cache is for and why the ceiling exists, in the voice the two sibling modules use; include the sentence that raising the ceiling reopens the wrong-day question.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run packages/core/src/changes-cache.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/changes-cache.ts packages/core/src/changes-cache.test.ts
git commit -m "A per-range cache for the row figures, with an age the overnight case cannot pass"
```

---

### Task 2: The hook, and the screen stops blanking

**Files:**
- Create: `packages/ui/src/useCachedChanges.ts`
- Create: `packages/ui/src/useCachedChanges.test.ts`
- Modify: `packages/ui/src/screens/PortfolioScreen.tsx` (state at :114, the changes effect at :286-295, the read at :487)

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces: `useCachedChanges(portfolioId: string | null, range: RangeKey): { cached: Record<string, number> | null; remember: (portfolioId: string, range: RangeKey, changes: Record<string, number>) => void }`

- [ ] **Step 1: Write the failing test**

There is no component test stack in this repository (no testing-library, no jsdom), so test the hook's *decision* rather than its rendering: export the pure helper the hook uses to choose what to hand back, and test that. Add to `packages/ui/src/useCachedChanges.ts` an exported

```ts
export function heldChanges(
  held: { id: string; range: RangeKey; hit: CachedChanges | null } | null,
  portfolioId: string | null,
  range: RangeKey,
  now: number,
): Record<string, number> | null
```

and assert:

```ts
const hit = { at: 1000, changes: { BTC: 2 } };
// the pair must match what is being rendered
expect(heldChanges({ id: "p1", range: "1d", hit }, "p1", "1d", 1000)).toEqual({ BTC: 2 });
expect(heldChanges({ id: "p1", range: "1d", hit }, "p2", "1d", 1000)).toBeNull();
expect(heldChanges({ id: "p1", range: "1d", hit }, "p1", "1w", 1000)).toBeNull();
// nothing read yet, and nothing stored
expect(heldChanges(null, "p1", "1d", 1000)).toBeNull();
expect(heldChanges({ id: "p1", range: "1d", hit: null }, "p1", "1d", 1000)).toBeNull();
// too old to draw
expect(heldChanges({ id: "p1", range: "1d", hit }, "p1", "1d", 1000 + 900_000)).toBeNull();
```

Then, in the same new test file, two source-scan cases over `screens/PortfolioScreen.tsx`, read with `readFileSync` — the idiom `icon-buttons.test.ts` and `entrance-geometry.test.ts` use, and the only way to pin a screen's behaviour in a repository with no component test stack:

```ts
it("no longer clears the row figures before fetching", () => {
  expect(screen).not.toContain("setAssetChanges({})");
});
it("draws the fresh figures, then the cached ones, then nothing", () => {
  expect(screen).toContain("assetChanges ?? cachedChanges ?? {}");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run packages/ui/src/useCachedChanges.test.ts`
Expected: FAIL — cannot resolve `./useCachedChanges`.

- [ ] **Step 3: Implement the hook**

Copy `packages/ui/src/useCachedSeries.ts` and adapt: same `held` state, same `queueMicrotask` read with the comment explaining why, same parameters-not-closure rationale on `remember`. `cached` is `heldChanges(held, portfolioId, range, Date.now())`.

- [ ] **Step 4: Change the screen**

In `packages/ui/src/screens/PortfolioScreen.tsx`:
- `assetChanges` becomes `Record<string, number> | null`, initial `null` — null means "no fresh answer yet", and `{}` stays a legitimate fresh answer.
- Call the hook beside `useCachedSeries`: `const { cached: cachedChanges, remember: rememberChanges } = useCachedChanges(selectedId, range);`
- In the changes effect, replace `setAssetChanges({})` with `setAssetChanges(null)`, and on success call `rememberChanges(selectedId, range, d.changes)` as well as setting state. Keep the silent `catch`, and update its comment: the rows now fall back to the remembered figures rather than to nothing.
- Derive, next to `const shown = valuation ?? cached;`: `const changesShown = assetChanges ?? cachedChanges ?? {};` and read `changesShown[h.symbol]` at :487.

- [ ] **Step 5: Run the full suite, typecheck and the lint budget**

Run: `npx vitest run && npm run typecheck && node scripts/lint-budget.mjs`
Expected: all tests pass, no type errors, `Lint: 21 known errors, as expected.`

- [ ] **Step 6: Commit**

```bash
git add packages/ui/src/useCachedChanges.ts packages/ui/src/useCachedChanges.test.ts packages/ui/src/screens/PortfolioScreen.tsx
git commit -m "The row figures survive a remount: previous values until the fresh ones land"
```

---

### Task 3: The launch warm, and the egress it adds

**Files:**
- Create: `packages/data/src/client/warm-prices.ts`
- Create: `packages/data/src/client/warm-prices.test.ts`
- Modify: `apps/mobile/src/app/providers.tsx` (the ready transition, around :63-120)
- Modify: `docs/security-review-2026-08-30.md` (the egress list)
- Modify: `docs/carried-forward.md` (the entry recorded on 2026-12-12 — mark the two halves done, keep approach B)

**Interfaces:**
- Consumes: `DataClient` from `packages/data/src/client/data-client.ts`; `KEYS` and `readKey` from `packages/core/src/storage-keys.ts`; `RangeKey` from `packages/core/src/ranges.ts`.
- Produces: `warmPrices(client: DataClient, portfolioId: string, range: RangeKey): Promise<void>`

- [ ] **Step 1: Write the failing tests**

In `packages/data/src/client/warm-prices.test.ts`, against a hand-written stub client (the suite needs two methods, not a whole implementation):

```ts
// it issues the screen's own two requests
expect(calls).toEqual([["valuation", "p1"], ["changes", "p1", "1d"]]);
// a failure anywhere is swallowed — the launch path must not see a rejection
await expect(warmPrices(refusing, "p1", "1d")).resolves.toBeUndefined();
// one failing leg does not cancel the other
expect(calls).toContainEqual(["changes", "p1", "1d"]);
```

Then, in `apps/mobile/src/lib/local-client.test.ts`, the test that proves the warm is worth having — `LocalClient` over `MemoryStore` + `FakeNet`, with a portfolio and one crypto holding seeded the way that file's existing cases do:

```ts
it("leaves the screen's own requests nothing to fetch", async () => {
  await warmPrices(client, id, "1d");
  const after = net.calls.length;
  await client.getValuation(id);
  await client.getChanges(id, "1d");
  expect(net.calls.length).toBe(after);
});
```

Use whatever `FakeNet` exposes for its request log (check `packages/data/src/testing/`); if it records nothing, add a counter there rather than asserting on a mock.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run packages/data/src/client/warm-prices.test.ts apps/mobile/src/lib/local-client.test.ts`
Expected: FAIL — cannot resolve `./warm-prices`.

- [ ] **Step 3: Implement `warmPrices`**

Both requests run together (`Promise.allSettled`), every result discarded, the function resolving `void`. Carry a header comment saying what it is for, that its only product is a warm cache, and that it is a free function rather than a `DataClient` method on purpose — a method would need a contract case and would bind the web build to a capability it does not want.

- [ ] **Step 4: Call it from the device, once**

In `apps/mobile/src/app/providers.tsx`, when the store has opened and the client exists, read `readKey(KEYS.lastPortfolio)` and `readKey(KEYS.rangePortfolio)`; with no remembered portfolio, do nothing. Fire `warmPrices` without awaiting it and guard against a second run (React's development double-effect) with a ref. Comment it with the ordering constraint from the spec: pricing a portfolio means naming it, so the database open gates this and cannot overlap it.

- [ ] **Step 5: Record the egress**

Add the device's pre-authentication fetch to `docs/security-review-2026-08-30.md`'s egress list: at launch, before the person has authenticated, the device asks Binance and Yahoo for the last-seen portfolio's tickers. Say that the background runner already does this every half hour with the app closed, and that the new part is the timing, not the data.

- [ ] **Step 6: Run the full suite, typecheck and the lint budget**

Run: `npx vitest run && npm run typecheck && node scripts/lint-budget.mjs`
Expected: all pass; `Lint: 21 known errors, as expected.`

- [ ] **Step 7: Commit**

```bash
git add packages/data/src/client/warm-prices.ts packages/data/src/client/warm-prices.test.ts apps/mobile/src/lib/local-client.test.ts apps/mobile/src/app/providers.tsx docs/security-review-2026-08-30.md docs/carried-forward.md
git commit -m "Prices start arriving while the lock is still up"
```

---

### Task 4: The device build

**Files:** none — this task builds and verifies the APK.

- [ ] **Step 1: Build the signed release**

Run: `npm run build --workspace @contour/mobile && npx cap sync android && npm run android:release`
Expected: `BUILD SUCCESSFUL`, and `Found 6 Capacitor plugins for android`.

- [ ] **Step 2: Verify the change reached the bundle**

Inspect `assets/public/` inside `android/app/build/outputs/apk/release/app-release.apk` (with `python3 zipfile` — `unzip` is not installed on this machine) and confirm `changes:` appears as a cache key and `setAssetChanges({})` does not.

- [ ] **Step 3: Send it to Roy**

The entrance work established that the device is the acceptance test. Send the APK with `SendUserFile` and name the two things only his phone can answer: whether returning from an asset page still blanks the figures, and whether the portfolio is already populated when the lock releases.
