# Edge to edge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the WebView's viewport the whole screen, so the lock's existing
`calc(50vh - LOCK_DISC_PX/2)` is the point Android's splash hands the mark
over at, on every phone and in every navigation mode.

**Architecture:** Three commits in a deliberate order. First the page keeps
clear of the system bars while `env(safe-area-inset-*)` still report zero — a
no-op on the running app. Then the viewport becomes the screen, and that
padding starts carrying real values on the same frame `50vh` starts meaning
the screen. Then the diagnostic comes out and the result is verified across a
device matrix. `BiometricLock` is not touched; if it needs touching, the
approach has failed.

**Tech Stack:** Capacitor 8.5 / Android (Java, minSdk 24, targetSdk 36),
Next.js static export, Tailwind v4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-edge-to-edge-design.md`

## Global Constraints

- `minSdkVersion` 24, `targetSdkVersion` 36, `compileSdkVersion` 36.
- `apps/web` must come out behaviourally unchanged: a browser reports zero
  insets, and every expression written here must reduce to today's value at
  zero.
- `BiometricLock.tsx`, `lock-timing.ts`, the splash drawables and the icon
  geometry are out of scope except for deleting the `LaunchMetrics` mount.
- `BRAND.md` is the design authority. Minimum type size is 11px; no new
  colour, spacing or type values.
- `docs/android-launch.md` must be read before touching `MainActivity`'s
  launch handling, and updated by Task 3.
- `scripts/lint-budget.mjs` pins 21 lint errors. The count must not rise.
- Run the suite with `npx vitest run` from the repository root.
- Never test against `apps/web/prisma/dev.db` or `/data/contour.db`.
- Do not commit `docker-compose.yml`, `docker-compose.yml.backup-20261119-autoheal`
  or `android/keystore.properties`.

## Review Focus

The input classes the spec implies but no task's tests exercise:

1. **Landscape.** The status bar inset moves to the side and the navigation
   bar may too. A shell padded only at the top is still correct, but a page
   whose content reaches the left edge is not. Task 3's matrix covers it.
2. **A display cutout.** `env(safe-area-inset-top)` grows well past a status
   bar's height on a punch-hole phone in landscape. Covered by Task 3.
3. **The software keyboard.** With `decorFitsSystemWindows(false)` the IME
   inset is no longer applied for us; whether the WebView still shrinks its
   visual viewport is unknown. Task 2 step 7 tests it on a real field and
   names the fallback.
4. **A short screen.** `min-h-[calc(100dvh-env(safe-area-inset-top))]` on a
   540px-tall screen must not clip the tab bar. Covered by Task 3.
5. **`apps/web` in a desktop browser.** Every expression must reduce to
   today's value when the insets are zero. Task 1 step 5 asserts this by
   reading the computed values, not by reasoning about them.

---

### Task 1: The page keeps clear of the bars

A no-op on the running app — `env(safe-area-inset-*)` are zero until Task 2 —
and that is the point: there is no commit in which content sits under a bar.

**Files:**
- Modify: `apps/mobile/src/app/layout.tsx` (the `<body>` className)
- Modify: `packages/ui/src/screens/PortfolioScreen.tsx:358`,
  `InsightsScreen.tsx:249`, `AssetScreen.tsx:397`, `LedgerScreen.tsx:237`,
  `MarketsScreen.tsx:156`, `IndexScreen.tsx:54`, `SettingsScreen.tsx:82`
- Modify: `apps/mobile/src/app/more/page.tsx:25`,
  `apps/mobile/src/app/alerts/page.tsx:171`
- Test: `packages/ui/src/safe-area.test.ts` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: the exact token `min-h-[calc(100dvh-env(safe-area-inset-top))]`,
  used verbatim by every page shell, and a `<body>` that pads both insets.
  Task 2 relies on nothing but these being already in place.

- [ ] **Step 1: Write the failing test**

Create `packages/ui/src/safe-area.test.ts`. It is a source scan, in the manner
of `page-shell.test.ts` — there is no component test stack in this repository.
Open with a doc comment saying why the token exists: a `min-h-screen` shell
inside a body padded by the top inset is 100vh tall *below* the padding, so a
short page gains the inset as dead scroll, and the subtraction is identical to
`min-h-screen` wherever the inset is zero.

```ts
const SHELL_MIN_H = "min-h-[calc(100dvh-env(safe-area-inset-top))]";

