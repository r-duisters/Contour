# The Android launch sequence

Opening Contour on a phone shows the mark four times before the portfolio
appears, and for months no two of them agreed. This is what draws each one,
which parts are ours, and — the expensive part — how the sizes actually
resolve, because almost none of it works the way the declarations suggest.

Everything below was measured on a **Galaxy S24** (1080×2340, 360dp wide, so a
device pixel ratio of 3) by stepping through screen recordings frame by frame.
Where something is inferred rather than measured, it says so.

## The four pictures

| # | What draws it | Controlled by |
|---|---|---|
| 1 | The launcher icon, on the home screen and expanding as the window opens | `mipmap-anydpi-v26/ic_launcher.xml` → `@color/contour_blue` + `drawable/ic_launcher_mark.xml` |
| 2 | Android's splash screen | `AppTheme.NoActionBarLaunch` → `windowSplashScreenAnimatedIcon` = `drawable/contour_splash_icon.xml` |
| 3 | The app's own splash, while SQLite opens | `apps/mobile/src/app/providers.tsx`, `MarkTile size={SPLASH_DISC_PX}` |
| 4 | The lock screen, where the mark stays put and the market arrives behind it | `packages/ui/src/BiometricLock.tsx`, `LOCK_DISC_PX` |

All four now draw a **112dp** blue disc with the mark at 86% of it, **in the
same place** — the screen's centre. That is `MarkTile`'s rule plus the one
constraint Android does not let go of, and together they are the point of the
whole exercise: the entrance is one picture, not four that replace each other.

**Pictures 3 and 4 swapped depth on 2026-09-06.** The lock used to mount
inside `Providers`, so a cold start paid for the SQLite open (picture 3) and
then the lock's ~1.1s entrance (picture 4) *in sequence*. `BiometricLock` is
outermost now: its entrance plays while the database opens underneath, and on
a locked device picture 3 is never seen at all — it is there behind the
overlay for the case where the lock is unavailable or the open outlives the
unlock. The lock's `checking` frame is therefore the WebView's first paint,
which is what the splash release below hands over to; it draws exactly the
splash picture (ground plus centred disc, no ring, no backdrop) so the cut
stays invisible. In the same change the fingerprint prompt moved earlier:
`MIN_SPLASH_MS` is the entrance's own length — the sheet is *requested* the
moment the entrance lands and slides up while the title fades in, where it
used to wait out the title and a rest beat (~800ms of stillness) first.

## The mark does not move, and that is the rule

**Android leaves the mark at the screen's exact centre, and our first painted
frame has to be the one it handed over.** Measured on the S24: the splash disc
is 112.0dp at 3x and its centre is at (539.5, 1169.5) of 1080×2340 — dead
centre, to the pixel.

Until 2026-12-12 the lock drew its disc at `pt-[14vh]` and carried it up from
the centre with a 900ms keyframe, so the entrance was a journey of about 300px
on this screen. The journey looked well enough when the handover was perfect.
What it meant was that **the resting place and the handed-over place were
different numbers**, and every frame in between existed only to disguise that.
Anything that broke the disguise — a late splash release, a first paint slower
than the 2.5s cap, a viewport the `vh` arithmetic was not tuned for — showed
the mark jumping before any animation started.

So the lock's resting place is now the centre, written as
`calc(50vh - LOCK_DISC_PX/2)` from the constant rather than typed, and the
entrance is the *world* arriving instead of the mark: the backdrop fades up
over `GROUND_MS`, the disc brightens once with it over `BLOOM_MS` — both after
the same `HOLD_MS` — and the name follows at `ARRIVAL_MS`. Pictures 2, 3 and 4 are now the same picture.

Three consequences worth knowing:

- **The entrance is 180ms shorter** (940ms against 1,120ms), so the sheet is
  requested sooner and a thumb reaches a live sensor sooner. It was 740ms for
  one build: the ground's fade was lengthened on a device, because the ground
  it fades over is the same near-black the splash already showed, so the only
  thing that actually appears is the blue wash — and at 520ms that read as the
  background changing colour rather than as light arriving.
- **Everything in it hangs off one delay.** The ground's fade used to mount
  only once the biometry check had returned, while the bloom, the title and the
  breath counted from the lock's mount — so the bloom peaked after the wash had
  finished and read as a flash after the entrance instead of part of it. The
  backdrop is mounted from the first frame now and held invisible through
  `HOLD_MS` by the animation's `both` fill, which also keeps the `checking`
  frame identical to the splash picture. `entrance-geometry.test.ts` reads the
  source for the shared delay, because durations alone cannot see a start
  time.
