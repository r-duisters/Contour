"use client";

import { useEffect, useRef } from "react";
import { shouldRefreshOnReturn } from "./refresh-timing";

/**
 * Refetch when the app is reopened after a real absence.
 *
 * Nothing in this app refreshed prices on resume before: `visibilitychange`
 * was wired for the biometric lock, the notification taps and the alert
 * check, but never for the figures on screen. So a phone picked up an hour
 * later showed hour-old numbers with nothing saying they were old.
 *
 * The callback is held in a ref rather than listed as a dependency, because a
 * screen's refresh usually closes over its portfolio id and the network state
 * — so its identity changes often, and re-subscribing on every change would
 * lose the `hiddenAt` this is built on.
 *
 * `shouldRefreshOnReturn` carries the rule and its reasons.
 */
export function useRefreshOnForeground(onRefresh: () => void): void {
  const latest = useRef(onRefresh);
  useEffect(() => { latest.current = onRefresh; }, [onRefresh]);

  useEffect(() => {
    let hiddenAt: number | null = null;

    function onVisibility() {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (shouldRefreshOnReturn(hiddenAt, Date.now())) latest.current();
      // Cleared either way: a return that was too soon to refresh still ends
      // the absence, or a series of quick glances would eventually add up to
      // one long one and refetch for no reason.
      hiddenAt = null;
    }

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
}
