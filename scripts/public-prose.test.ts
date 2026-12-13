import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The punctuation budget on prose a stranger reads.
 *
 * On 2026-12-13 Roy read the README and recognised it as machine-written. The
 * measurable reason was the em dash: 37 of them across about 2,700 words of
 * prose, against a budget of one per five hundred that the unslop skill sets.
 * Seven were a single template, `- **Label** — description`, which is the most
 * recognisable list shape there is.
 *
 * Fixing it once fixes one file on one day. The dash arrives one sentence at a
 * time, each one defensible on its own, and nothing counts them — which is how
 * thirty-seven accumulated in a file that was edited constantly and read
 * carefully. So the count is recorded here per file and the test fails when it
 * rises.
 *
 * **The budgets differ by room, and deliberately.** The unslop skill's register
 * table relaxes the dash rule for technical documentation and keeps it strict
 * for prose that persuades. CLAUDE.md, BRAND.md and the engineering notes under
 * `docs/` are written for whoever maintains this, and their dashes mostly join
 * a term to its definition, which is what the relaxation is for. Rewriting them
 * would be churn across ten thousand words to serve a rule their register does
 * not impose. They are pinned at their current counts so they cannot get worse,
 * not so they get rewritten.
 *
 * The README is the other case. It is the first thing a stranger reads, it is
 * the only one of these files written to convince anybody of anything, and it
 * is at zero. It stays at zero.
 *
 * A falling count fails too, and that is on purpose: it is the rule
 * `scripts/lint-budget.mjs` already works under. Good news nobody records stops
 * the number meaning anything, and the next regression then hides in the slack.
 * When a rewrite lowers one, lower it here in the same commit.
 */

/** Em dashes in prose, per file. Tables and code blocks are not prose. */
const EM_DASH_BUDGET: Record<string, number> = {
  // Strict. The front door, and the only file here meant to convince.
  "README.md": 0,

  // Technical documentation. Pinned against drift, not queued for a rewrite.
  "AGENTS.md": 1,
  "CLAUDE.md": 66,
  "BRAND.md": 110,
  "docs/android-launch.md": 49,
  "docs/security-review-2026-08-30.md": 28,
  "docs/asset-logos.md": 13,
  "docs/alerts-scheduler.md": 13,

  /*
   * Read by strangers and by a Play reviewer, so this one belongs with the
   * README rather than with the engineering notes, and 22 dashes in 921 words
   * is the worst rate in the repository. Left alone for now because nobody
   * asked for it and a privacy policy is a document whose wording should change
   * on purpose; recorded so the choice stays visible.
   */
  "docs/privacy-policy.md": 22,
};

const root = new URL("..", import.meta.url).pathname;

const tracked = (): string[] =>
  execFileSync("git", ["ls-files", "*.md"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter((f) => f && !f.startsWith("samples/"));

/** What a reader reads: not fenced code, and not table cells. */
const prose = (file: string): string =>
  readFileSync(root + file, "utf8")
    .replace(/```[\s\S]*?```/g, "")
    .split("\n")
    .filter((l) => !l.trimStart().startsWith("|"))
    .join("\n");

describe("the prose a stranger reads", () => {
  it("keeps every file inside its em-dash budget", () => {
    const over = Object.entries(EM_DASH_BUDGET)
      .map(([f, budget]) => ({ f, budget, found: (prose(f).match(/—/g) ?? []).length }))
      .filter(({ budget, found }) => found > budget)
      .map(({ f, budget, found }) => `${f}: ${found} em dashes, budget ${budget}`);

    expect(
      over,
      "An em dash reads as machine-written, and these rose.\n" +
        "Replace each with a comma, a colon, a semicolon or a full stop.\n" +
        "Never raise the budget to make this pass: the budget is the point.",
    ).toEqual([]);
  });

  it("records a count that has come down", () => {
    const stale = Object.entries(EM_DASH_BUDGET)
      .map(([f, budget]) => ({ f, budget, found: (prose(f).match(/—/g) ?? []).length }))
      .filter(({ budget, found }) => found < budget)
      .map(({ f, budget, found }) => `${f}: now ${found}, budget still ${budget} — lower it`);

    expect(stale, "good news that is not recorded stops the number meaning anything").toEqual([]);
  });

  /*
   * The stale-reference bug, caught mechanically. On 2026-12-13 the README's
   * Documentation section still listed carried-forward.md and play-release.md
   * as things `docs/` holds, hours after both moved to `docs/internal/` and
   * left the published tree. A reader would have followed them to a 404.
   */
  it("names no document the repository does not publish", () => {
    const published = new Set(
      execFileSync("git", ["ls-files", "docs/"], { cwd: root, encoding: "utf8" })
        .split("\n")
        .filter(Boolean)
        .map((f) => f.replace(/^docs\//, "")),
    );
    const named = [...prose("README.md").matchAll(/`([a-z0-9-]+\.md)`/g)].map((m) => m[1]!);
    const missing = [...new Set(named)].filter((f) => !published.has(f));

    expect(
      missing,
      "named in the README but not published under docs/.\n" +
        "Either it moved to docs/internal/ and the README should stop naming it,\n" +
        "or it should be published and argued for in scripts/docs-boundary.test.ts.",
    ).toEqual([]);
  });

  /* Guards the guard: a budget keyed to a file that no longer exists is not a budget. */
  it("budgets only files that are tracked", () => {
    const now = new Set(tracked());
    expect(
      Object.keys(EM_DASH_BUDGET).filter((f) => !now.has(f)),
      "budgeted but not tracked — delete the entry",
    ).toEqual([]);
  });

  it("budgets every tracked file, so a new one cannot arrive unmeasured", () => {
    expect(
      tracked().filter((f) => !(f in EM_DASH_BUDGET)),
      "a new public markdown file with no budget — add it with its current count",
    ).toEqual([]);
  });
});