const SHELLS = [
  "packages/ui/src/screens/PortfolioScreen.tsx",
  "packages/ui/src/screens/InsightsScreen.tsx",
  "packages/ui/src/screens/AssetScreen.tsx",
  "packages/ui/src/screens/LedgerScreen.tsx",
  "packages/ui/src/screens/MarketsScreen.tsx",
  "packages/ui/src/screens/IndexScreen.tsx",
  "packages/ui/src/screens/SettingsScreen.tsx",
  "apps/mobile/src/app/more/page.tsx",
  "apps/mobile/src/app/alerts/page.tsx",
];
```

Three assertions:

```ts
it.each(SHELLS)("%s subtracts the top inset from its shell height", (file) => {
  expect(read(file)).toContain(SHELL_MIN_H);
});

it.each(SHELLS)("%s has no bare min-h-screen left on a <main>", (file) => {
  for (const m of read(file).matchAll(/<main[^>]*className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
    expect(m[1] ?? m[2]).not.toMatch(/\bmin-h-screen\b/);
  }
});

it("the device body pads both insets", () => {
  const body = /<body\s+className="([^"]*)"/.exec(read("apps/mobile/src/app/layout.tsx"))?.[1];
  expect(body, "apps/mobile's <body> has lost its className").toBeTruthy();
  expect(body).toContain("pt-[env(safe-area-inset-top)]");
  expect(body).toContain("pb-[env(safe-area-inset-bottom)]");
});
```

Reuse `page-shell.test.ts`'s `read` helper verbatim (same relative depth).

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run packages/ui/src/safe-area.test.ts`
Expected: FAIL — 19 failures, each reporting the missing token.

- [ ] **Step 3: Add the token to the nine shells**

In each `<main>` className, replace `min-h-screen` with
`min-h-[calc(100dvh-env(safe-area-inset-top))]`. Change nothing else — not the
`md:min-h-[calc(100vh-3.5rem)]` that five of them carry (it wins at `md`,
where there is no phone), not the padding, not the width.

- [ ] **Step 4: Pad the device body**

In `apps/mobile/src/app/layout.tsx`, the `<body>` className becomes:

```
min-h-full flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]
```

Add a comment above it: the padding is here rather than on each screen because
one place covers the screens *and* the two full-screen states `providers.tsx`
renders instead of them, while leaving `position: fixed` overlays alone —
`BiometricLock`, `TradingBackdrop` and `TabBar` are meant to span the screen,
and `TabBar` and `Sheet` already pad their own bottom inset. Note that
Tailwind's `box-sizing: border-box` keeps the padding inside `min-h-full`, so
the body does not overflow.

- [ ] **Step 5: Prove `apps/web` is unchanged at zero insets**

Run: `npm run build` then `npm run start -- -p 3001`, open
`http://localhost:3001/portfolio`, and in the console read:

```js
getComputedStyle(document.querySelector("main")).minHeight
```

Expected: the same pixel value as `window.innerHeight` — the subtraction
reduces to `100dvh` because the inset is zero. Also confirm the body has no
padding (`getComputedStyle(document.body).paddingTop === "0px"`), since
`apps/web`'s layout was not touched. Stop the server.

- [ ] **Step 6: Run the full suite and the lint budget**

Run: `npx vitest run && npm run typecheck && node scripts/lint-budget.mjs`
Expected: all green; the budget reports 21 and does not fail.

- [ ] **Step 7: Commit**

```bash
git add packages/ui/src/safe-area.test.ts packages/ui/src/screens apps/mobile/src/app/layout.tsx apps/mobile/src/app/more/page.tsx apps/mobile/src/app/alerts/page.tsx
git commit -m "Keep every page clear of the system bars, before there are any"
```

---

### Task 2: The viewport becomes the screen

**Files:**
- Modify: `android/app/src/main/java/app/contour/local/MainActivity.java`
- Modify: `apps/mobile/src/app/layout.tsx` (the `viewport` export)
- Test: `apps/mobile/src/app/edge-to-edge.test.ts` (create)

