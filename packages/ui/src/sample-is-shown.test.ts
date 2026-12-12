import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url).pathname, "utf8");

/**
 * Issue #32: the button that promises to show the app working left your own
 * empty portfolio selected, so it landed on $0.00 and "No holdings yet" — and
 * in a currency with a large unit, on a bare W0 beside a sample holding
 * W41,401,644.
 *
 * This reverses what the code review asked for a few hours earlier. The review
 * was right that leaving the sample selected points a first real trade at a
 * portfolio of invented rows; it was wrong that hiding the sample was the
 * answer. The risk is handled where it bites, in the form that writes.
 */
describe("loading the sample shows the sample", () => {
  const wizard = read("./screens/SetupScreen.tsx");
  const manager = read("./PortfolioManager.tsx");

  it("selects it from the wizard", () => {
    expect(wizard).toContain("select(sample.id)");
  });

  it("selects it from Portfolio data too", () => {
    expect(manager).toContain("select(target.id)");
  });

  /**
   * Their own portfolio is still made. It has to be: it is where their real
   * holdings go, and the wizard is the only place that asks for its name.
   */
  it("still makes the portfolio they named", () => {
    const body = wizard.slice(wizard.indexOf("async function loadSample"));
    expect((body.slice(0, body.indexOf("\n  }")).match(/createPortfolio/g) ?? []).length).toBe(2);
  });
});

/**
 * The guard that makes the above safe, and the reason the reviewer's concern
 * does not need the sample hidden.
 */
describe("the add-transaction form says where it will write", () => {
  const form = read("./TxForm.tsx");

  it("names the destination", () => {
    expect(form).toContain("Saving to");
  });

  /** On the form, not in the sheets, so a third call site cannot forget. */
  it("asks for it as a prop rather than leaving it to each screen's markup", () => {
    expect(form).toContain("destination?: string | null");
  });

  /** An edit's row already belongs somewhere; the question does not arise. */
  it("says nothing when editing", () => {
    expect(form).toContain("destination && !editing");
  });

  it("is supplied by both screens that open the form", () => {
    expect(read("./screens/PortfolioScreen.tsx"), "the portfolio tab").toContain("destination=");
    expect(read("./screens/AssetScreen.tsx"), "an asset's page").toContain("destination=");
  });
});

/**
 * Issue #29. Everything needed already shipped — the `.breath` rule, the
 * `breathing` prop, and the loading screen using both. The wizard rendered the
 * same mark without the prop, so it sat still through all four steps.
 */
describe("the wizard's mark breathes", () => {
  const wizard = read("./screens/SetupScreen.tsx");

  it("turns the animation on", () => {
    expect(wizard).toContain("breathing");
  });

  /**
   * In phase with the loading screen that hands over to it. `setup.html`
   * renders the mark with `animation-delay: 940ms`; a different phase would
   * show as a jump across the handover, which is separated by a frame or two
   * of black.
   */
  it("keeps the handover's phase, from the shared constant", () => {
    // Not a literal 940: the splash and the lock take their delay from
    // `BREATH_DELAY_MS`, and a copy of the number would drift silently the
    // first time the entrance timing changed.
    expect(wizard).toContain("breathDelayMs={BREATH_DELAY_MS}");
    expect(read("./lock-timing.ts")).toContain("export const BREATH_DELAY_MS");
  });
});
