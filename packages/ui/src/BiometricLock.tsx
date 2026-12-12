"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Fingerprint } from "lucide-react";
import ContourMark from "@/components/ContourMark";
import TradingBackdrop from "@/components/TradingBackdrop";
import LaunchMetrics from "./LaunchMetrics";
import {
  ENTRANCE_EASE,
  LOCK_DISC_PX,
  HOLD_MS,
  GROUND_MS,
  BLOOM_MS,
  BREATH_DELAY_MS,
  TITLE_DELAY_MS,
  TITLE_MS,
  splashFloor,
  remainingSplash,
} from "./lock-timing";

/** Re-lock after this long in the background; a glance away should not cost a prompt. */
const RELOCK_AFTER_MS = 60_000;

/**
 * How long the lock takes to fade once it opens.
 *
 * The overlay used to unmount on the frame the prompt succeeded, so the
 * entrance ended in a hard cut from the mark to the portfolio. Long enough to
 * read as a dissolve, short enough that it is not a wait.
 */
const CLOSE_MS = 260;

/**
 * `splash` is the app's own screen, held briefly before the system sheet
 * covers it. It exists as a state of its own rather than as a delay inside
 * `checking`, because the two look different on purpose: `checking` draws
 * only the ground and the centred disc, while `splash` adds the moving
 * market and the breathing ring.
 *
 * That distinction is now load-bearing. The lock mounts outermost — outside
 * Providers, so its entrance plays while SQLite opens — which makes the
 * `checking` frame the WebView's first paint, and the WebView's first paint
 * is what MainActivity hands the system splash over to. The system splash is
 * the same disc on the same ground and nothing else, so `checking` must be
 * exactly that picture: anything extra pops into existence at the cut. A
 * plain browser sees this frame for an instant before the lock bows out,
 * which costs it a blink of the disc; the APK sees it on every launch.
 */
type State = "checking" | "splash" | "unavailable" | "locked" | "prompting" | "open";

/**
 * A device-level lock over the app, for the native shell.
 *
 * This guards the app on the phone, not the server: the session cookie still
 * does the authenticating, and anyone reaching the server in a browser still
 * meets the password. What it buys is that a found or borrowed phone cannot
 * simply open a portfolio that is permanently signed in.
 *
 * In a plain browser there is no native prompt, so the lock stays out of the
 * way entirely rather than pretending to protect something.
 *
 * **It guards the screen, not the file.** This is an overlay over a page that
 * has already rendered, and the database behind it is unencrypted; anyone who
 * gets at the file has the portfolio whatever this component is doing. That is
 * not a gap to fix here — it is what `docs/security-review-2026-08-30.md`
 * tracks as M2, and the paths that lead to the file are the backup rules and
 * the build's `debuggable` flag rather than anything on this screen. Worth
 * stating so the lock is not mistaken for data protection by someone deciding
 * whether the rest of it matters.
 */
