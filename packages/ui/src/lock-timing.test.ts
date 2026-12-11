import { describe, expect, it } from "vitest";
import {
  ARRIVAL_MS,
  BLOOM_MS,
  BREATH_DELAY_MS,
  GROUND_MS,
  HOLD_MS,
  LOCK_DISC_PX,
  MIN_SPLASH_MS,
  SPLASH_DISC_PX,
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
  it("requests the prompt the moment the entrance lands, and not a frame before", () => {
    expect(MIN_SPLASH_MS).toBe(HOLD_MS + GROUND_MS);
  });

  it("starts the name only once the ground has arrived", () => {
    expect(TITLE_DELAY_MS).toBe(ARRIVAL_MS);
  });

  it("holds the screen still before anything arrives", () => {
    expect(HOLD_MS).toBeGreaterThan(0);
  });

  it("keeps the bloom inside the ground, so the two are one movement", () => {
    // Longer than the ground and the bloom becomes a third event after it,
    // which is the entrance this one was chosen over. Equal is allowed; the
    // bloom may end with the ground, never after it.
    expect(BLOOM_MS).toBeLessThanOrEqual(GROUND_MS);
  });

  it("is shorter than the travelling entrance it replaced", () => {
    // The old sum was a 220ms hold plus a 900ms travel. Nothing travels now,
    // so a thumb reaches a live sensor sooner; if this ever stops being true,
    // the entrance has grown a beat back and the cost is a slower launch.
    expect(MIN_SPLASH_MS).toBeLessThan(220 + 900);
  });
});

/**
 * The entrance's geometry, and the one number that is not ours to choose.
 *
 * `SPLASH_DISC_PX` is whatever Android's splash icon canvas renders at; the
 * app matches it so the handover shows the same picture. If someone "tidies"
 * the app's splash to a different size, the jump of two fifths comes back and
 * nothing else would notice.
 */
describe("the entrance's geometry", () => {
  it("draws one disc at one size in every picture of the launch", () => {
    expect(SPLASH_DISC_PX).toBe(LOCK_DISC_PX);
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
    // `HOLD_MS` rather than a new number: it is already defined as the beat
    // long enough to be a splash rather than a start gun, and it is what is
    // left of the entrance once the arriving is removed.
    expect(splashFloor(true)).toBe(HOLD_MS);
  });

  it("owes the full entrance when motion is allowed", () => {
    expect(splashFloor(false)).toBe(MIN_SPLASH_MS);
  });

  it("shortens the wait that is actually served", () => {
    expect(remainingSplash(1_000, 1_000, splashFloor(true))).toBe(HOLD_MS);
  });
});

/**
 * The breath cannot run while the mark is travelling.
 *
 * `breathe` is a 2.6s loop that dilates the mark to 1.09 and drops it to 0.72
 * opacity at its midpoint, and it used to start at mount — so whenever the
 * entrance ended, the breath was wherever its own clock had got to. Nothing
 * chose that frame: two clocks started together and never looked at each
 * other.
 */
describe("the breath waits for the entrance", () => {
  it("never breathes while the entrance is still arriving", () => {
    expect(BREATH_DELAY_MS).toBeGreaterThanOrEqual(HOLD_MS + GROUND_MS);
  });

  it("starts at the arrival, with the title", () => {
    expect(BREATH_DELAY_MS).toBe(ARRIVAL_MS);
    expect(TITLE_DELAY_MS).toBe(ARRIVAL_MS);
  });
});
