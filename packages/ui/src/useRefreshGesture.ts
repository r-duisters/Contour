"use client";

import { useCallback } from "react";
import { invalidateLivePrices } from "@/data/live-prices";

/**
 * The pull-down gesture: drop the live quotes, then reload.
 *
 * Re-running the requests was never the problem — every screen already did
 * that — and it was never enough either. Prices are cached for 30 seconds, the
 * rolling day figures for five minutes, a period change for fifteen, so a pull
 * inside those windows re-read memory, took a moment doing it, and redrew
 * identical numbers. A gesture that cannot do the one thing it means is worse
 * than no gesture: it teaches that the figures are current when nothing was
 * asked.
 *
 * Which keys go and which stay is `invalidateLivePrices`' decision, not each
 * screen's — a screen naming cache keys would be the same list in four places,
 * drifting. Here so the four screens that carry `PullToRefresh` say it once.
 */
export function useRefreshGesture(
  reload: () => Promise<unknown> | unknown,
): () => Promise<unknown> {
  return useCallback(async () => {
    invalidateLivePrices();
    return reload();
  }, [reload]);
}