- **The mark's interior still cannot animate on entry.** Anything that changes
  its shape, thickness or completeness has to begin from a state other than
  "finished", and Android has already shown it finished. A self-drawing line
  was considered and is impossible for this reason. The breath is the one
  exception, and only because its first frame — `scale(1) opacity(1)` — is the
  static icon exactly.
- **Landscape was never tuned and still is not.** `calc(50vh - 56px)` is right
  in any orientation, but the column below the disc (name, caption, unlock
  target) is laid out for portrait, and the manifest neither locks the
  orientation nor handles it specially.

## The step at the handover, and why no constant fixed it

**Measured 2026-12-12, after Roy reported the mark stepping upwards as the app
opens. Fixed the same day; the measurements stay because they are the argument
for what was done.**

The splash hands over at the screen's centre; the lock rests at
`calc(50vh - LOCK_DISC_PX/2)`, which is the centre of the **WebView viewport**.
Those are the same point only when the viewport is the screen, and it was not.

From the device (S24, three-button navigation), the WebView reported
`innerHeight` 697 against `screen.height` 780 CSS pixels: **83 CSS pixels of
the screen were not in the viewport**, split between the status bar above and
the navigation bar below. `env(safe-area-inset-*)` read zero at the same time —
not a contradiction but the same fact twice, since the viewport had already had
the bars taken off and there was nothing left for CSS to report.
`window.screenY` and `visualViewport.offsetTop` are both 0 in a WebView, so the
split could not be recovered from inside the page either.

The disc's centre lands at `top + height/2`, and the screen's is at
`height_screen/2`, so:

> **step = (navigation bar − status bar) / 2**, positive meaning the mark sits
> above where Android left it.

Which means **the direction depended on the phone and on the navigation mode**.
Measured on the Android 16 emulator at the same 1080×2340 and 480dpi:

| Navigation | Status bar | Navigation bar | Step |
|---|---|---|---|
| Three-button | 128px | 144px | **8px up** |
| Gesture | 128px | 72px | **28px down** |

The same screen, the same build, and the mark jumped the *other way* when the
person switched how they navigated. Roy's S24 with three-button navigation
works out at about 20px up — One UI's status bar is shorter than AOSP's, which
widens the gap. So no constant nudge could be right: it would have fixed one
phone in one navigation mode and moved every other case further out.

### What it actually was: Capacitor, not Android

The window was never the problem. `dumpsys window` reports the activity's frame
as the full `[0,0][1080,2340]` with `EDGE_TO_EDGE_ENFORCED`, and `targetSdk` is
36. The view tree is full-screen too — all of it except one view:

```
androidx.coordinatorlayout.widget.CoordinatorLayout{... 0,0-1080,2340}
  com.getcapacitor.CapacitorWebView{...   0,128-1080,2196}
```

Inset by exactly the status bar (128) at the top and the navigation bar
(2340−2196 = 144) at the bottom. **Capacitor was doing that, deliberately.**

Capacitor 8 always registers its own `SystemBars` plugin
(`Bridge.java` registers it unconditionally; the source is
`node_modules/@capacitor/android/.../plugin/SystemBars.java`). It installs a
window-insets listener on the WebView's parent and picks one of two
behaviours:

- **Passthrough.** The real insets reach the page, `env(safe-area-inset-*)`
  report them, the WebView fills the screen, and the plugin also injects
  `--safe-area-inset-*` custom properties. Requires a meta viewport containing
  `viewport-fit=cover` **and** a WebView at version **140 or newer**.
- **Legacy.** The plugin pads the WebView's parent by the system bars and
  injects zeroes, so the viewport is the safe area.

No build before 2026-12-12 set `viewport-fit=cover`, so every one of them took
the legacy path. **That one missing meta attribute was the whole bug.**

### What was changed, and what deliberately was not

- `apps/mobile/src/app/layout.tsx` sets `viewportFit: "cover"`. That is the
  switch. `apps/web` does not — a browser manages its own chrome.
- `apps/mobile`'s `<body>` pads `env(safe-area-inset-top)` and
  `env(safe-area-inset-bottom)`, and the nine page shells subtract the top
  inset from their own `min-h`. One place covers the screens and the two
  full-screen states `providers.tsx` renders instead of them, while leaving
  `position: fixed` overlays spanning the screen, which is what
  `BiometricLock`, `TradingBackdrop` and `TabBar` want. Guarded by
  `packages/ui/src/safe-area.test.ts`.
