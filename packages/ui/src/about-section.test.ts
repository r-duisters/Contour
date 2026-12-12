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
