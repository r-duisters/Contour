import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Issue #27: one selection, read the same way by every screen that shows a
 * portfolio.
 *
 * The bug was not in any one screen. Four of them each chose independently —
 * the portfolio tab from component state, Insights and Portfolio data from
 * `rows[0]`, the ledger from `list[0]` — and with a single portfolio all four
 * agreed, so it cost nothing for months. With a sample portfolio alongside
 * somebody's own they diverged: $31,240 of holdings on one tab, `Priced
 * positions 0` on another, and a switcher that reverted on every tab change
 * because nothing wrote the choice down.
 *
 * A rule this cheap to break locally is worth a test that reads the files.
 */
const read = (p: string) => readFileSync(new URL(p, import.meta.url).pathname, "utf8");

const SCREENS = {
  "the portfolio tab": "./screens/PortfolioScreen.tsx",
  "Insights": "./screens/InsightsScreen.tsx",
  "the ledger": "./screens/LedgerScreen.tsx",
  "Portfolio data": "./PortfolioManager.tsx",
  // Missed by the first pass, and it had the same `list[0]` fallback.
  "an asset's own page": "./screens/AssetScreen.tsx",
} as const;

describe("every screen that shows a portfolio uses the shared selection", () => {
  for (const [name, path] of Object.entries(SCREENS)) {
    it(`${name} goes through the shared rule`, () => {
      const src = read(path);
      expect(
        src.includes("usePortfolioSelection") || src.includes("pickPortfolio"),
        `${name} must not decide for itself which portfolio to show`,
      ).toBe(true);
    });

    /**
     * The specific shape the bug took. `rows[0]` and `list[0]` are how three
     * of these four silently ignored the person's choice.
     */
    it(`${name} does not fall back to the first portfolio on its own`, () => {
      const src = read(path);
      const naive = /(?:rows|list|portfolios)(?:\?)?\[0\]\??\.id/;
      expect(naive.test(src), `${name} still picks the first portfolio directly`).toBe(false);
    });
  }

  /**
   * The selection has to outlive the screen. A tab change unmounts it, so a
   * choice kept only in component state is gone by the time the person comes
   * back — which is exactly what the emulator run recorded.
   */
  it("persists the choice, so navigation cannot discard it", () => {
    const hook = read("./useCachedValuation.ts");
    const body = hook.slice(hook.indexOf("export function usePortfolioSelection"));
    expect(body).toContain("localStorage.setItem(KEYS.lastPortfolio");
  });

  /** Two selectors on one screen was half the complaint in #27. */
  it("Portfolio data has no second selector of its own", () => {
    expect(read("./PortfolioManager.tsx")).not.toContain("setSelectedId");
  });
});

/**
 * Reported beside #27: the confirmation said "this portfolio" while the
 * selector that chose it had scrolled away, so there was nothing on screen to
 * check against. Deleting a portfolio takes every transaction in it.
 */
describe("deleting a portfolio says which one", () => {
  const src = read("./PortfolioManager.tsx");

  it("names it, and how much is in it", () => {
    expect(src).toContain("target.name");
    expect(src).toContain("target.transactionCount");
  });

  /** Still asks, even if the name could not be resolved. */
  it("keeps a confirmation either way", () => {
    expect(src).toContain('"Delete this portfolio and all its transactions?"');
  });
});
