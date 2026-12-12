"use client";

import { useEffect, useRef, useState } from "react";

/**
 * TEMPORARY. Delete this file and its one use in `BiometricLock` once the
 * launch geometry is settled.
 *
 * `docs/android-launch.md` says Android centres the splash disc on the screen,
 * to the pixel, and that our first painted frame has to be the one it handed
 * over. The lock draws its disc at `calc(50vh - LOCK_DISC_PX/2)`, which is the
 * centre of the *WebView viewport* — and the viewport is only the screen when
 * the window spans it. Roy reported the mark stepping upwards at launch on
 * 2026-12-12, which is what a viewport shorter than the screen at the bottom
 * would do.
 *
 * Which inset is missing cannot be reasoned out from here: there is no device
 * and no emulator on the development machine, the app handles
 * `safe-area-inset-bottom` but never the top, and that doc's own history is
 * two rounds of confident wrong arithmetic settled by one measurement. So this
 * prints what the WebView actually knows. `screenY` is the interesting one: if
 * it reports the window's offset down the screen, the resting place can be
 * written against the screen rather than the viewport and be right under any
 * inset configuration.
 */
export default function LaunchMetrics() {
  const probe = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const px = (v: string) => Math.round(parseFloat(v) || 0);
    const style = probe.current ? getComputedStyle(probe.current) : null;
    const vv = window.visualViewport;
    const inner = window.innerHeight;
    const screenH = window.screen.height;
    const offset = window.screenY;
    setLines([
      `inner ${inner}  screen ${screenH}  dpr ${window.devicePixelRatio}`,
      `screenY ${offset}  vv ${vv ? Math.round(vv.height) : "-"}@${vv ? Math.round(vv.offsetTop) : "-"}`,
      `safe t${style ? px(style.paddingTop) : "-"} b${style ? px(style.paddingBottom) : "-"}`,
      // Where the disc sits now, and where the screen's own centre is, in the
      // viewport's own coordinates. The difference is the step.
      `disc@${Math.round(inner / 2)}  screen mid@${Math.round(screenH / 2 - offset)}`,
    ]);
  }, []);

  return (
    <>
      <div
        ref={probe}
        aria-hidden
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: 0,
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
          pointerEvents: "none",
        }}
      />
      <div
        className="fixed inset-x-0 top-2 z-[60] text-center font-mono text-xs leading-4 text-neutral-400"
        style={{ pointerEvents: "none" }}
      >
        {lines.map((l) => <div key={l}>{l}</div>)}
      </div>
    </>
  );
}
