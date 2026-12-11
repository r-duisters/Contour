"use client";

import { useCallback, useEffect, useState } from "react";
import type { RangeKey } from "@/lib/ranges";
import {
  readCachedChanges, usableChanges, writeCachedChanges, type CachedChanges,
} from "@/core/changes-cache";

/**
 * The per-row change figures last fetched for this portfolio and range, so
 * coming back to the portfolio opens on the figures it was showing rather
 * than on a row of blanks. `useCachedSeries`'s sibling, keyed the same way
 * and read after mount for the same hydration reason.
 *
 * The age gate is the difference between the two. A chart line that is an
 * hour old is a stale picture; a change figure that is an hour old is a wrong
 * number. `changes-cache.ts` says why the ceiling is where it is.
 */
export function useCachedChanges(portfolioId: string | null, range: RangeKey): {
  cached: Record<string, number> | null;
  remember: (portfolioId: string, range: RangeKey, changes: Record<string, number>) => void;
} {
  // `readAt` is when the entry was read, and it is what the age is measured
  // against — not the current render's clock. Reading the clock during a
  // render is impure, which React's compiler refuses and the lint budget will
  // not grow for; and the moment that matters is the one this hook exists for,
  // the open or the switch of pair. The cost is that figures already on screen
  // stay there past the ceiling if a refresh never answers, which is the
  // behaviour `useCachedSeries` already has for a failed refresh and the same
  // argument covers: a number that was true when the screen opened, with a
  // request still trying, beats a row of blanks.
  const [held, setHeld] = useState<
    { id: string; range: RangeKey; hit: CachedChanges | null; readAt: number } | null
  >(null);

  useEffect(() => {
    if (!portfolioId) return;
    let cancelled = false;
    // A microtask, so the read lands just after this render settles instead
    // of scheduling a cascading one from inside the effect.
    queueMicrotask(() => {
      if (cancelled) return;
      setHeld({
        id: portfolioId, range,
        hit: readCachedChanges(localStorage, portfolioId, range),
        readAt: Date.now(),
      });
    });
    return () => { cancelled = true; };
  }, [portfolioId, range]);

  // Parameters rather than the rendered id and range, for `useCachedSeries`'s
  // reason: the writer knows what it fetched, and a stale closure must not
  // file a fresh answer under the wrong key.
  const remember = useCallback((
    id: string, r: RangeKey, changes: Record<string, number>,
  ) => {
    writeCachedChanges(localStorage, id, r, changes, Date.now());
  }, []);

  return { cached: heldChanges(held, portfolioId, range, held?.readAt ?? 0), remember };
}

/**
 * Which remembered figures may be drawn, given what was read and when it is.
 *
 * Separate and exported because it is the whole decision this hook makes, and
 * there is no component test stack in this repository to make it through a
 * render. Both halves matter: the figures must have been read for the pair
 * being drawn *now* — a mismatch derives null rather than being cleared by a
 * second setState — and they must be young enough to still mean something.
 */
export function heldChanges(
  held: { id: string; range: RangeKey; hit: CachedChanges | null } | null,
  portfolioId: string | null,
  range: RangeKey,
  now: number,
): Record<string, number> | null {
  if (!held || !held.hit || held.id !== portfolioId || held.range !== range) return null;
  return usableChanges(held.hit.at, now) ? held.hit.changes : null;
}
