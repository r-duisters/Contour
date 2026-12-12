import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * What makes the page's viewport the whole screen — and who actually owns it.
 *
 * The app draws its mark at `calc(50vh - LOCK_DISC_PX/2)` because that is
 * where Android's splash leaves it: the centre of the screen. It was not the
 * centre of the screen. The WebView's viewport was the **safe area**, 83 CSS
 * pixels shorter than the screen on an S24, so the mark stepped by
 * `(navigation bar − status bar) / 2` at the handover — upwards on
 * three-button navigation, downwards on gestures, on the same phone.
 * `docs/android-launch.md` has the measurements.
 *
 * The thing that was not obvious, and is the reason this file exists rather
 * than a line in `MainActivity`: **Capacitor owns this, not us.** Capacitor 8
 * always registers its own `SystemBars` plugin, which installs a window-insets
 * listener on the WebView's parent and picks one of two behaviours:
 *
 * - **Passthrough** — the real insets reach the page, `env(safe-area-inset-*)`
 *   report them, and the WebView fills the screen. Requires a meta viewport
 *   containing `viewport-fit=cover` **and** a WebView at version 140 or newer.
 * - **Legacy** — the plugin pads the WebView's parent by the system bars and
 *   injects zeroes, so the viewport is the safe area. This is what every build
 *   before this one got, because none of them set `viewport-fit=cover`.
 *
 * So `cover` is the whole switch, and it is a switch on Capacitor's
 * behaviour rather than on the browser's. The legacy path is not a bug to
 * route around either: below WebView 140 a full-bleed WebView reports its
 * safe-area insets wrongly (crbug 40699457), so padding the parent is the
 * only safe answer there, and a device on an old WebView keeps exactly
 * today's behaviour — the small step — rather than getting content under its
 * status bar.
 *
 * A source scan: the geometry cannot be exercised off a device, and the
 * emulator on this machine ships WebView 133, so it runs the legacy path and
 * cannot prove the fixed one. The companion assertion — that the padding
 * those insets feed is in place — is `packages/ui/src/safe-area.test.ts`.
 */

const ROOT = join(new URL("../../../../", import.meta.url).pathname);
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("the viewport is the screen", () => {
  it("the page asks for the whole screen", () => {
    expect(read("apps/mobile/src/app/layout.tsx"), "without viewport-fit=cover Capacitor keeps the viewport at the safe area")
      .toMatch(/viewportFit:\s*"cover"/);
  });

  /**
   * Asserted because the alternative is invisible: the bars would simply be
   * illegible on a phone whose system theme is light, and only on such a
   * phone.
   */
  it("the bars are told they sit on a dark ground", () => {
    const config = read("capacitor.config.ts");
    const block = /SystemBars:\s*\{([^}]*)\}/.exec(config)?.[1];
    expect(block, "the SystemBars plugin config has gone").toBeTruthy();
    expect(block, 'style must be DARK — a dark ground, so the icons are light')
      .toMatch(/style:\s*"DARK"/);
  });

  /**
   * The two must not both try to own the window.
   *
   * `MainActivity` opting the window into edge-to-edge looks like the obvious
   * companion to `cover`, and the unguarded form is a regression: on API 24 to
   * 34 Capacitor's legacy branch applies no padding at all
   * (`SystemBars.java` guards `v.setPadding(...)` on `VANILLA_ICE_CREAM`), so
   * an older phone with an older WebView would get a full-bleed WebView
   * reporting zero insets — content under the status bar. Above API 35 Android
   * enforces edge-to-edge already and the call is redundant.
   *
   * **This is narrower than "never".** `shouldPassthroughInsets` carries no SDK
   * guard, so an API 24-34 phone with a *current* WebView takes the
   * passthrough branch while the window still fits the system bars — and
   * Android 14 with an up-to-date WebView is a very common phone. Whether that
   * double-counts is unsettled: it depends on whether non-zero system-bar
   * insets are dispatched under `decorFitsSystemWindows(true)` on R+, which
   * needs an API 30-34 device with WebView >= 140 to answer and cannot be
   * reproduced on this machine (the only emulator image ships WebView 133).
   * `docs/carried-forward.md` carries the check. If it does double-count, the
   * fix is an opt-in guarded on *both* `SDK_INT < 35` and the WebView version
   * — so this assertion forbids the unguarded call, which is wrong at every
   * API level, and not the mechanism.
   */
  it("MainActivity does not fight Capacitor for the window", () => {
    const src = read("android/app/src/main/java/app/contour/local/MainActivity.java");
    expect(src, "see this test's comment: this breaks API 24-34 on older WebViews")
      .not.toContain("setDecorFitsSystemWindows");
    expect(src, "the bars' appearance belongs in capacitor.config.ts, which survives a configuration change")
      .not.toContain("setAppearanceLight");
  });

  /**
   * `apps/web` must not get `cover`: a browser manages its own chrome, and
   * opting its pages into the display cutout would put content under a notch
   * for nothing.
   */
  it("apps/web keeps the browser's own viewport", () => {
    expect(read("apps/web/src/app/layout.tsx")).not.toMatch(/viewportFit/);
  });
});