- `capacitor.config.ts` sets `SystemBars: { style: "DARK" }` — a dark ground,
  so the bars get light icons. This fixed a second bug: the plugin derives the
  appearance from the system's **night mode**, so a phone in light mode drew
  dark icons over this app's near-black ground.
- **`BiometricLock` was not touched**, and that is the test of the fix. Its
  `calc(50vh - LOCK_DISC_PX/2)` was always right; what changed is that `50vh`
  now measures the screen.
- **`MainActivity` does not opt the window into edge-to-edge.** This was
  written, measured, and reverted. Above API 35 Android enforces it already;
  on API 24 to 34 Capacitor's legacy branch applies *no* padding, so opting in
  there hands an older phone a full-bleed WebView reporting zero insets —
  content under the status bar. `apps/mobile/src/app/edge-to-edge.test.ts`
  pins it as something not to do, with the reason, because it is the obvious
  thing to add and it is wrong.

### What an Android 14 phone needed on top, and how it was found

The first pass concluded that a window opt-in helps at no API level, because
Capacitor's legacy branch pads nothing below API 35. True, and the wrong
conclusion: `shouldPassthroughInsets` tests the WebView version and
`viewport-fit=cover` and **carries no SDK guard at all**, while the padding
branch is guarded on 35. So an API 24-34 phone with a current WebView takes the
passthrough branch with the window still fitting the bars.

A probe on an Android 14 emulator settled what that does. It printed:

```
sdk=34  bars=0,128,0,63  decorH=2400  contentH=2209  contentTop=0
```

Both halves are true at once: the framework reports 128/63px of system-bar
inset **and** `android.R.id.content` is already 2400-128-63 tall. The page was
being handed insets for bars it was already clear of — ~73 CSS px of empty
ground, every shell that much short, and the launch step made *worse* than the
20px one being fixed, because `50vh` is half a viewport that no longer reaches
the top of the screen.

`MainActivity.optInToEdgeToEdgeWhereAndroidWillNot()` is the fix, guarded on
`SDK_INT < 35` **and** WebView major >= 140. Drop either guard and it is a bug:
without the version check, content under the status bar on an old WebView;
without the SDK check, redundant.

The emulator proves the fix negatively and that is worth saying plainly: its
WebView is 113, so the guard does not fire there and what was verified is that
**today's behaviour is unchanged** (`CapacitorWebView` still `0,0-1080,2209`).
The passthrough path itself needs a phone below API 35 with WebView >= 140,
which no image here provides.

### What this means for an older phone

Below WebView 140 the plugin keeps the legacy path, and that is correct rather
than a limitation to route around: such a WebView reports its safe-area insets
wrongly (crbug 40699457), so a full-bleed viewport there would be a layout
fault. Those devices keep exactly the old behaviour — the small step — and
gain nothing and lose nothing. WebView updates through Play independently of
the Android version, and 140 shipped in 2025, so the fix reaches almost
everything current; a device that has not updated degrades quietly.

### Measuring it on the emulator

**There is an emulator on the development machine now** — AVD `contour`,
`system-images/android-36`, and `/dev/kvm`. Two things it cannot do, both worth
knowing before trusting it:

- **Its WebView is 133**, so it runs the legacy path and cannot exercise the
  fixed one. The only installed image is `android-36/google_apis`, which has no
  Play Store and therefore no way to update WebView. The passthrough path was
  verified by reading Capacitor's source; the device is still the acceptance
  test.
- **Its database is empty**, so the app opens on the setup wizard, which
  renders no `<main>` at all — there is no page shell on it to measure until a
  portfolio is seeded. Always check *which* `<main>` you found before reading a
  measurement off one: navigating by `location.href` over CDP is a full
  document load, which trips the duplicate native SQLite connection
  `providers.tsx` documents, and then the only `<main>` on the page is the
  database-failed screen's.

What it is good for:

- `adb shell dumpsys window | grep "type=statusBars frame"`, and the same for
  `navigationBars`, give both insets in device pixels without the app needing
  to paint.
- `adb shell cmd overlay enable com.android.internal.systemui.navbar.{threebutton,gestural}`
  switches the navigation mode.
- `adb shell dumpsys activity top | grep CapacitorWebView` shows whether the
  WebView is inset, which is the one-line answer to "which path am I on".
- The page itself is reachable over the WebView's devtools socket:
  `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>` (the pid
  is in `adb shell cat /proc/net/unix`), then CDP `Runtime.evaluate` against
  the target listed at `http://localhost:9222/json`. Playwright's
  `connect_over_cdp` does **not** work — it needs browser-context management a
  WebView does not implement — so drive the page target's websocket directly.

