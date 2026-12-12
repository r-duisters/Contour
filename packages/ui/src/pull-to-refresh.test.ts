import { describe, expect, it } from "vitest";
import {
  ARM_THRESHOLD, AT_REST, INDICATOR_HEIGHT, MAX_PULL, nextPull,
  ownsGesture, resist,
  type PullState,
} from "./pull-to-refresh";

/** Drag from rest to a given raw finger distance, starting at the top. */
function dragTo(distance: number): PullState {
  const held = nextPull(AT_REST, { type: "start", y: 0, scrollTop: 0 });
  return nextPull(held, { type: "move", y: distance });
}

describe("the resistance curve", () => {
  it("gives nothing back for nothing", () => {
    expect(resist(0)).toBe(0);
  });

  it("tracks the finger almost exactly at first", () => {
    // The first few pixels must feel like the content is stuck to the finger,
    // or the gesture reads as sluggish before it reads as elastic.
    expect(resist(4)).toBeGreaterThan(3.8);
    expect(resist(4)).toBeLessThanOrEqual(4);
  });

  it("approaches the ceiling without ever passing it", () => {
    // A hard stop feels like a broken scroll. Approaching the limit is what
    // makes it read as stretching something.
    //
    // Strictly below for any drag a phone can produce — a 390x844 screen
    // cannot yield 900px of travel. Far beyond that the curve is still
    // correct, but `1 - e^-x` rounds to 1 in float64, so the honest bound
    // there is "never more than the ceiling" rather than "never equal to it".
    for (let raw = 1; raw <= 900; raw += 13) {
      expect(resist(raw)).toBeLessThan(MAX_PULL);
    }
    expect(resist(10_000)).toBeLessThanOrEqual(MAX_PULL);
  });

  it("always gives more for more", () => {
    let previous = -1;
    for (let raw = 0; raw <= 400; raw += 7) {
      const now = resist(raw);
      expect(now).toBeGreaterThan(previous);
      previous = now;
    }
  });
});

describe("arming the pull", () => {
  it("stays put until the threshold is crossed", () => {
    const state = dragTo(40);
    expect(state.phase).toBe("pulling");
    expect(state.offset).toBeGreaterThan(0);
    expect(state.offset).toBeLessThan(ARM_THRESHOLD);
  });

  it("arms once the drawn distance passes the threshold", () => {
    // Deliberately the *drawn* distance, not the finger's: the person is
    // judging the threshold by what they can see move.
    const state = dragTo(300);
    expect(state.offset).toBeGreaterThanOrEqual(ARM_THRESHOLD);
    expect(state.phase).toBe("armed");
  });

  it("ignores a pull that did not start at the top of the page", () => {
    // Otherwise the gesture fights the scroll, and a person reading their
    // holdings halfway down the list refetches by accident.
    const state = nextPull(AT_REST, { type: "start", y: 0, scrollTop: 120 });
    expect(nextPull(state, { type: "move", y: 300 })).toEqual(AT_REST);
  });

  it("ignores an upward drag", () => {
    expect(dragTo(-80)).toMatchObject({ phase: "idle", offset: 0 });
  });
});

describe("releasing", () => {
  it("refreshes only from armed, and holds at the indicator's height", () => {
    const state = nextPull(dragTo(300), { type: "release" });
    expect(state.phase).toBe("refreshing");
    expect(state.offset).toBe(INDICATOR_HEIGHT);
  });

  it("goes home without refreshing when let go short of the threshold", () => {
    expect(nextPull(dragTo(40), { type: "release" })).toEqual(AT_REST);
  });

  it("does nothing when nothing was being dragged", () => {
    expect(nextPull(AT_REST, { type: "release" })).toEqual(AT_REST);
  });
});

describe("while a refresh is running", () => {
  const refreshing = nextPull(dragTo(300), { type: "release" });

  it("cannot be pulled again", () => {
    // One armed release is one refresh. Without this a second pull restarts
    // the gesture underneath the spinner and fires the request twice.
    const retried = nextPull(refreshing, { type: "start", y: 0, scrollTop: 0 });
    expect(retried).toEqual(refreshing);
    expect(nextPull(retried, { type: "move", y: 300 })).toEqual(refreshing);
  });

  it("springs home once the work settles, then rests", () => {
    const settling = nextPull(refreshing, { type: "settled" });
    expect(settling).toMatchObject({ phase: "settling", offset: 0 });
    expect(nextPull(settling, { type: "home" })).toEqual(AT_REST);
  });

  it("cannot be pulled while springing home either", () => {
    const settling = nextPull(refreshing, { type: "settled" });
    expect(nextPull(settling, { type: "start", y: 0, scrollTop: 0 })).toEqual(settling);
  });
});

describe("owning the drag", () => {
  /**
   * The question this answers is "may the page scroll?", and getting it wrong
   * is how the gesture stops the whole screen working.
   *
   * `PullToRefresh` must call `preventDefault` on `touchmove` while it owns
   * the drag, or the page scrolls underneath the finger. It used to decide
   * that from the offset alone — and the offset is held at `INDICATOR_HEIGHT`
   * through the whole refresh, with no finger down. So every touch during a
   * refresh was cancelled, and because `start` is refused while busy, nothing
   * could clear it: a refresh that never settled left the screen unscrollable
   * until it remounted. Roy reported exactly that.
   *
   * An offset is where the content is drawn. It is not a claim on the next
   * gesture, and only `startY` can make that claim.
   */
  it("owns the drag only while a finger is actually down", () => {
    const pulling = nextPull({ phase: "idle", offset: 0, startY: 500 }, { type: "move", y: 540 });
    expect(pulling.offset).toBeGreaterThan(0);
    expect(ownsGesture(pulling)).toBe(true);
  });

  it("does not own it at rest", () => {
    expect(ownsGesture(AT_REST)).toBe(false);
  });

  /** The regression: content held down, no finger, page must still scroll. */
  it("does not own it while a refresh is running", () => {
    const refreshing = nextPull(
      { phase: "armed", offset: ARM_THRESHOLD, startY: 500 },
      { type: "release" },
    );
    expect(refreshing.phase).toBe("refreshing");
    expect(refreshing.offset).toBe(INDICATOR_HEIGHT);
    expect(refreshing.startY).toBeNull();
    expect(ownsGesture(refreshing), "a held indicator must not cancel the page's scroll")
      .toBe(false);
  });

  it("does not own it while springing home", () => {
    const settling = nextPull(
      { phase: "refreshing", offset: INDICATOR_HEIGHT, startY: null },
      { type: "settled" },
    );
    expect(ownsGesture(settling)).toBe(false);
  });

  /**
   * A finger is down but the drag is upward, so the content has not moved:
   * that is a scroll, and it belongs to the page.
   */
  it("does not own an upward drag", () => {
    const up = nextPull({ phase: "idle", offset: 0, startY: 500 }, { type: "move", y: 460 });
    expect(up.offset).toBe(0);
    expect(ownsGesture(up)).toBe(false);
  });
});
