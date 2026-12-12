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

describe("the app says where this phone's battery setting is", () => {
  const guide = readFileSync(
    new URL("./BatteryGuidance.tsx", import.meta.url).pathname, "utf8");
  const notifications = readFileSync(
    new URL("./NotificationAccess.tsx", import.meta.url).pathname, "utf8");

  it("looks the steps up rather than writing them into a screen", () => {
    expect(guide).toContain("batteryGuidance");
    expect(guide).toContain("BATTERY_GUIDANCE_GENERIC");
  });

  it("asks the phone which phone it is", () => {
    expect(guide).toContain("deviceMake");
  });

  /**
   * Issue #31: the steps rendered in the wizard and nowhere else. The only way
   * back was More -> Set up again, whose subtitle mentions currency and
   * importing rather than notifications — so the person whose alerts had gone
   * quiet had no reason to go there, while Settings -> Notifications, where
   * they would look, carried a generic line and nothing else.
   */
  it("shows them in Settings too, not only in the wizard", () => {
    expect(SRC, "the wizard").toContain("<BatteryGuidance />");
    expect(notifications, "Settings -> Notifications").toContain("<BatteryGuidance />");
  });

  it("shows them only when Android has said the restriction applies", () => {
    expect(SRC).toContain("batteryExempt === false && onDevice && <BatteryGuidance />");
    expect(notifications).toContain("granted && exempt === false");
  });

  /**
   * The honesty the whole feature rests on: a confidently wrong path is worse
   * than none, because somebody follows it, does not find the screen, and
   * concludes the app is broken.
   */
  it("admits the menu names may not match, and that they are in English", () => {
    expect(guide).toContain("may not match exactly");
    expect(guide).toContain("in English here");
  });

  /** Numbered steps need to draw as numbered under Tailwind's preflight. */
  it("draws the steps as an ordered list that shows its numbers", () => {
    expect(guide).toContain("list-decimal");
  });
});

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