## Where the fingerprint target sits

The unlock button is positioned against the overlay at
`bottom-[calc(10vh+env(safe-area-inset-bottom))]`, not stacked under the
caption, so the mark's resting place does not move when it appears. It was
`18vh` until 2026-12-12 and that was **too high on a Samsung**, where the
under-glass reader sits lower than that: the app was drawing a target above the
sensor the thumb was actually reaching for.

**The inset in that expression is not decoration, and it was nearly missed.**
`10vh` was measured when the viewport was the safe area, so it meant "a tenth
of the way up from the top of the navigation bar". Edge-to-edge made `vh` the
whole screen, which silently slid the button about 40px further down — the
measurement was taken on one definition of `vh` and then quietly read against
another. Adding the bottom inset back restores the distance that was actually
measured. The lesson generalises: "`BiometricLock` was not changed" is not the
same as "`BiometricLock` still does what it did", because changing what a unit
*means* changes every use of it. The disc's `50vh` wanted the new meaning; this
did not.

`10vh` above the navigation bar puts the button's centre about four fifths of
the way down the screen.
It is one number for every phone and cannot be right on all of them — **Android
exposes no sensor location to a WebView**, and a phone that reads from the back
has no on-screen location at all. The lower of the two guesses is the better
one: on a rear-reader phone the target is still within a thumb's reach, where
on an under-glass phone being too high puts it somewhere the hardware is not.

## What cannot be changed

**Android 12 and above always show a splash screen.** An app chooses what is on
it — background colour, icon, an optional icon background — and never whether it
appears. That was the explicit purpose of replacing custom splash screens with
the `SplashScreen` API. There is no attribute, no listener and no theme that
suppresses picture 2.

**The launcher's mask is the launcher's.** An adaptive icon's layers are drawn
at 108dp and cropped to at most the central 72dp, in whatever shape the
launcher prefers — a circle on Pixel, a squircle on One UI. An app cannot
choose the shape. It can only choose whether the mask cuts through artwork or
through a filled ground.

We ship a **filled blue tile** and let the launcher decide the shape. The
alternative — the app's ground with a disc in the foreground, so the mark stays
circular under any mask — was built, shipped, and rejected on sight: on One UI
it left black corners around the blue.

## How the splash icon is sized

This is the part that cost the most, so it is written out in full.

`windowSplashScreenAnimatedIcon` **is** honoured by One UI. A diagnostic build
coloured the launcher icon magenta and the splash drawable green; the home
screen came up magenta and the splash came up green. Earlier reasoning that
Samsung substitutes the launcher icon was wrong.

But the icon's **size is not taken from the drawable**. Android scales the
drawable's *visible content* to fill a 288dp canvas, then masks the result to
the inner 192dp. Three shipped builds pin this down:

| What was declared | Visible content | Predicted | Measured |
|---|---|---|---|
| disc filling its viewport | the disc | 192dp (masked from 288) | 188dp |
| disc at 89% of its viewport | the disc | 192dp (masked from 288) | 188dp |
| disc at 59%, behind an opaque circle filling the viewport | the circle | 171dp | 172dp |

The first two rows are why declaring a smaller disc changed nothing at all:
with no other opaque content, **the disc is its own content**, so it is scaled
to fill 288dp whatever fraction the file claims, and the mask shows 192 of it.

The third row is the way out. `contour_splash_icon.xml` carries an **opaque
circle in the app's own ground colour, filling the viewport**. It is invisible —
`windowSplashScreenBackground` is that same colour — but it is opaque, so it is
what Android measures, and the blue disc then keeps the fraction it declares.

The viewport is **288**, the canvas itself, so the disc's units are dp and there
is no arithmetic left to get wrong: a disc of 112 units renders at 112dp.

> Sizing against 192 instead of 288 was the last mistake in this sequence — 192
> is the *masked result*, not the canvas. It produced a 172dp disc where 112 was
> asked for.

`contour_splash.xml` (the pre-31 launch window and the recents card) composes
the same vector, and must draw it in a **288dp box** for the same reason: ask
for 112 there and a 44dp disc arrives.

The 288/192 rule was derived from three data points on one phone. It matches
`core-splashscreen`'s own `splashscreen_icon_size_no_background` (288dp) and its
410dp mask with a 109dp stroke (leaving 192dp).

**Confirmed on a second device, 2026-08-30.** An Android 16 emulator at the same
1080×2340 and 480dpi, which is AOSP rather than One UI: the splash disc measured
336×336 device pixels, centred at (539.5, 1169.5) of 1080×2340 — **exactly
112.0dp at 3x**, and exactly centred. So the rule is Android's, not Samsung's,
and the ground-circle trick that defeats the content normalisation works on
both.

