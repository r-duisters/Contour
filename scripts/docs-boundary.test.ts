import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

/**
 * What `docs/` publishes, and why a list is not enough on its own.
 *
 * This repository is public. Until 2026-12-13 `docs/` carried 53 tracked
 * files, of which 42 were working material: 29 superpowers plans and specs,
 * the Play listing copy, the launch steps, a capture brief, a storyboard, the
 * store graphics, a design audit, a security testing plan and a design
 * exploration written that afternoon. None of it was published because anybody
 * decided it should be. It was published because the repository went public
 * whole and `docs/` was inside it, and two of those files had been carrying
 * launch logistics and a company registration identifier in the open for
 * months as a result.
 *
 * `.gitignore` now keeps `docs/internal/` and `docs/superpowers/` out, which
 * handles the documents that exist. It cannot handle the next one. An agent or
 * a person writing `docs/new-thing.md` lands outside both ignored trees, and
 * `git add -A` publishes it with no step in between that asks whether a
 * stranger should read it. That is the failure this test exists for, and it is
 * the same failure in a new place: not a rule nobody wrote down, but a rule
 * with no mechanism behind it.
 *
 * So the public set is enumerated here with a reason per entry, and the reason
 * is the mechanism. Adding a file to `docs/` means adding it below and writing
 * why a stranger needs it — and most candidates do not survive being asked.
 * The question to answer is not "is this useful?" but "would somebody cloning
 * Contour be worse off without it?"
 *
 * `git ls-files` is read rather than the filesystem, because what is at issue
 * is what is *published*, not what exists on a disk.
 */

/** Every file `docs/` publishes, and why it is not internal. */
const PUBLIC_DOCS: Record<string, string> = {
  "docs/privacy-policy.md":
    "Google Play requires a reachable privacy-policy URL, and this is it. Not optional.",
  "docs/alerts-scheduler.md":
    "Wiring /api/cron/evaluate to a timer is a thing a self-hoster has to do, and the route is stateless so the how is not obvious from it.",
  "docs/android-launch.md":
    "The four times the mark is drawn on a cold start, measured off screen recordings. Not derivable from the code, and a contributor touching an icon or the splash will get it wrong without this.",
  "docs/asset-logos.md":
    "Why a held asset's logo is fetched once rather than bundled: CoinGecko forbids redistribution and parqet grants nothing. A licence argument a contributor must not undo by accident.",
  "docs/security-review-2026-08-30.md":
    "The full egress list. It is the evidence behind the privacy claims in the README and the store listing, and a privacy claim without its evidence is worth less than nothing.",
  "docs/brand/contour-mark.svg":
    "The mark itself, drawn in the README's header. A reader cloning this sees the project's own identity rather than a missing image.",
  "docs/screenshots/portfolio.png":
    "Holdings, valuation and the history chart. The README embeds it, and it is the screen that shows what the app is.",
  "docs/screenshots/markets.png":
    "The movers board. The README embeds it, and it is the half of the app a reader would not guess a portfolio tracker has.",
  "docs/screenshots/insights.png":
    "Benchmarks, contributors and concentration. The README embeds it as the evidence that the insights are real rather than claimed.",
  "docs/screenshots/ledger.png":
    "Every transaction in the display currency. The README embeds it, and it is what somebody evaluating an importer wants to see.",
  "docs/screenshots/asset.png":
    "One asset, held or not. The README embeds it to show the background panel works without a holding, which Markets depends on.",
};

const tracked = (): string[] =>
  execFileSync("git", ["ls-files", "docs/"], {
    cwd: new URL("..", import.meta.url).pathname,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);

describe("what docs/ publishes", () => {
  /*
   * The test that matters. A new tracked file under `docs/` fails here, and the
   * fix is one of two things: move it to `docs/internal/`, or add it above with
   * the reason a stranger needs it. Never widen the rule to make the test pass.
   */
  it("publishes nothing that has not been argued for", () => {
    const unexplained = tracked().filter((f) => !(f in PUBLIC_DOCS));
    expect(
      unexplained,
      `tracked under docs/ with no stated reason to be public.\n` +
        `Move it to docs/internal/ (the default for anything written while working),\n` +
        `or add it to PUBLIC_DOCS in this file with why somebody cloning Contour needs it.`,
    ).toEqual([]);
  });

  /*
   * The other direction. An entry whose file is gone is a reason nobody is
   * acting on any more, and a stale allowlist is how the next real entry hides.
   */
  it("lists nothing that is no longer there", () => {
    const now = new Set(tracked());
    expect(
      Object.keys(PUBLIC_DOCS).filter((f) => !now.has(f)),
      "allowlisted but not tracked — delete the entry",
    ).toEqual([]);
  });

  /* A reason has to be a reason, not a word. */
  it("gives each a reason somebody can disagree with", () => {
    const thin = Object.entries(PUBLIC_DOCS)
      .filter(([, why]) => why.trim().length < 25)
      .map(([f]) => f);
    expect(thin, "reason too short to be one").toEqual([]);
  });

  /*
   * Guards the guard. If `git ls-files` stops returning anything the first
   * test passes vacuously and this boundary quietly stops existing.
   */
  it("is actually reading the repository", () => {
    expect(tracked().length).toBeGreaterThan(5);
  });
});
