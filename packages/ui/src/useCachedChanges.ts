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
export function useCachedChanges(
  portfolioId: string | null, range: RangeKey, asOf: number,
): {
  cached: Record<string, number> | null;
  remember: (portfolioId: string, range: RangeKey, changes: Record<string, number>) => void;
} {
  // `asOf` comes from the caller rather than from a clock read here, and that
  // is deliberate twice over. Reading the clock during a render is impure,
  // which React's compiler refuses and the lint budget will not grow for; and
  // stamping it once when the entry is *read* freezes the ceiling, which is
  // worse than impure — it is wrong. A backgrounded screen is not unmounted,
  // so a phone resumed the next morning never re-reads, and a failing refresh
  // would leave yesterday's day change drawn as today's indefinitely. The
  // caller stamps the moment it begins a refresh, so fifteen minutes is
  // measured from the attempt.
  const [held, setHeld] = useState<{ id: string; range: RangeKey; hit: CachedChanges | null } | null>(null);

  useEffect(() => {
    if (!portfolioId) return;
    let cancelled = false;
    // A microtask, so the read lands just after this render settles instead
    // of scheduling a cascading one from inside the effect.
    queueMicrotask(() => {
      if (cancelled) return;
      setHeld({ id: portfolioId, range, hit: readCachedChanges(localStorage, portfolioId, range) });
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

  return { cached: heldChanges(held, portfolioId, range, asOf), remember };
}

/**
 * Which remembered figures may be drawn, given what was read and when it is.
 *
 * Separate and exported because it is the whole decision this hook makes, and
 * there is no component test stack in this repository to make it through a
 * render. Both halves matter: the figures must have been read for the pair
 * being drawn *now* — a mismatch derives null rather than being cleared by a
 * second setState — and they must be young enough, measured against `asOf`,
 * to still mean something. `asOf` is the caller's stamp for "this is when I
 * last tried to refresh", not a clock this function reads.
 */
export function heldChanges(
  held: { id: string; range: RangeKey; hit: CachedChanges | null } | null,
  portfolioId: string | null,
  range: RangeKey,
  asOf: number,
): Record<string, number> | null {
  if (!held || !held.hit || held.id !== portfolioId || held.range !== range) return null;
  return usableChanges(held.hit.at, asOf) ? held.hit.changes : null;
}
