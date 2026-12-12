import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url).pathname, "utf8");

/**
 * The licence is not the source, and only one of them is a condition.
 *
 * `AboutSection` linked gnu.org's copy of the AGPL — the terms — and said in
 * prose that running a modified copy as a service owes its users the source.
 * It never said *where the source is*. Linking the licence text satisfies
 * nothing: AGPL-3.0 §6 requires the corresponding source to accompany the
 * object code you convey, and distributing an APK is conveying it. A person
 * handed the app had no way to find the program it was built from.
 *
 * So the repository URL is pinned here rather than left to prose. It is the
 * one piece of this screen that is a legal obligation rather than a courtesy,
 * and it travels with the binary — which is why it belongs in the app and not
 * only in `docs/privacy-policy.md` or a store listing.
 */
describe("the About section carries the source offer", () => {
  const src = read("packages/ui/src/AboutSection.tsx");

  it("links the repository the app was built from", () => {
    expect(src).toContain("https://github.com/r-duisters/Contour");
  });

  it("still links the licence it is offered under", () => {
    expect(src).toContain("https://www.gnu.org/licenses/agpl-3.0.html");
  });

  /** The version is what makes the link answer "the source for *this* build". */
  it("shows the version beside it, so the link resolves to one build", () => {
    expect(src).toContain("APP_VERSION");
  });
});

describe("the About section offers a way to report a problem", () => {
  const src = read("packages/ui/src/AboutSection.tsx");

  it("builds the link from the shared function, not by hand", () => {
    expect(src).toContain("reportProblemUrl");
  });

  /**
   * Said on the screen, because the guarantee is worth nothing if the person
   * cannot see it. The structural half is in `report-url.ts`, which has no
   * parameter a holding could travel through.
   */
  it("tells the person what the link will and will not carry", () => {
    expect(src).toContain("Nothing about your");
    expect(src.toLowerCase()).toContain("until you press submit");
  });

  it("passes it no portfolio, because there is nothing to pass", () => {
    expect(src).not.toMatch(/reportProblemUrl\([^)]*portfolio/i);
    expect(src).not.toMatch(/reportProblemUrl\([^)]*valuation/i);
  });
});

describe("the About section offers a way through for people without GitHub", () => {
  const src = read("packages/ui/src/AboutSection.tsx");

  /**
   * The spec named this dead end: a GitHub link needs an account, and most
   * testers will not have one. For them an unexplained link is a brush-off.
   */
  it("says an account is needed, rather than letting someone find out", () => {
    expect(src).toContain("an account is needed");
  });

  it("gives an address for anyone who has not got one", () => {
    expect(src).toContain("mailto:Royd891@gmail.com");
  });

  /** A channel nobody answers is worse than none, so it sets expectations. */
  it("says what a reply is worth", () => {
    expect(src).toContain("One person reads these");
  });

  /**
   * On the web there is no phone, and the copy used to say "this phone" is
   * filled in regardless.
   */
  it("does not claim to know the phone when there may not be one", () => {
    expect(src).toContain("on a\n          phone");
  });
});
