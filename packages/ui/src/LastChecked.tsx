"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/**
 * When an alert check last ran, said plainly.
 *
 * This component is the point of the alerts work. The failure being designed
 * against is not a missed notification — it is a month of silence that reads
 * as "nothing triggered". A person cannot tell those apart, and until this
 * line existed the app offered them no way to.
 *
 * Amber past a day, per `BRAND.md`'s rule that amber means degraded data. A
 * day is the right threshold because opening the app runs a check: a mark
 * older than that means the checks themselves are failing, not that nothing
 * happened to report.
 */
export function describeLastChecked(at: number | null, now: number): {
  text: string;
  stale: boolean;
} {
  if (at === null) return { text: "Not checked yet", stale: true };

  const ago = now - at;
  if (ago >= DAY) {
    const days = Math.floor(ago / DAY);
    return {
      text: days === 1 ? "Not checked since yesterday" : `Not checked for ${days} days`,
      stale: true,
    };
  }
  if (ago >= HOUR) {
    const hours = Math.floor(ago / HOUR);
    return { text: `Last checked ${hours} ${hours === 1 ? "hour" : "hours"} ago`, stale: false };
  }
  if (ago >= MINUTE) {
    const minutes = Math.floor(ago / MINUTE);
    return { text: `Last checked ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`, stale: false };
  }
  return { text: "Last checked just now", stale: false };
}

/**
 * How old the prices behind a valuation are, when they are not current.
 *
 * Issue #33: offline, every market-priced holding contributed zero and the
 * portfolio total silently became the cash sum. Holdings are now valued from
 * the last quote seen for each, which is far more useful — and which makes
 * this line part of the fix rather than decoration. The figures are money. A
 * person reading them is owed the knowledge that they are not today's, for the
 * same reason `describeLastChecked` exists above: an old number shown without
 * comment cannot be told from a current one.
 *
 * Null when `at` is absent, which means every price is fresh and there is
 * nothing to say.
 */
export function describePricesAsOf(at: number | undefined, now: number): string | null {
  if (at === undefined) return null;
  const ago = now - at;
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (ago >= DAY) {
    const days = Math.floor(ago / DAY);
    return `Prices from ${days === 1 ? "yesterday" : plural(days, "day")}`;
  }
  if (ago >= HOUR) return `Prices from ${plural(Math.floor(ago / HOUR), "hour")}`;
  if (ago >= MINUTE) return `Prices from ${plural(Math.floor(ago / MINUTE), "minute")}`;
  /*
   * Not "just now", which would contradict itself: this function is only
   * reached when a refresh failed, so a figure seconds old is still the last
   * one that arrived rather than a current one. "Moments ago" is true without
   * implying freshness.
   */
  return "Prices from moments ago";
}

/**
 * The current time, as a value a component may read during render.
 *
 * `Date.now()` in render is impure and the React Compiler rejects it, which is
 * the right call: a render that reads the clock is a render that can disagree
 * with itself. Subscribing makes the reading explicit and has a second effect
 * worth having — the line re-renders as time passes, so a screen left open
 * does not keep insisting the check was a minute ago.
 *
 * The snapshot is bucketed to the interval so it is stable between ticks;
 * returning a fresh `Date.now()` on every call would loop forever. Zero on the
 * server, where there is no clock worth reading and the caller draws nothing.
 */
function useNow(intervalMs = MINUTE): number {
  const bucket = useSyncExternalStore(
    (onChange) => {
      const id = setInterval(onChange, intervalMs);
      return () => clearInterval(id);
    },
    () => Math.floor(Date.now() / intervalMs),
    () => 0,
  );
  return bucket * intervalMs;
}

/**
 * `note` is the caller's, because what happens between checks is not the same
 * on both builds and this component cannot know which it is in. It used to say
 * "sometimes in the background when Android allows" on every screen, which was
 * written before the standalone build had a background runner at all and
 * undersold it afterwards — while remaining wrong for the desktop, which has
 * no Android to speak of.
 */
export default function LastChecked({ at, note }: { at: number | null; note?: string }) {
  const now = useNow();
  // Pre-hydration there is no clock, and a relative time without one would be
  // a guess. One frame of nothing beats one frame of "just now".
  if (now === 0) return null;
  const { text, stale } = describeLastChecked(at, now);
  return (
    <p className={`text-xs ${stale ? "text-amber-500" : "text-neutral-500"}`}>
      {text}
      {note ? ". " : ""}
      <span className="text-neutral-500">{note}</span>
    </p>
  );
}

/**
 * The amber line a screen draws when its prices are not current (#33).
 *
 * Always amber, never neutral: unlike `LastChecked`, which has a fresh state
 * worth showing in grey, this component only renders at all when something is
 * degraded. `BRAND.md` gives amber to degraded data.
 */
export function PricesAsOf({ at }: { at?: number }) {
  const now = useNow();
  if (now === 0) return null;
  const text = describePricesAsOf(at, now);
  if (text === null) return null;
  return (
    <p className="text-xs text-amber-500 mb-3">
      {text}. Nothing newer reached this device, so the day&rsquo;s change is left out.
    </p>
  );
}