**Interfaces:**
- Consumes: Task 1's padded body and shell heights.
- Produces: a page whose `innerHeight === screen.height` and whose
  `env(safe-area-inset-*)` report the real bars. Task 3 verifies against this
  and deletes the instrument that reads it.

**Read `docs/android-launch.md` before this task** — it governs
`MainActivity`'s launch handling, and the splash hold in
`holdSplashUntilWebViewPaints` must keep working unchanged.

- [ ] **Step 1: Write the failing test**

Create `apps/mobile/src/app/edge-to-edge.test.ts`. A source scan again, for
the two halves that have to agree. Resolve paths the way its neighbour
`runner-wiring.test.ts:17` already does — `join(new URL("../../../../",
import.meta.url).pathname)` is the repository root from this directory, which
is one level deeper than `page-shell.test.ts`'s `../../../` — the native opt-in is worthless without
`viewport-fit=cover`, and `cover` without the opt-in is worthless below
Android 15. Say that in the doc comment.

```ts
it("the window draws behind the system bars", () => {
  const src = read("android/app/src/main/java/app/contour/local/MainActivity.java");
  expect(src).toContain("WindowCompat.setDecorFitsSystemWindows(getWindow(), false)");
});

it("the page's viewport is the screen, not the safe area", () => {
  const src = read("apps/mobile/src/app/layout.tsx");
  expect(src).toMatch(/viewportFit:\s*"cover"/);
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run apps/mobile/src/app/edge-to-edge.test.ts`
Expected: FAIL — both assertions.

- [ ] **Step 3: Opt the window into edge-to-edge**

In `MainActivity`, add a private method `drawBehindTheSystemBars()` and call
it from `onCreate` after `super.onCreate(...)`, alongside
`recoverFromRendererDeath()` and the rest. It does three things:

```java
WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
    getWindow().setStatusBarColor(Color.TRANSPARENT);
    getWindow().setNavigationBarColor(Color.TRANSPARENT);
}
WindowInsetsControllerCompat bars =
    WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
bars.setAppearanceLightStatusBars(false);
bars.setAppearanceLightNavigationBars(false);
```

Imports: `android.graphics.Color`, `androidx.core.view.WindowCompat`,
`androidx.core.view.WindowInsetsControllerCompat`.

The doc comment carries the three reasons, because none is guessable from the
code: the explicit opt-in is for API 24–34, where Android does not enforce
what it enforces from 35; the two colour setters are deprecated at 35 and are
exactly why they are guarded rather than deleted; and the appearance flags are
`false` because this app's ground is `#0a0a0a` and light icons are the legible
ones over it. Note that this does **not** change where the mark is drawn —
`50vh` is now the screen, which is what makes the handover exact.

- [ ] **Step 4: Let the page see the screen**

In `apps/mobile/src/app/layout.tsx`, add to the `viewport` export:

```ts
viewportFit: "cover",
```

Comment it: the WebView already receives the bar insets — it was the page's
initial containing block that was inset to the safe area, which is what
`viewport-fit` controls. That is how `innerHeight` could be 697 against a
780px screen while `env(safe-area-inset-*)` read zero at the same time.
`apps/web`'s layout deliberately does not get this.

- [ ] **Step 5: Run the test and the suite**

Run: `npx vitest run && npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Verify the geometry on the emulator**

Build and install, then read the `LaunchMetrics` readout (still mounted — it
is the instrument for this task and comes out in Task 3):

```bash
npm run build --workspace @contour/mobile && npx cap sync android
cd android && ./gradlew assembleDebug && adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Expected, in three-button navigation at dpr 3: `inner 780 screen 780`, and
`safe t43 b48` (128 and 144 device pixels over dpr 3). The decisive assertion
is **`inner === screen`**; before this task it was 697 against 780.

Then switch modes and read it again:

```bash
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural
```

Expected: `inner 780 screen 780` still, with `safe t43 b24`. The viewport does
not change with the navigation mode any more — only the inset does, which is
the whole point.

- [ ] **Step 7: Verify the keyboard — the one unknown**

Open the ledger's add-transaction form and tap the quantity field.

Expected: the focused field stays visible above the keyboard.

