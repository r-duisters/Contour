import { describe, expect, it } from "vitest";
import { APK_PATHS, chooseApk } from "./apk";

/**
 * The route used to name one path — the debug APK — and had since it was
 * written. `docs/security-review-2026-08-30.md` H2 was closed by adding a
 * release signing config to `android/app/build.gradle`, so the fix existed in
 * the build system and not in the artefact anybody installed: "Settings → the
 * Android build" went on handing out a debug-signed, `debuggable=true` APK,
 * which is the one path that lets `run-as` read the unencrypted database
 * without root.
 *
 * These assertions are about which build is chosen and nothing else. What the
 * route does with the answer — the filename, the headers — is the route's, and
 * the point of keeping the choice out here is that it can be checked without a
 * filesystem or a `next/server` import.
 */

/** A `builtAt` over a fixed set of paths, standing in for the filesystem. */
const found = (times: Record<string, number>) => (path: string) => times[path] ?? null;

const RELEASE = APK_PATHS[0].path;
const DEBUG = APK_PATHS[1].path;

describe("chooseApk", () => {
  it("prefers the release build when there is one", () => {
    expect(chooseApk(found({ [RELEASE]: 200, [DEBUG]: 100 }))).toEqual({
      variant: "release",
      path: RELEASE,
      builtMs: 200,
    });
  });

  /**
   * The one that matters. A bench rebuild of the debug APK is the normal state
   * of this tree — `npm run android:build` is `assembleDebug` — so if recency
   * decided, the signed build would be displaced by routine work and the route
   * would quietly go back to serving a debuggable APK. Age is the staleness
   * header's business; it is not a reason to hand out the wrong build.
   */
  it("prefers the release build even when the debug one is newer", () => {
    expect(chooseApk(found({ [RELEASE]: 100, [DEBUG]: 999 }))?.variant).toBe("release");
  });

  it("falls back to the debug build, which the route has to mark as one", () => {
    expect(chooseApk(found({ [DEBUG]: 100 }))).toEqual({
      variant: "debug",
      path: DEBUG,
      builtMs: 100,
    });
  });

  it("answers null when nothing has been built", () => {
    expect(chooseApk(found({}))).toBeNull();
  });

  /**
   * The chosen build's own mtime, not the newest of the two. The route
   * compares this against the newest source file to decide `X-Build-Stale`,
   * and a release APK dated by an unrelated debug build would report itself
   * fresh while being months old.
   */
  it("carries the mtime of the build it chose", () => {
    expect(chooseApk(found({ [RELEASE]: 100, [DEBUG]: 999 }))?.builtMs).toBe(100);
  });

  it("names both paths relative to the repository root, not to apps/web", () => {
    for (const { path } of APK_PATHS) {
      expect(path.startsWith("android/")).toBe(true);
    }
  });
});
