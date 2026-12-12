import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Issue #30: "Open battery settings" landed in the *all apps* battery list.
 *
 * On a clean phone that list opens on Android Auto, Android System WebView,
 * Calendar, Camera — and the person has to scroll alphabetically to find
 * Contour before they can change anything. The guidance printed directly above
 * the button says "Settings -> Apps -> Contour -> Battery", so the button went
 * somewhere other than where the instructions pointed.
 *
 * A source scan because there is no way to assert an Android intent from a
 * test runner, and the alternative is noticing on a handset.
 */
const PLUGIN = readFileSync(
  new URL("../../../android/app/src/main/java/app/contour/local/BatteryOptimizationPlugin.java",
    import.meta.url).pathname,
  "utf8",
);

describe("the battery settings button", () => {
  it("opens Contour's own App info page", () => {
    expect(PLUGIN).toContain("ACTION_APPLICATION_DETAILS_SETTINGS");
    expect(PLUGIN).toContain('Uri.fromParts("package"');
  });

  /** The package name comes from the app, not a literal that can drift. */
  it("names the package by asking, not by spelling it out", () => {
    expect(PLUGIN).toContain("getPackageName()");
    expect(PLUGIN).not.toContain('"app.contour.standalone"');
  });

  /** Guarded, so an OEM Settings app without that page still lands somewhere. */
  it("falls back to the battery list rather than nowhere", () => {
    expect(PLUGIN).toContain("resolveActivity");
    expect(PLUGIN).toContain("ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS");
  });

  /**
   * The one-tap dialog stays out. It needs
   * REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, which Google Play restricts to
   * calling apps, safety apps, task automation and peripheral companions — a
   * price tracker is none of them, and the listing risk is not worth one tap.
   */
  it("does not reach for the permission Play would refuse", () => {
    const manifest = readFileSync(
      new URL("../../../android/app/src/main/AndroidManifest.xml", import.meta.url).pathname,
      "utf8",
    );
    // The declaration, not the mention: the manifest carries a comment saying
    // this permission used to be declared and why it is not, and that comment
    // is worth keeping.
    const declared = [...manifest.matchAll(/uses-permission android:name="android\.permission\.([A-Z_]+)"/g)]
      .map((m) => m[1]);
    expect(declared).not.toContain("REQUEST_IGNORE_BATTERY_OPTIMIZATIONS");
    expect(declared.length, "the permission list should not be empty").toBeGreaterThan(0);
  });
});
