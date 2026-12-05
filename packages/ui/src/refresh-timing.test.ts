import { describe, expect, it } from "vitest";
import { RESUME_AFTER_MS, shouldRefreshOnReturn } from "./refresh-timing";

const NOW = 1_700_000_000_000;

describe("refreshing when the app comes back", () => {
  it("does nothing when it was never away", () => {
    // The event also fires on the way out, and on tab changes that never hid
    // anything. Refetching then spends a request to learn what is on screen.
    expect(shouldRefreshOnReturn(null, NOW)).toBe(false);
  });

  it("ignores a glance at another app", () => {
    // Answering a message and coming straight back is not a reason to ask
    // Binance and Yahoo for every holding again — and on a phone every check
    // names the tickers held.
    expect(shouldRefreshOnReturn(NOW - 2_000, NOW)).toBe(false);
    expect(shouldRefreshOnReturn(NOW - 30_000, NOW)).toBe(false);
  });

  it("refreshes after a real absence", () => {
    expect(shouldRefreshOnReturn(NOW - RESUME_AFTER_MS, NOW)).toBe(true);
    expect(shouldRefreshOnReturn(NOW - 3_600_000, NOW)).toBe(true);
  });

  it("survives a clock that went backwards", () => {
    // A device that corrected its clock mid-session would otherwise compute a
    // negative absence and silently stop refreshing on resume for good.
    expect(shouldRefreshOnReturn(NOW + 60_000, NOW)).toBe(false);
  });
});