**If it does not** — the WebView no longer shrinks its visual viewport,
because `decorFitsSystemWindows(false)` stopped the IME inset being applied
for us — then add, in the same method, an `OnApplyWindowInsetsListener` on the
bridge's WebView that applies `WindowInsetsCompat.Type.ime()`'s bottom inset
as the view's bottom padding and returns the insets unconsumed. Ledger it as a
ruling with what it cost, and re-run step 6 afterwards: padding the view
changes `innerHeight`, so the geometry assertion has to hold again with the
keyboard down.

- [ ] **Step 8: Commit**

```bash
git add android/app/src/main/java/app/contour/local/MainActivity.java apps/mobile/src/app/layout.tsx apps/mobile/src/app/edge-to-edge.test.ts
git commit -m "Make the viewport the screen, so 50vh is where Android left the mark"
```

---

### Task 3: Take the instrument out, and prove it across phones

**Files:**
- Delete: `packages/ui/src/LaunchMetrics.tsx`
- Modify: `packages/ui/src/BiometricLock.tsx` (the import and the one mount)
- Modify: `docs/android-launch.md` (the measured section)
- Modify: `docs/carried-forward.md` (clear the entry if one remains)

**Interfaces:**
- Consumes: Task 2's verified geometry.
- Produces: nothing further depends on this.

- [ ] **Step 1: Remove the diagnostic**

Delete `packages/ui/src/LaunchMetrics.tsx`. In `BiometricLock.tsx`, remove the
`import LaunchMetrics from "./LaunchMetrics";` line and the
`{/* TEMPORARY: launch-geometry readout. Remove with LaunchMetrics.tsx. */}`
comment with its `<LaunchMetrics />` below it. Change nothing else in that
file — in particular not the `paddingTop: calc(50vh - LOCK_DISC_PX/2)`, which
is now correct by construction.

- [ ] **Step 2: Confirm nothing referenced it**

Run: `grep -rn "LaunchMetrics" --include=*.ts --include=*.tsx . | grep -v node_modules`
Expected: no output.

Run: `npx vitest run && npm run typecheck && node scripts/lint-budget.mjs`
Expected: all green, budget 21.

- [ ] **Step 3: Verify the matrix on the emulator**

Build and install a release-shaped APK, then walk every screen — portfolio,
asset, markets, index, insights, ledger, settings, more, alerts, the setup
flow — in each of these configurations. `adb shell dumpsys window | grep
"type=statusBars frame"` and the same for `navigationBars` records the insets
for each row.

| Configuration | How |
|---|---|
| Three-button, portrait | `cmd overlay enable …navbar.threebutton` |
| Gesture, portrait | `cmd overlay enable …navbar.gestural` |
| Gesture, landscape | `adb shell settings put system user_rotation 1` |
| Short screen | `adb shell wm size 1080x1920` |
| Display cutout | `adb shell cmd overlay enable com.android.internal.display.cutout.emulation.double` |

Expected, in every row: no content under a bar, the tab bar fully visible and
tappable, the status bar's icons legible over the ground, and no page shorter
than the screen scrolling. Reset with `adb shell wm size reset` and
`adb shell settings put system user_rotation 0`.

- [ ] **Step 4: Rewrite the launch doc's measured section**

In `docs/android-launch.md`, the section "The step at the handover, and why no
constant fixes it" keeps its measurements — they are the argument for what was
done — and gains what was done and when, so a future reader does not go
hunting for a step that no longer exists. Say plainly: the viewport is the
screen now, `env(safe-area-inset-*)` report the bars, the padding lives on
`apps/mobile`'s `<body>` and the shells subtract the top inset, and
`BiometricLock` was not changed because it never needed to be. Keep the
emulator paragraph; it is how the next person measures.

- [ ] **Step 5: Commit**

```bash
git add -A packages/ui/src docs/
git commit -m "The step is gone; take the ruler off the screen"
```

- [ ] **Step 6: Build the signed APK for the device**

The emulator proves the geometry; it does not prove the handover, because its
splash timing is not a phone's. Build the signed release and hand it to Roy to
install on the S24, with what to look for: **the mark must not move at all**
between the system splash and the lock, in both navigation modes.

```bash
cd android && ./gradlew assembleRelease
```
