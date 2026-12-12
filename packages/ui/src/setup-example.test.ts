import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SRC = readFileSync(new URL("./screens/SetupScreen.tsx", import.meta.url).pathname, "utf8");

/** The body of a named function declaration in the source, braces balanced. */
function bodyOf(name: string): string {
  const start = SRC.indexOf(`function ${name}(`);
  expect(start, `no function ${name} in SetupScreen`).toBeGreaterThan(-1);
  let depth = 0;
  for (let i = SRC.indexOf("{", start); i < SRC.length; i++) {
    if (SRC[i] === "{") depth++;
    else if (SRC[i] === "}" && --depth === 0) return SRC.slice(start, i + 1);
  }
  throw new Error(`unbalanced braces in ${name}`);
}

describe("the wizard offers the sample portfolio", () => {
  /**
   * The sample already existed — `sample-portfolio.ts`, reachable from More →
   * Portfolio data. It was not reachable from the wizard, which is the gap
   * this closes. A second, parallel demo portfolio was written here first and
   * removed: two features with the same purpose and nearly the same heading
   * is worse than the gap was.
   */
  it("loads the sample that already exists rather than a second one of its own", () => {
    expect(SRC).toContain("SAMPLE_PORTFOLIO_CSV");
    expect(SRC, "there must not be a parallel example portfolio")
      .not.toContain("seedExamplePortfolio");
  });

  it("goes in through the importer, as the sample was built to", () => {
    expect(bodyOf("loadSample")).toContain("importCsv");
  });

  it("offers it where somebody is already choosing where data comes from", () => {
    const importStep = SRC.slice(SRC.indexOf('{step === "import" &&'), SRC.indexOf('{step === "alerts" &&'));
    expect(importStep.toLowerCase()).toContain("sample");
  });

  /**
   * The wizard has no portfolio of the person's own yet, unlike the Portfolio
   * data screen the sample was first reached from. Leaving only the sample
   * behind would make it the thing their first real transaction lands in —
   * mixing invented cost bases with their own money in the one portfolio they
   * have, which is exactly what a separate sample exists to prevent.
   */
  it("makes the person's own portfolio too, and selects it", () => {
    const body = bodyOf("loadSample");
    expect((body.match(/createPortfolio/g) ?? []).length,
      "one for theirs, one for the sample").toBe(2);
    expect(body).toContain("setPortfolioId(mine.id)");
  });

  it("treats an empty import as a failure, as a real file would", () => {
    expect(bodyOf("loadSample")).toContain("report.imported === 0");
  });

  /**
   * It must not walk on to the notifications step. The big-moves switch arms
   * a rule resolved against whatever is held at each check; armed while the
   * sample is the only thing with holdings, it would notify somebody about
   * assets they do not own and nothing would say so.
   */
  it("finishes instead of offering alerts", () => {
    const body = bodyOf("loadSample");
    expect(body).toContain("finish()");
    expect(body).not.toContain('setStep("alerts")');
  });

  it("shows the reason when it fails rather than carrying on", () => {
    const body = bodyOf("loadSample");
    expect(body).toContain("setError");
    expect(body).toContain("catch");
    expect(body).toContain("setBusy");
  });
});

describe("the wizard says where this phone's battery setting is", () => {
  it("asks the phone which make it is", () => {
    expect(SRC).toContain("deviceMake");
  });

  it("looks the steps up rather than writing them into the screen", () => {
    expect(SRC).toContain("batteryGuidance");
  });

  /**
   * Only once Android has said the restriction applies, and only on a device.
   * In a browser there is no battery setting to find, and before Android has
   * answered it would be instructions for a problem the phone may not have.
   */
  it("shows them only when Android has said the restriction applies", () => {
    const i = SRC.indexOf("On {guidance.brand}");
    expect(i).toBeGreaterThan(-1);
    const guard = SRC.slice(SRC.lastIndexOf("{armed &&", i), i);
    expect(guard).toContain("batteryExempt === false");
    expect(guard).toContain("onDevice");
  });

  /** The labels go stale. The screen has to say so, or it is making a promise. */
  it("admits the menu names may not match", () => {
    expect(SRC).toContain("Menu names move between Android versions");
  });
});

/**
 * Issue #28: an offline load must not look like a success.
 *
 * The emulator run found that loading the sample with no network stored every
 * euro row at a zero cost basis, reported success, and could not be repaired
 * — holding values are recomputed live, so the screen looked right while the
 * stored cost was wrong, and a second load skips rows already held.
 */
describe("the sample load does not lie about an offline failure", () => {
  const wizard = SRC;
  const manager = readFileSync(
    new URL("./PortfolioManager.tsx", import.meta.url).pathname, "utf8");

  it("requires rates on both load paths, so nothing is written unpriced", () => {
    expect(bodyOf("loadSample")).toContain("requireRates: true");
    expect(manager, "More -> Portfolio data loads the same sample")
      .toContain("requireRates: true");
  });

  it("says the rates were the problem, rather than failing blankly", () => {
    for (const src of [wizard, manager]) {
      expect(src).toContain("exchange rates for their dates could not be fetched");
    }
  });

  /** A refused load must not leave the empty sample portfolio behind. */
  it("removes the portfolio it made when the load is refused", () => {
    expect(bodyOf("loadSample")).toContain("deletePortfolio");
  });
});
