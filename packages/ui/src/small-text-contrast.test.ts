import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * 11px text on `neutral-500` is 4.18:1 on #0a0a0a and on `neutral-600` is
 * 2.53:1, both under the 4.5:1 minimum (BRAND.md, "Type and numbers").
 * `neutral-400` is 7.85:1. Source scanning, like icon-buttons.test.ts.
 *
 * Both greys are banned, not only the one the app happened to use most. The
 * neutral-600 footnote was the worst-contrast small text in the app and was
 * missed by a sweep that looked for neutral-500 alone — a test naming one
 * failing token invites the next one in.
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

  it.each(["text-neutral-500", "text-neutral-600"])(
    "no text-[11px] sits on %s on the same line",
    (grey) => {
      const bad = small.filter((x) => x.l.includes(grey)).map((x) => `${x.f}:${x.n}`);
      expect(bad).toEqual([]);
    },
  );

  it("a count badge inside a neutral-500 control names its own colour", () => {
    const market = files.find((f) => f.p.endsWith("MarketsScreen.tsx"))!;
    const badges = market.lines.filter((l) => /rounded-full border border-neutral-800 px-1\.5 text-\[11px\]/.test(l));
    expect(badges.length).toBe(2);
    for (const b of badges) expect(b).toContain("text-neutral-400");
  });
});
