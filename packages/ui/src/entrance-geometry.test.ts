import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCK_DISC_PX } from "./lock-timing";

/**
 * Where the mark is when the app's own screen first paints.
 *
 * Android's splash leaves the mark at the screen's exact centre, and that
 * frame is what our first paint replaces. Draw it anywhere else and the
 * handover is a jump — before a single frame of animation, and in the one
 * place `docs/android-launch.md` spent its whole argument making seamless.
 *
 * `lock-timing.test.ts` can check the clock but not the geometry: there is no
 * component test stack in this repository, and no emulator here. So this reads
 * the source, which is worth more than it looks — the entrance it replaced put
 * the disc at `pt-[14vh]` and carried it up with a keyframe, and nothing in
 * any suite would have objected to that coming back.
 */
const LOCK = join(__dirname, "BiometricLock.tsx");
const SPLASH = join(__dirname, "..", "..", "..", "apps", "mobile", "src", "app", "providers.tsx");

describe("the mark's resting place", () => {
  const lock = readFileSync(LOCK, "utf8");

  it("is the centre line, written from the disc's own size", () => {
    // The expression, not its value: a typed 56 would drift the moment the
    // disc's size changed, and the handover would jump by the difference.
    expect(lock).toContain("calc(50vh - ${LOCK_DISC_PX / 2}px)");
  });

  it("lands the centre on a whole pixel", () => {
    // An odd diameter puts the disc's own centre on a half pixel, which blurs
    // the one frame that has to match Android's exactly.
    expect(LOCK_DISC_PX % 2).toBe(0);
  });

  it("is not a fraction of the viewport the splash knows nothing about", () => {
    expect(lock).not.toMatch(/pt-\[\d+vh\]/);
  });

  it("is not travelled to", () => {
    // Either of these means something carries the mark across the screen
    // again, and the picture it leaves is the one Android handed us.
    expect(lock).not.toContain("lock-settle");
    expect(lock).not.toMatch(/translateY\(calc\(/);
  });

  it("is the same place on the app's own splash, so the two frames agree", () => {
    expect(readFileSync(SPLASH, "utf8")).toContain("items-center justify-center");
  });
});

describe("the bloom", () => {
  const lock = readFileSync(LOCK, "utf8");

  it("is invisible when its animation is suppressed", () => {
    // `.lock-anim { animation: none !important }` under reduced motion. Without
    // a base of 0 the stronger glow would simply sit there, permanently, on
    // exactly the screens that asked for less.
    const bloom = lock.slice(lock.indexOf("lock-bloom"), lock.indexOf("lock-bloom") + 1200);
    expect(bloom).toContain("opacity: 0");
  });

  it("brightens the glow behind the disc, not the disc's own shadow", () => {
    // Animating `box-shadow` repaints on the CPU every frame, during the worst
    // second of the app's life for that. The bloom animates opacity instead.
    expect(lock).not.toMatch(/animation:[^;]*box-shadow/);
    expect(lock).toMatch(/@keyframes lock-bloom[\s\S]{0,160}opacity/);
  });
});