/**
 * Whether this person has asked for less movement.
 *
 * Read at the moment it is needed rather than subscribed to: the only consumer
 * is the launch, which is over in a second, and a preference changed mid-launch
 * is not a case worth a listener. `matchMedia` is absent in a non-browser
 * render, where the honest answer is "no preference expressed".
 */
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function BiometricLock({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>("checking");
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  // Whether this is the app opening rather than re-locking. The mark travels
  // from the centre only on an entrance: coming back from another app, there
  // was no splash behind it to travel from, and the movement would be an
  // animation of nothing.
  const [entrance, setEntrance] = useState(true);
  const hiddenSince = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    setState("prompting");
    setError(null);
    try {
      const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
      await BiometricAuth.authenticate({
        // Only the title is set: the plugin also renders `reason` and
        // `androidSubtitle` in the same sheet, which repeated the sentence.
        androidTitle: "Unlock Contour",
        allowDeviceCredential: true, // the screen lock is an acceptable fallback
        cancelTitle: "Cancel",
      });
      setClosing(true);
      // Kept mounted while it fades; `closing` drives the opacity and the
      // timeout is what finally takes it down.
      window.setTimeout(() => { setClosing(false); setState("open"); }, CLOSE_MS);
    } catch (e) {
      setState("locked");
      const message = (e as { message?: string }).message ?? "";
      // A cancelled prompt is a choice, not a failure worth shouting about.
      if (!/cancel/i.test(message)) setError(message || "Could not verify.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const startedAt = Date.now();
    (async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) { if (!cancelled) setState("unavailable"); return; }
      try {
        const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
        const info = await BiometricAuth.checkBiometry();
        if (cancelled) return;
        if (!info.isAvailable && !info.deviceIsSecure) { setState("unavailable"); return; }

        // Let the app say who it is before the operating system takes the
        // screen. Without this the sheet can arrive in the same breath as the
        // first paint, and the entrance is a black flash.
        //
        // The wait ends the moment the mark lands — not after the title and a
        // rest, which used to add ~800ms of finished animation admired in
        // silence. The sheet spends its own quarter second sliding up over
        // the bottom of the screen while the title fades in at the top, so
        // the two arrive together and neither covers a mark in flight.
        //
        // Only on a cold start. The re-lock path below calls `unlock` directly,
        // because returning from another app is not an entrance and a second
        // spent admiring the logo is a second in the way.
        setState("splash");
        // What the wait is for depends on whether anything is going to move.
        // `splashFloor` carries that argument; this only has to ask.
        const wait = remainingSplash(startedAt, Date.now(), splashFloor(prefersReducedMotion()));
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        if (cancelled) return;
        unlock();
      } catch {
        if (!cancelled) setState("unavailable");
      }
    })();
    return () => { cancelled = true; };
  }, [unlock]);

  // Lock again when the app has been away long enough to have changed hands.
  useEffect(() => {
    if (state === "unavailable" || state === "checking") return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenSince.current = Date.now();
        return;
      }
      const away = hiddenSince.current === null ? 0 : Date.now() - hiddenSince.current;
      hiddenSince.current = null;
      if (away > RELOCK_AFTER_MS && state === "open") {
        setEntrance(false);
        setState("locked");
        unlock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [state, unlock]);

  const locked = state !== "unavailable" && state !== "open";

  // The page always renders; the lock covers it. Replacing the children would
  // strip every page's server-rendered HTML, leaving a blank screen until the
  // JavaScript arrives.
  return (
    <>
      {children}
      {locked && (
        <Overlay
          state={state}
          error={error}
          onUnlock={unlock}
          closing={closing}
          entrance={entrance}
        />
      )}
    </>
  );
}

