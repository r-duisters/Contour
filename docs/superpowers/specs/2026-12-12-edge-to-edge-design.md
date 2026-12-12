# Edge to edge: make the viewport be the screen

**Date:** 2026-12-12
**Status:** design, awaiting approval
**Measurements:** `docs/android-launch.md`, "The step at the handover, and why
no constant fixes it" — the numbers are not repeated here.

## Intent

Roy reported the mark stepping upwards as the app opens. It does, by about 20
device pixels on his S24, and the cause is that Android's splash centres the
mark on the **screen** while the lock centres it on the **WebView viewport** —
two different points, because 83 CSS pixels of the screen are not in the
viewport.

The step is the symptom worth fixing, but it is not the reason this is worth
doing properly. `step = (navigation bar − status bar) / 2`, so the direction
reverses between three-button and gesture navigation on the same screen. No
constant correction can be right on more than one phone in one mode. Roy asked
for the figures "for other commonly used phones" because this has to hold up
in the Play Store, and the only answer that does is to stop the two points
being different: **make the viewport the screen.**

Android 15 and above expect this of an app anyway, so it is owed to the
release regardless of the step.

## Goals

- The WebView viewport is the whole screen: `innerHeight === screen.height`,
  and `env(safe-area-inset-*)` report the real bars.
- `calc(50vh - LOCK_DISC_PX/2)` therefore *is* where Android left the mark, on
  every phone, in every navigation mode, in both orientations — by
  construction, with no measured constant anywhere in the code.
- No page draws content under a system bar.
- The system bars' icons stay legible over this app's ground.
- Correct from API 24 to 36, not only where Android 15 enforces edge-to-edge.

## Non-goals

- Re-designing any screen. Content keeps the position it has relative to the
  usable area; only the definition of "usable" changes.
- Drawing anything decorative behind the bars. The ground is already one flat
  colour; nothing is gained by bleeding artwork into them.
- Touching `apps/web`. A browser reports zero insets, so the shared screens
  must come out unchanged in behaviour there — that is a constraint, not an
  omission.
- Changing `BiometricLock`, `lock-timing.ts`, the splash drawables or the icon
  geometry. **That is the test of whether this is the right fix**: the lock's
  arithmetic is already correct and becomes correct in fact once the viewport
  it measures is the screen. Any change to it would mean this approach failed.

## Anti-goals

- A nudge constant, a per-device table, or anything read off one phone. The
  measurements exist to prove a constant cannot work, not to supply one.
- Reading the split from inside the page. `window.screenY` and
  `visualViewport.offsetTop` both report 0; an attempt to infer the insets in
  JavaScript would be a guess that happens to fit Roy's phone.

## Constraints

- `minSdkVersion` 24, `targetSdkVersion` 36.
- Capacitor 8.5. The `WebView` in `activity_main.xml` sets no
  `fitsSystemWindows`, and Capacitor applies no inset handling of its own —
  verified by reading `CapacitorWebView.java`, whose `WindowInsetsCompat`
  import is unused.
- `BRAND.md` is the design authority; `docs/android-launch.md` governs
  anything touching the launch, and must be updated by this work rather than
  left describing the old geometry.
- `packages/ui` is shared, so any change there is a change to `apps/web`.
- `scripts/lint-budget.mjs` pins 21 known lint errors; this must not raise it.

## Approaches

**A. A corrective offset on the lock disc.** Measure the step and subtract it.
Rejected on the evidence: the step's sign depends on the navigation mode, so
this fixes Roy's phone and makes gesture-navigation phones worse. It is also
unverifiable — the "right" constant differs per device, so no test could pin
it.

**B. Report the insets to the page from native code.** A plugin reads
`WindowInsetsCompat` and publishes the two numbers as CSS variables; the lock
and the shells use those. Rejected: it rebuilds `env(safe-area-inset-*)` by
hand, adds a plugin and a native/web handshake to maintain, and leaves a
window at launch where the variables are not set yet — which is precisely the
frame that has to be right.

**C. True edge-to-edge — chosen.** Opt the window into edge-to-edge for every
API level, add `viewport-fit=cover` so the page's viewport becomes the screen
and `env()` starts reporting, and give the page's own chrome
`safe-area-inset` padding. The lock's existing `50vh` arithmetic then needs no
change, because the thing it measures has become the thing Android measured.
It costs a pass over the page shells and the overlays, and it is the only
option whose correctness does not depend on a number anybody measured.

## How it works

The diagnosis, in one line: the WebView already *receives* the system bar
insets — it is the page's **initial containing block** that is inset to the
safe area, which is what `viewport-fit` controls. Hence `innerHeight` 697
against `screen.height` 780 **and** `env(safe-area-inset-*)` reading zero at
the same time: the viewport has already had the bars taken off, so there is
nothing left for CSS to report.

So three things change, and in this order:

1. **The page keeps clear of the bars first**, while the insets still read
   zero. Every change in this step is a no-op on the running app, which is why
   it goes first: nothing is broken in between.
2. **Then the viewport becomes the screen** — `viewport-fit=cover` plus an
   explicit edge-to-edge opt-in — and the padding written in step 1 starts
   carrying real values on the same frame that `50vh` starts meaning the
   screen.
3. **Then the instrument comes out** and the result is verified across a
   device matrix.

Ordering it the other way would leave a commit where content sits under the
status bar.

### Where the padding goes

On `<body>` in `apps/mobile/src/app/layout.tsx`, not on each screen. One
place, it covers the screens and the two full-screen states `providers.tsx`
renders in place of them, and `position: fixed` overlays are untouched —
which is correct, because `BiometricLock`, `TradingBackdrop` and `TabBar`
*should* span the screen. `TabBar` and `Sheet` already carry
`env(safe-area-inset-bottom)`.

The one consequence worth naming: a `<main className="min-h-screen">` inside a
padded body is 100vh tall *below* the padding, so a page shorter than the
screen gains the top inset as dead scroll. The seven shared shells therefore
take `min-h-[calc(100dvh-env(safe-area-inset-top))]`, which is identical to
`min-h-screen` wherever the inset is zero — so `apps/web` is unaffected in
fact, and a source-scan test keeps the two from drifting, in the manner
`page-shell.test.ts` already establishes for the column width.

### The open question: the keyboard

With `decorFitsSystemWindows(false)` the IME inset is no longer applied for
us. Whether the WebView still shrinks its visual viewport for the keyboard is
**not known and is not guessed here**: the plan verifies it on a real text
field, and if the keyboard covers the input, the fallback is an
`OnApplyWindowInsetsListener` applying the `ime()` bottom inset as padding to
the WebView. That is the one place this design admits it does not know the
answer in advance, and it is cheap to find out.

## Verification

Device-verified, not test-verified — `memory: the device is the acceptance
test`. The emulator (AVD `contour`, android-36) covers the matrix: both
navigation modes, both orientations, a short screen and a tall one, and a
display cutout. `adb shell dumpsys window` gives the inset values without the
app needing to paint. The signed APK goes to Roy's S24 for the real handover,
because an emulator's splash timing is not a phone's.

What proves it: `innerHeight === screen.height`, non-zero `env()`, no content
under a bar on any screen, a legible status bar, a working keyboard — and the
mark not moving at the handover, with `BiometricLock` unmodified.
