/**
 * The pull-to-refresh gesture, as a pure state machine.
 *
 * The component around this does three things — listen to touches, set a
 * transform, call the screen's own refresh — and none of them are where the
 * mistakes live. The mistakes live in *when* a pull counts: a drag that began
 * halfway down the page, a second pull under a spinner that fires the request
 * twice, a release just short of the threshold. Those are decisions about
 * numbers and order, so they are testable without a DOM, and they are tested
 * in `pull-to-refresh.test.ts` rather than left to be found on a phone.
 *
 * The split follows `LastChecked.tsx`, which keeps `describeLastChecked`
 * beside it for the same reason.
 */

/**
 * Where the gesture is.
 *
 * `settling` is distinct from `idle` on purpose: the content is still moving
 * home, and a pull started during that animation would fight it. Collapsing
 * the two is how a fast second gesture ends up drawn from the wrong origin.
 */
export type PullPhase = "idle" | "pulling" | "armed" | "refreshing" | "settling";

/**
 * How far the content must be *drawn* — not how far the finger has moved —
 * before the gesture arms. Measured on what a person can see, because that is
 * what they judge the threshold by.
 */
export const ARM_THRESHOLD = 72;

/** The ceiling the drawn distance approaches and never reaches. */
export const MAX_PULL = 120;

/** Where the content rests while the refresh runs, uncovering the indicator. */
export const INDICATOR_HEIGHT = 76;

export type PullState = {
  phase: PullPhase;
  /** How far the content is drawn from home, in px. */
  offset: number;
  /** Where the finger went down, or null when nothing is being dragged. */
  startY: number | null;
};

export const AT_REST: PullState = { phase: "idle", offset: 0, startY: null };

export type PullEvent =
  /** A finger went down. `scrollTop` decides whether it counts as a pull. */
  | { type: "start"; y: number; scrollTop: number }
  | { type: "move"; y: number }
  | { type: "release" }
  /** The refresh finished — succeeded or failed; the gesture does not care. */
  | { type: "settled" }
  /** The spring-back animation ended. */
  | { type: "home" };

/**
 * Diminishing returns, so the pull feels like it is stretching something
 * rather than sliding it.
 *
 * `max · (1 − e^(−raw/max))` has the two properties that matter and no
 * tuning constants: its slope at zero is exactly 1, so the first pixels track
 * the finger and the gesture never feels sluggish before it feels elastic;
 * and it approaches `max` asymptotically, so there is no hard stop. A linear
 * ramp with a clamp has a corner at the clamp, and a corner reads as a broken
 * scroll rather than as a limit.
 */
export function resist(raw: number, max: number = MAX_PULL): number {
  if (raw <= 0) return 0;
  return max * (1 - Math.exp(-raw / max));
}

/**
 * Whether the gesture owns the drag, and so must cancel the page's scroll.
 *
 * `PullToRefresh` calls `preventDefault` on `touchmove` exactly when this is
 * true. Both halves are load bearing:
 *
 * - **A finger must be down.** `offset` is where the content is *drawn*, and
 *   it is held at `INDICATOR_HEIGHT` for the whole refresh with nothing
 *   touching the screen. Deciding from the offset alone cancelled every touch
 *   during a refresh — and since `start` is refused while busy, nothing could
 *   clear it, so a refresh that never settled left the screen unscrollable
 *   until it remounted. Reported from the device; an offset is not a claim on
 *   the next gesture, and only `startY` can make that claim.
 * - **The content must have moved.** With a finger down but the drag going
 *   upward the offset is 0, and that gesture is a scroll which belongs to the
 *   page.
 */
export function ownsGesture(state: PullState): boolean {
  return state.startY !== null && state.offset > 0;
}

/** True while a refresh, or the animation after it, owns the screen. */
function busy(phase: PullPhase): boolean {
  return phase === "refreshing" || phase === "settling";
}

export function nextPull(state: PullState, event: PullEvent): PullState {
  switch (event.type) {
    case "start":
      // Two refusals, and both are about not stealing a gesture that belongs
      // to something else: the scroll, when the page is not at its top, and
      // the refresh already running.
      if (busy(state.phase) || event.scrollTop > 0) return state;
      return { phase: "idle", offset: 0, startY: event.y };

    case "move": {
      if (state.startY === null) return state;
      const raw = event.y - state.startY;
      if (raw <= 0) return { phase: "idle", offset: 0, startY: state.startY };
      const offset = resist(raw);
      return {
        phase: offset >= ARM_THRESHOLD ? "armed" : "pulling",
        offset,
        startY: state.startY,
      };
    }

    case "release":
      if (state.startY === null) return state;
      // Only an armed release refreshes. Anything else is a gesture the
      // person changed their mind about, and it costs nothing.
      return state.phase === "armed"
        ? { phase: "refreshing", offset: INDICATOR_HEIGHT, startY: null }
        : AT_REST;

    case "settled":
      if (state.phase !== "refreshing") return state;
      return { phase: "settling", offset: 0, startY: null };

    case "home":
      if (state.phase !== "settling") return state;
      return AT_REST;
  }
}
