import { describe, expect, it } from "vitest";
import {
  ARRIVAL_MS,
  BREATH_DELAY_MS,
  LOCK_DISC_PX,
  MIN_SPLASH_MS,
  SETTLE_SCALE,
  SPLASH_DISC_PX,
  SETTLE_DELAY_MS,
  SETTLE_MS,
  TITLE_DELAY_MS,
  remainingSplash,
  splashFloor,
} from "./lock-timing";

describe("remainingSplash", () => {
  it("owes the whole second when the check returned instantly", () => {
    expect(remainingSplash(1_000, 1_000)).toBe(MIN_SPLASH_MS);
  });

  it("owes only the balance when the check already took time", () => {
    // 400ms spent deciding is 400ms off the splash, not another full one.
    expect(remainingSplash(1_000, 1_400)).toBe(MIN_SPLASH_MS - 400);
  });

  it("owes nothing once the splash has already been served", () => {
    expect(remainingSplash(1_000, 1_000 + MIN_SPLASH_MS + 1)).toBe(0);
  });

  it("owes nothing rather than a negative wait", () => {
    expect(remainingSplash(1_000, 99_999)).toBe(0);
  });

  it("owes the full delay when the clock moves backwards", () => {
    // An NTP correction mid-launch must not be read as "the splash is done".
    expect(remainingSplash(5_000, 1_000)).toBe(MIN_SPLASH_MS);
  });
});

/**
 * The entrance has to finish inside the splash it plays over.
 *
 * The two used to be unrelated numbers — a 380ms travel and a 320ms fade under
 * a flat 1,000ms wait — so the mark reached its place at 700ms and the screen
 * then sat still. Raising either half without the other would just as easily
 * have put the system's fingerprint sheet over a mark still in flight, and
 * nothing would have failed. Now the wait is the sum, and these check that it
 * stays one.
 */
describe("the entrance fits the splash", () => {
  it("requests the prompt the moment the mark lands, and not a frame before", () => {
    // Waiting longer than the travel is dead time: the sheet spends its own
    // quarter second sliding up, and the title fades in underneath it. Waiting
    // *less* puts the sheet over a mark still in flight — the original bug.
    expect(MIN_SPLASH_MS).toBe(SETTLE_DELAY_MS + SETTLE_MS);
  });

  it("starts the name only once the mark has stopped moving", () => {
    expect(TITLE_DELAY_MS).toBe(SETTLE_DELAY_MS + SETTLE_MS);
  });

  it("holds the mark still before moving it", () => {
    expect(SETTLE_DELAY_MS).toBeGreaterThan(0);
  });
});

/**
 * The entrance's two disc sizes, and the one that is not ours to choose.
 *
 * `SPLASH_DISC_PX` is whatever Android's splash icon canvas renders at; the
 * app matches it so the handover shows the same picture. If someone "tidies"
 * the app's splash back to 112 to match the lock, the jump of two fifths comes
 * back and nothing else would notice.
 */
describe("the entrance's geometry", () => {
  it("shrinks the mark by exactly the difference between the two sizes", () => {
    expect(SETTLE_SCALE).toBeCloseTo(SPLASH_DISC_PX / LOCK_DISC_PX, 10);
  });

  it("has nothing left to shrink, because every picture is one size", () => {
    expect(SPLASH_DISC_PX).toBe(LOCK_DISC_PX);
    expect(SETTLE_SCALE).toBe(1);
  });
});

/**
 * What `prefers-reduced-motion` is owed.
 *
 * The wait exists for two reasons, and only one of them survives the
 * preference: the sheet must not arrive over a mark still in flight, and the
 * app should say who it is before the system takes the screen. With the
 * animations off there is no flight — `.lock-anim` and `.breath` are both
 * `animation: none` — so the first reason is vacuous and the whole 1,120ms
 * was a person staring at a finished, static screen. Which is the worst of
 * both: none of the motion, all of the delay.
 */
describe("reduced motion", () => {
  it("does not hold the screen for an animation it is not playing", () => {
    expect(splashFloor(true)).toBeLessThan(splashFloor(false));
  });

  it("keeps the hold that makes a splash read as a splash, and nothing else", () => {
    // `SETTLE_DELAY_MS` rather than a new number: it is already defined as the
    // beat long enough to be a splash rather than a start gun, and it is what
    // is left of the entrance once the travel is removed.
    expect(splashFloor(true)).toBe(SETTLE_DELAY_MS);
  });

  it("owes the full entrance when motion is allowed", () => {
    expect(splashFloor(false)).toBe(MIN_SPLASH_MS);
  });

  it("shortens the wait that is actually served", () => {
    expect(remainingSplash(1_000, 1_000, splashFloor(true))).toBe(SETTLE_DELAY_MS);
  });
});

/**
 * The breath cannot run while the mark is travelling.
 *
 * `breathe` is a 2.6s loop that dilates the mark to 1.09 and drops it to 0.72
 * opacity at its midpoint, and it used to start at mount — so at the 1,120ms
 * the travel ends it was 86% of the way into its first half. Eased, that put
 * the mark at about 1.086 scale and 0.73 opacity on the exact frame the
 * entrance treats as its full stop, and it then deflated underneath the title
 * fading in. Nothing chose that; two clocks started together and never looked
 * at each other.
 */
describe("the breath waits for the mark to land", () => {
  it("never breathes while the mark is in flight", () => {
    expect(BREATH_DELAY_MS).toBeGreaterThanOrEqual(SETTLE_DELAY_MS + SETTLE_MS);
  });

  it("starts at the arrival, with the title", () => {
    expect(BREATH_DELAY_MS).toBe(ARRIVAL_MS);
    expect(TITLE_DELAY_MS).toBe(ARRIVAL_MS);
  });
});
