import { describe, expect, it } from "vitest";
import { pickPortfolio } from "./portfolio-selection";

/**
 * Issue #27: four screens each chose a portfolio their own way, so the one on
 * screen and the one being read were not the same portfolio.
 */
describe("choosing which portfolio to show", () => {
  it("shows the one last chosen", () => {
    expect(pickPortfolio("b", ["a", "b", "c"])).toBe("b");
  });

  it("shows the first when nothing has been chosen yet", () => {
    expect(pickPortfolio(null, ["a", "b"])).toBe("a");
  });

  /**
   * The case that makes this a function rather than `remembered ?? rows[0]`.
   * A deleted portfolio stays in storage until something overwrites it, and
   * asking for a record that is gone reads back as "no data yet" rather than
   * as an error — which is exactly how a wrong figure reaches a screen.
   */
  it("does not show one that has since been deleted", () => {
    expect(pickPortfolio("gone", ["a", "b"])).toBe("a");
  });

  it("has nothing to show on a fresh install", () => {
    expect(pickPortfolio(null, [])).toBeNull();
    expect(pickPortfolio("stale", [])).toBeNull();
  });

  /** Order is the caller's; this must not sort, filter or dedupe it. */
  it("takes the list exactly as given", () => {
    expect(pickPortfolio(null, ["z", "a"])).toBe("z");
  });
});
