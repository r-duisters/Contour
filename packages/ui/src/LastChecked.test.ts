import { describe, expect, it } from "vitest";
import { describeLastChecked, describePricesAsOf } from "./LastChecked";

const NOW = 1_700_000_000_000;

describe("describeLastChecked", () => {
  it("calls a check that never ran degraded, rather than showing nothing", () => {
    // The whole point: an app that has never checked must not look like an
    // app with nothing to report.
    expect(describeLastChecked(null, NOW)).toEqual({ text: "Not checked yet", stale: true });
  });

  it("reads in the unit a person would use", () => {
    expect(describeLastChecked(NOW - 30_000, NOW).text).toBe("Last checked just now");
    expect(describeLastChecked(NOW - 60_000, NOW).text).toBe("Last checked 1 minute ago");
    expect(describeLastChecked(NOW - 20 * 60_000, NOW).text).toBe("Last checked 20 minutes ago");
    expect(describeLastChecked(NOW - 3_600_000, NOW).text).toBe("Last checked 1 hour ago");
    expect(describeLastChecked(NOW - 3 * 3_600_000, NOW).text).toBe("Last checked 3 hours ago");
  });

  it("turns amber only past a day, because opening the app runs a check", () => {
    expect(describeLastChecked(NOW - 23 * 3_600_000, NOW).stale).toBe(false);
    expect(describeLastChecked(NOW - 25 * 3_600_000, NOW)).toEqual({
      text: "Not checked since yesterday",
      stale: true,
    });
    expect(describeLastChecked(NOW - 5 * 86_400_000, NOW).text).toBe("Not checked for 5 days");
  });
});

/**
 * Issue #33. Offline, holdings were valued from the last quote seen rather
 * than contributing zero to the total — which makes saying how old that quote
 * is part of the fix, not a nicety. The figures are real money; a person
 * reading them has to know they are not today's.
 *
 * Same ladder and same amber as `describeLastChecked` above, for the same
 * reason its comment gives: a stale figure shown without comment is
 * indistinguishable from a current one.
 */
describe("describePricesAsOf", () => {
  const NOON = Date.parse("2026-12-12T12:00:00Z");

  it("says nothing when every price is fresh", () => {
    expect(describePricesAsOf(undefined, NOON)).toBeNull();
  });

  it("counts minutes, then hours, then days", () => {
    expect(describePricesAsOf(NOON - 90_000, NOON)).toBe("Prices from 1 minute ago");
    expect(describePricesAsOf(NOON - 20 * 60_000, NOON)).toBe("Prices from 20 minutes ago");
    expect(describePricesAsOf(NOON - 3 * 3_600_000, NOON)).toBe("Prices from 3 hours ago");
    expect(describePricesAsOf(NOON - 86_400_000, NOON)).toBe("Prices from yesterday");
    expect(describePricesAsOf(NOON - 4 * 86_400_000, NOON)).toBe("Prices from 4 days ago");
  });

  /**
   * Under a minute it still says so. "Prices from just now" would be a
   * contradiction — a price under a minute old is not stale, and the caller
   * only reaches this function when the figures failed to refresh. Saying
   * "moments ago" keeps the sentence true without implying freshness.
   */
  it("does not call a stale price current, however recent", () => {
    expect(describePricesAsOf(NOON - 5_000, NOON)).toBe("Prices from moments ago");
  });

  it("uses the singular for one of anything", () => {
    expect(describePricesAsOf(NOON - 3_600_000, NOON)).toBe("Prices from 1 hour ago");
  });
});
