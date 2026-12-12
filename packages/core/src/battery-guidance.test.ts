import { describe, expect, it } from "vitest";
import { BATTERY_GUIDANCE_GENERIC, batteryGuidance, KNOWN_BATTERY_BRANDS } from "./battery-guidance";

const COVERED = ["samsung", "xiaomi", "oneplus", "oppo", "huawei", "google", "motorola", "vivo", "sony"];

describe("where this phone hides its battery setting", () => {
  it("covers the nine manufacturers there is published guidance for", () => {
    expect([...KNOWN_BATTERY_BRANDS].sort()).toEqual([...COVERED].sort());
  });

  it("gives every covered manufacturer something to follow", () => {
    for (const make of COVERED) {
      const g = batteryGuidance(make);
      expect(g.steps.length, make).toBeGreaterThan(0);
      expect(g.brand, make).not.toBe(BATTERY_GUIDANCE_GENERIC.brand);
    }
  });

  it("does not care how Android spells the manufacturer", () => {
    for (const spelling of ["SAMSUNG", "Samsung", " samsung ", "sAmSuNg"]) {
      expect(batteryGuidance(spelling).brand).toBe(batteryGuidance("samsung").brand);
    }
  });

  /**
   * The failure to avoid is an empty list: a screen that promises
   * instructions and then shows a gap. Every unknown phone gets the generic
   * Android path, which is the one that is actually version-stable.
   */
  it("falls back rather than showing nothing", () => {
    for (const unknown of ["Fairphone", "Honor", "Nothing", "", "   ", "Nokia"]) {
      const g = batteryGuidance(unknown);
      expect(g, unknown).toEqual(BATTERY_GUIDANCE_GENERIC);
      expect(g.steps.length).toBeGreaterThan(0);
    }
  });

  /**
   * Honor and Nothing are absent on purpose. Neither has published guidance,
   * and a confidently wrong settings path is worse than none — somebody
   * follows it, does not find the screen, and concludes the app is broken.
   */
  it("invents nothing for the two brands with no published guidance", () => {
    expect(KNOWN_BATTERY_BRANDS).not.toContain("honor");
    expect(KNOWN_BATTERY_BRANDS).not.toContain("nothing");
  });

  /**
   * Huawei's PowerGenie and Motorola's battery-care service can kill
   * background work whatever these settings say, and the only documented fix
   * is uninstalling a system package over adb — not something a person with a
   * phone can do. Saying so is the difference between a limitation and a
   * broken promise.
   */
  it("admits where the instructions are not enough", () => {
    expect(batteryGuidance("huawei").caveat).toBeTruthy();
    expect(batteryGuidance("motorola").caveat).toBeTruthy();
  });

  it("says nothing extra where there is nothing extra to say", () => {
    expect(batteryGuidance("google").caveat).toBeUndefined();
  });

  /** It is read on a phone, in a narrow column. */
  it("keeps every step short enough to read on a phone", () => {
    for (const make of [...COVERED, "unknown"]) {
      for (const step of batteryGuidance(make).steps) {
        expect(step.length, `${make}: ${step}`).toBeLessThanOrEqual(80);
      }
    }
  });

  it("names a brand a person would recognise on their own phone", () => {
    expect(batteryGuidance("samsung").brand).toBe("Samsung");
    expect(batteryGuidance("google").brand).toBe("Pixel");
    expect(batteryGuidance("oneplus").brand).toBe("OnePlus");
  });
});