function Overlay({
  state, error, onUnlock, closing, entrance,
}: {
  state: State;
  error: string | null;
  onUnlock: () => void;
  closing: boolean;
  entrance: boolean;
}) {
  const working = state === "checking" || state === "splash" || state === "prompting";
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-start p-8"
      style={{
        // The disc sits on the screen's centre line, because that is where
        // Android's splash leaves it and our first painted frame has to be the
        // one it handed over. Half the disc above the line, half below, so the
        // column starts half a disc short of the middle; the name and caption
        // flow down from there. Written from LOCK_DISC_PX rather than typed as
        // a number, since the two have to agree or the handover jumps.
        paddingTop: `calc(50vh - ${LOCK_DISC_PX / 2}px)`,
        opacity: closing ? 0 : 1,
        // Scaling up a touch as it goes makes the lock read as lifting away
        // from the app rather than simply switching off.
        transform: closing ? "scale(1.04)" : "none",
        transition: `opacity ${CLOSE_MS}ms ease-out, transform ${CLOSE_MS}ms ease-out`,
        pointerEvents: closing ? "none" : undefined,
      }}
    >
      {/* The same moving market as the login screen, so both entrances to the
          app look like the same app. Skipped during "checking", which is the
          one frame a browser sees before the lock bows out — and shown during
          "splash", which is the second a phone deliberately spends here. */}
      {/* The flat ground stays underneath for the whole life of the lock, so
          the market fading in over it is a fade rather than a swap — the two
          used to replace each other outright and the backdrop arrived as a
          jolt on the frame `checking` became `splash`. */}
      {/* TEMPORARY: launch-geometry readout. Remove with LaunchMetrics.tsx. */}
      <LaunchMetrics />
      <div className="fixed inset-0 bg-neutral-950" />
      {/* Mounted from the first frame, and invisible until `HOLD_MS` has
          passed, because `both` holds the `from` keyframe through the delay.
          That is what keeps the `checking` frame identical to the splash
          picture — and it is also why there is no longer a `state` gate here.
          The gate existed to stop a browser flashing the backdrop on its way
          out; the delay does that better, since a lock that bows out in the
          first fifth of a second is gone before the fade starts, and gating it
          put the ground on the biometry check's clock while everything else
          ran on the mount's. Two clocks, which is the fault this entrance was
          built to remove. */}
      <div
        className="lock-anim fixed inset-0"
        style={entrance
          ? { animation: `lock-fade ${GROUND_MS}ms ${ENTRANCE_EASE} ${HOLD_MS}ms both` }
          : { animation: "lock-fade 260ms ease-out both" }}
      >
        <TradingBackdrop />
      </div>

      <style>{`
        @keyframes lock-breathe {
          0%, 100% { transform: scale(1);    opacity: 0.55; }
          50%      { transform: scale(1.14); opacity: 0.15; }
        }
        @keyframes lock-fade {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes lock-rise {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: none; }
        }
        /*
          The disc no longer travels, and there is no keyframe here for it.

          It used to: Android's splash left the mark at the screen's centre,
          the lock wanted it at 14vh, and 900ms of easing carried it between
          the two. The journey was the entrance. What it also was, on any
          screen where our first paint beat the splash's release or the
          geometry drifted, was a 300px snap — and the picture it snapped away
          from was the one the handover work had spent so long making
          identical. Keeping the mark where it was handed over removes the
          whole class of fault rather than tuning it.

          What arrives instead is the light. lock-bloom is the opacity of a
          second, stronger glow behind the disc, so the disc's own resting
          shadow is never touched and nothing animates a box-shadow on the CPU
          during the first second of a cold start. It is shorter than the
          ground's fade on purpose: finishing inside it makes the two one
          movement, where finishing after it would make them a sequence.

          Timings live in lock-timing.ts beside the splash they have to fit
          inside. Backticks are not available in here: this comment sits inside
          a template literal, and one closes it.
        */
        @keyframes lock-bloom {
          0%   { opacity: 0; }
          35%  { opacity: 1; }
          100% { opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .lock-anim { animation: none !important; }
        }
      `}</style>

      <div className="relative z-10 flex flex-col items-center gap-6 text-center">
        <div className="relative flex items-center justify-center">
          {/* The bloom. Behind the disc in paint order, the same size as it, and
              invisible unless its animation is running — the inline `opacity: 0`
              is what reduced motion falls back to, since suppressing the
              animation would otherwise leave a permanent halo. */}
          {entrance && (
            <span
              aria-hidden
              className="lock-anim absolute rounded-full"
              style={{
                width: LOCK_DISC_PX,
                height: LOCK_DISC_PX,
                boxShadow: "0 0 90px rgba(37,99,235,0.45)",
                opacity: 0,
                animation: `lock-bloom ${BLOOM_MS}ms ease-out ${HOLD_MS}ms both`,
              }}
            />
          )}
          {/* A ring that breathes while the prompt is up, so a slow sensor
              still looks like the app is doing something. Not during
              `checking`: that frame is the system splash's handover and the
              splash has no ring, so one appearing at the cut would be the
              flicker the handover work removed. */}
          {working && state !== "checking" && (
            <span
              className="lock-anim absolute rounded-full border border-blue-500/60"
              style={{ width: 132, height: 132, animation: "lock-breathe 2.4s ease-in-out infinite" }}
            />
          )}
          {/* A fixed size with the mark centred, not padding around it.
              `p-6` was a flat 24px on every side, which at this scale dominated
              — a 112px disc carrying a 41px drawing, barely half the fill the
              login tile had. The disc keeps its 112px so the breathing ring
              above still clears it by 10px. */}
          <span
            className="rounded-full bg-blue-600 flex items-center justify-center"
            style={{
              width: LOCK_DISC_PX,
              height: LOCK_DISC_PX,
              boxShadow: "0 0 60px rgba(37,99,235,0.45)",
            }}
          >
            {/* Still and opaque until the ground has arrived, then breathing.
                On a re-lock there is nothing to arrive, so it breathes at
                once — `BREATH_DELAY_MS` has the measurements. */}
            <ContourMark
              size={Math.round(LOCK_DISC_PX * 0.86)}
              breathing
              breathDelayMs={entrance ? BREATH_DELAY_MS : 0}
            />
          </span>
        </div>

        {/* Held back until the ground has arrived. The name appearing while the
            screen is still assembling read as two things happening at once;
            waiting makes the arrival the sentence and the name its full stop.
            On a re-lock there is nothing to wait for, so it simply rises. */}
        <div
          className="lock-anim"
          style={entrance
            ? { animation: `lock-fade ${TITLE_MS}ms ease-out both`, animationDelay: `${TITLE_DELAY_MS}ms` }
            : { animation: "lock-rise 400ms ease-out both" }}
        >
          <p className="text-2xl font-semibold tracking-wide">Contour</p>
          {/* Keyed on the text so each caption is a fresh node and fades in
              on its own; `min-h` holds the line's space, or the block below
              would step up and down as the words change. */}
          <p className="text-xs text-neutral-500 mt-1 min-h-4">
            <span
              key={state}
              className="lock-anim inline-block"
              style={{ animation: "lock-fade 260ms ease-out both" }}
            >
              {state === "prompting" ? "Waiting for your fingerprint…"
                : state === "checking" || state === "splash" ? "\u00a0"
                : "Locked"}
            </span>
          </p>
        </div>
      </div>

      {/*
        The one thing on this screen to touch, put where a thumb already is.

        It used to sit directly under the caption, in the middle of the screen
        — above the reader on a phone that has one under the glass, and above
        the reach of a thumb on a phone that reads from the back. The lower
        third is where both arguments point. Positioned against the overlay
        rather than stacked in the column, so the mark's resting place does not
        move when this appears.

        18vh was still too high. On a Samsung the under-glass reader sits lower
        than that — measured on a real device, not read off a spec — which put
        our target above the sensor a thumb was reaching for, and a target that
        is not where the hardware is teaches the wrong gesture. 10vh puts the
        button's centre about four fifths of the way down the screen. It is one
        number for every phone and cannot be right on all of them: Android
        exposes no sensor location to a WebView, so this is the lower of two
        guesses rather than an answer.
      */}
      {!working && (
        <div
          className="lock-anim absolute inset-x-0 bottom-[10vh] z-10 flex flex-col items-center gap-3 px-8 text-center"
          style={{ animation: "lock-rise 400ms ease-out both" }}
        >
          <button
            onClick={onUnlock}
            aria-label="Unlock Contour"
            className="w-20 h-20 rounded-full bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white flex items-center justify-center transition-colors"
          >
            <Fingerprint size={32} aria-hidden />
          </button>
          <span className="text-xs text-neutral-500">Tap to unlock</span>
          {error && <p className="text-sm text-red-500 max-w-xs">{error}</p>}
        </div>
      )}
    </div>
  );
}
