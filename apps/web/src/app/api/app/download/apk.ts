/**
 * Which built APK the download route hands out.
 *
 * Separate from `route.ts` because the choice is the part worth testing and
 * the route is a wrapper — and because a module that resolves paths against
 * the repository root drags `@/lib/repo-root` in with it, which is the
 * ambiguous alias the test runner deliberately cannot see. Paths here are
 * relative to the repository root; the caller joins them.
 *
 * **Why this exists at all.** The route named one path, the debug APK, from
 * the day it was written. `docs/security-review-2026-08-30.md` H2 — a
 * debug-signed, `debuggable=true` build — was answered by adding a release
 * signing config to `android/app/build.gradle`, so the fix lived in the build
 * system while the artefact anybody actually installed through "Settings → the
 * Android build" was unchanged. `debuggable` is what lets `adb shell run-as
 * app.contour.standalone` read the app's private data, the unencrypted
 * database included, on a phone with USB debugging on and no root. It is also
 * the likeliest mechanism behind issue #21, where the first signed release
 * would not install over a debug build: one signing-key collision, seen from
 * two ends.
 */

export type Variant = "release" | "debug";

export type Build = {
  variant: Variant;
  /** Relative to the repository root. */
  path: string;
  /** The chosen file's own mtime, in ms. */
  builtMs: number;
};

/**
 * In preference order, and the order is the whole policy: a signed build wins
 * whenever one exists, however old it is.
 *
 * Recency deliberately does not decide. `npm run android:build` is
 * `assembleDebug`, so a fresh debug APK is the ordinary state of a working
 * tree — if the newer file won, routine bench work would silently put a
 * debuggable build back on the download link. Age is what `X-Build-Stale`
 * already reports; it is not a reason to serve the wrong build.
 */
export const APK_PATHS: readonly { variant: Variant; path: string }[] = [
  { variant: "release", path: "android/app/build/outputs/apk/release/app-release.apk" },
  { variant: "debug", path: "android/app/build/outputs/apk/debug/app-debug.apk" },
] as const;

/**
 * The best build present, or null if nothing has been built.
 *
 * `builtAt` answers a path's mtime in ms, or null when it is not there — the
 * filesystem, injected, so the policy above can be checked without one.
 */
export function chooseApk(builtAt: (path: string) => number | null): Build | null {
  for (const { variant, path } of APK_PATHS) {
    const builtMs = builtAt(path);
    if (builtMs !== null) return { variant, path, builtMs };
  }
  return null;
}
