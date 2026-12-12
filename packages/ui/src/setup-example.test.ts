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

describe("the wizard offers the example portfolio", () => {
  it("seeds it through the shared seeder, not its own rows", () => {
    expect(SRC).toContain("seedExamplePortfolio");
  });

  it("offers it on the step where somebody is already choosing where data comes from", () => {
    const importStep = SRC.slice(SRC.indexOf('{step === "import" &&'), SRC.indexOf('{step === "alerts" &&'));
    expect(importStep.toLowerCase()).toContain("example");
  });

  /**
   * It must not walk on to the notifications step.
   *
   * The big-moves switch arms a rule against whatever portfolio the wizard
   * just made, and resolves it against what is held at the time of each
   * check. Armed against the example, it would notify somebody about moves in
   * assets they do not own — which is worse than no alert, because they would
   * have no way to tell it was not theirs.
   *
   * The file already sets this precedent for the empty case: "Skipping the
   * import skips the notifications step too: an app with nothing in it has
   * nothing to report." An app with somebody else's holdings in it has
   * nothing to report about *you*.
   */
  it("finishes instead of offering alerts on holdings nobody owns", () => {
    const body = bodyOf("seedExample");
    expect(body).toContain("finish()");
    expect(body, "an alert armed against the example would be about assets nobody holds")
      .not.toContain('setStep("alerts")');
  });

  /** A seed needs the network for its dated rates, so it can fail. */
  it("shows the reason when seeding fails rather than carrying on", () => {
    const body = bodyOf("seedExample");
    expect(body).toContain("setError");
    expect(body).toContain("catch");
  });

  it("says it is working, like every other step does", () => {
    expect(bodyOf("seedExample")).toContain("setBusy");
  });
});