## Why the launcher icon looked stale for a dozen installs

`versionCode` was a literal `1`, unchanged since the project was generated.
Samsung's launcher keys its icon cache on package plus versionCode, so **every
APK ever built looked like the same version** and the cache was never
invalidated. The home screen kept drawing an icon from an early build while the
app-open animation, which reads the icon fresh, drew the current one. The two
disagreed on screen and neither was wrong.

`android/app/build.gradle` now derives `versionCode` from minutes since
2026-01-01. It makes a build non-reproducible in that one field, which is the
point: a rebuild a launcher cannot tell apart is exactly the failure above.

## The handover from picture 2 to picture 3

The splash used to come down before the WebView had drawn anything, leaving a
gap of bare `#0a0a0a` with no mark on it. Two attempts guessed at readiness from
outside the WebView and both left a measurable hole:

- `getContentHeight() != 0` — true at the document's first layout. **120ms gap.**
- `progress == 100` plus five pre-draws — true while the renderer still has
  nothing composited. **70ms gap.**

Both had to fail: a WebView composites on its own thread, so counting the
host's frames cannot know when it has a picture. `MainActivity` now asks
`WebView.postVisualStateCallback`, which reports exactly when the document is
ready to be drawn, and releases the splash in its callback. A 2.5s cap remains
so a page that never loads cannot strand the app on the splash.

`setOnExitAnimationListener` removes the splash view outright rather than
animating it away. The default exit dissolves the splash icon over whatever is
beneath — and what is beneath is the same mark at the same size in the same
place, so the dissolve read as a flicker. A cut between identical frames is
invisible.

## Measuring it from a screen recording

The timings below predate the emulator — see "Measuring it on the emulator"
above for what that can and cannot answer — and a recording is still the only
way to measure the *handover*, because an emulator's splash timing is not a
phone's. Every number in this section came from one. `ffmpeg` is not installed either; Chrome decodes
the video instead. The method, in case it is needed again:

1. Serve the `.mp4` over the scratchpad's static server and open it in headless
   Chrome over CDP.
2. Seek a `<video>` element to fixed timestamps, `drawImage` each frame onto a
   canvas, and either tile them into a contact sheet or read pixels back.
3. Measure the disc by scanning one horizontal line for the extent of blue
   pixels; divide by the device pixel ratio to get dp.
4. Sample the centre pixel's colour to tell a gap (`#0a0a0a`) from a mark.

Colour is the sharpest instrument here. Giving each candidate drawable a
deliberately wrong colour answered in one launch a question that several rounds
of reasoning had got wrong twice.

## What holds it

- `scripts/icon-artwork.test.ts` — the splash icon keeps its ground circle and
  renders its disc at `LOCK_DISC_PX` against the 288dp canvas; the adaptive
  background stays the blue; the foreground stays the mark alone; the round and
  square legacy bitmaps are not the same file again.
- `packages/ui/src/lock-timing.test.ts` — the entrance fits inside the splash it
  plays over, the bloom finishes inside the ground, and `SPLASH_DISC_PX` still
  agrees with `LOCK_DISC_PX`.
- `packages/ui/src/entrance-geometry.test.ts` — the mark's resting place is the
  centre line, written from `LOCK_DISC_PX`; nothing travels; the app's own
  splash centres the same way; and the bloom is invisible when reduced motion
  suppresses its animation. It reads the source, because there is no component
  test stack here — and because the entrance it replaced would fail no other
  test if it came back.
- `packages/ui/src/safe-area.test.ts` — `apps/mobile`'s `<body>` still pads
  both insets and all nine page shells still subtract the top one. Either half
  alone is useless: padding with no inset to read does nothing, and an inset
  nobody pads puts content under a bar.
- `apps/mobile/src/app/edge-to-edge.test.ts` — the meta viewport still says
  `viewport-fit=cover`, which is the single attribute the whole fix rests on;
  the bars are still told they sit on a dark ground; and `MainActivity` still
  does **not** opt the window into edge-to-edge, which is the plausible-looking
  addition that breaks API 24 to 34.
- `scripts/generate-icons.mjs` is the only place the mark's geometry is drawn.
  Both Android vectors are generated from it; the tests read the generated
  files, not the generator, because a commit that edits the generator without
  running it is the regression worth catching.

The ground circle is the one thing here that is invisible by design. Nothing
but its test would notice it going.
