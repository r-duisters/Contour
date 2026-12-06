import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 11px text on `neutral-500` is 4.18:1 on #0a0a0a, under the 4.5:1 minimum
 * (BRAND.md, "Type and numbers"). Source scanning, like icon-buttons.test.ts.
 */
const SRC = __dirname;

function tsx(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return tsx(p);
    return p.endsWith(".tsx") ? [p] : [];
  });
}

const files = tsx(SRC).map((p) => ({ p, lines: readFileSync(p, "utf8").split("\n") }));
const small = files.flatMap((f) =>
  f.lines.map((l, i) => ({ f: f.p, n: i + 1, l })).filter((x) => /text-\[11px\]/.test(x.l) && /className/.test(x.l)),
);

describe("11px secondary text meets 4.5:1", () => {
  it("actually scanned files and found 11px sites", () => {
    expect(files.length).toBeGreaterThan(15);
    expect(small.length).toBeGreaterThan(20);
    expect(small.some((x) => /text-neutral-400/.test(x.l))).toBe(true);
  });

  it("no text-[11px] sits on text-neutral-500 on the same line", () => {
    const bad = small.filter((x) => /text-neutral-500/.test(x.l)).map((x) => `${x.f}:${x.n}`);
    expect(bad).toEqual([]);
  });

  it("a count badge inside a neutral-500 control names its own colour", () => {
    const market = files.find((f) => f.p.endsWith("MarketsScreen.tsx"))!;
    const badges = market.lines.filter((l) => /rounded-full border border-neutral-800 px-1\.5 text-\[11px\]/.test(l));
    expect(badges.length).toBe(2);
    for (const b of badges) expect(b).toContain("text-neutral-400");
  });
});
