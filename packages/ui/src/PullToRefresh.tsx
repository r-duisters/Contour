"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ARM_THRESHOLD, AT_REST, INDICATOR_HEIGHT, nextPull, ownsGesture,
  type PullEvent, type PullState,
} from "./pull-to-refresh";

/**
 * Pull down to refresh, over any screen that fetches prices.
 *
 * Everything about *when* a pull counts lives in `pull-to-refresh.ts` and is
 * tested there. This file is the parts that need a browser: touch listeners, a
 * transform, and calling the refresh the screen handed it.
 *
 * **The indicator sits behind the content rather than above it.** One moving
 * layer instead of two — the content slides down and uncovers it — which is
 * both cheaper to draw and calmer to look at.
 *
 * **Touch only.** There is no pull gesture with a mouse, and wiring one would
 * mean a drag that competes with text selection on the screen it wraps. The
 * desktop already has the keyboard, the reload and, after this, the resume
 * refresh in `useRefreshOnForeground`.
 */
export default function PullToRefresh({
  onRefresh,
  children,
}: {
  /** The screen's own load path. Settles the gesture when it resolves. */
  onRefresh: () => Promise<unknown>;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<PullState>(AT_REST);
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const send = useCallback((event: PullEvent) => {
    setState((current) => nextPull(current, event));
  }, []);

  /**
   * Held in a ref because the touch listeners are attached once, and a screen
   * whose refresh closes over its portfolio id would otherwise need them
   * re-attached on every change.
   */
  const refresh = useRef(onRefresh);
  useEffect(() => { refresh.current = onRefresh; }, [onRefresh]);

  // Kicked off from an effect rather than from the release handler so the
  // request is tied to the state actually reached, not to what the handler
  // predicted — a release that the reducer refused must not fetch.
  useEffect(() => {
    if (state.phase !== "refreshing") return;
    let cancelled = false;
    // Settled, not succeeded: a refresh that fails still has to release the
    // gesture, or a failed request leaves the spinner up for good.
    refresh.current().catch(() => {}).finally(() => {
      if (!cancelled) send({ type: "settled" });
    });
    return () => { cancelled = true; };
  }, [state.phase, send]);

  /**
   * Attached natively rather than through React's props because `touchmove`
   * has to be non-passive to call `preventDefault`, and React attaches its
   * touch listeners passively. Without that call the browser scrolls the page
   * underneath the gesture.
   */
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = host.current;
    if (!node) return;

    const onStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      send({ type: "start", y: touch.clientY, scrollTop: window.scrollY });
    };
    const onMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      send({ type: "move", y: touch.clientY });
      // Only once the gesture owns the drag. Calling it unconditionally would
      // cancel the page's own scrolling — and so did reading the offset alone,
      // which stays at the indicator's height for the whole refresh with no
      // finger down. See `ownsGesture`.
      if (ownsGesture(stateRef.current)) e.preventDefault();
    };
    const onEnd = () => send({ type: "release" });

    node.addEventListener("touchstart", onStart, { passive: true });
    node.addEventListener("touchmove", onMove, { passive: false });
    node.addEventListener("touchend", onEnd);
    node.addEventListener("touchcancel", onEnd);
    return () => {
      node.removeEventListener("touchstart", onStart);
      node.removeEventListener("touchmove", onMove);
      node.removeEventListener("touchend", onEnd);
      node.removeEventListener("touchcancel", onEnd);
    };
  }, [send]);

  const armed = state.phase === "armed";
  const busy = state.phase === "refreshing";
  // The spring home is the only transition: while a finger is down the offset
  // must track it exactly, and a transition there would lag the finger.
  const springing = state.phase === "refreshing" || state.phase === "settling";
  const progress = Math.min(1, state.offset / ARM_THRESHOLD);

  return (
    <div ref={host} className="relative">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 flex flex-col items-center justify-center gap-1.5
                   text-xs text-neutral-500 motion-reduce:hidden"
        style={{ height: INDICATOR_HEIGHT }}
      >
        <svg
          viewBox="0 0 20 20"
          className={`w-[18px] h-[18px] ${busy ? "animate-spin" : ""}`}
        >
          <circle
            cx="10" cy="10" r="8" fill="none" strokeWidth="2" strokeLinecap="round"
            stroke={armed || busy ? "#3b82f6" : "#737373"}
            strokeDasharray="48"
            strokeDashoffset={busy ? 14 : 48 - 48 * progress}
          />
        </svg>
        <span className={armed || busy ? "text-blue-500" : undefined}>
          {busy ? "Refreshing…" : armed ? "Release to refresh" : "Pull to refresh"}
        </span>
      </div>

      {/* `motion-reduce:transform-none` keeps the gesture working without
          moving the page, which is the whole of what reduced motion asks for
          here — the indicator and the refresh are unaffected. */}
      <div
        className={`bg-neutral-950 motion-reduce:transform-none ${
          springing ? "transition-transform duration-[260ms] ease-out" : ""
        }`}
        style={{ transform: `translateY(${state.offset}px)` }}
        // This element's own transition, not a descendant's. `transitionend`
        // bubbles, so any animated child finishing mid-spring would otherwise
        // report the content home while it was still moving.
        onTransitionEnd={(e) => { if (e.target === e.currentTarget) send({ type: "home" }); }}
      >
        {children}
      </div>
    </div>
  );
}
