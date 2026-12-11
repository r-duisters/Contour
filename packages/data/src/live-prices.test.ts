import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { invalidate, peek, put } from "@/core/cache";
import { DURABLE_PREFIXES, LIVE_PRICE_PREFIXES, invalidateLivePrices } from "./live-prices";

/**
 * Source-scanning, in the idiom of `icon-buttons.test.ts`: the thing worth
 * guarding is not that today's prefixes are right but that tomorrow's key
 * cannot escape the question. A `cached()` call added next month with a new
 * prefix is unrefreshable — the gesture will never clear it — and nothing
 * about writing it would reveal that.
 */
const ROOT = join(__dirname);
const DIRS = ["sources", "services"];

function sourceFiles(): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  for (const dir of DIRS) {
    for (const name of readdirSync(join(ROOT, dir))) {
      if (!name.endsWith(".ts") || name.includes(".test.")) continue;
      out.push({ file: `${dir}/${name}`, text: readFileSync(join(ROOT, dir, name), "utf8") });
    }
  }
  return out;
}

/**
 * The literal head of every cache key in those files.
 *
 * A key is either written at the call (`cached("prices:all"`, ``cached(`chg:${…}``)
 * or assigned to a local named `key` or `widest` first, which is how the two
 * incremental stores (klines, FX) and the widest-window daily history spell
 * theirs. All three forms are read, because a form that is not read is a key
 * that is not checked — and the test below pins the naming so a fourth form
 * cannot appear without being noticed.
 */
function keyHeads(): { file: string; head: string }[] {
  const patterns = [
    /\bcached\(\s*[`"]([^`"$]+)/g,
    /\bput\(\s*[`"]([^`"$]+)/g,
    /\bconst\s+(?:key|widest)\s*=\s*[`"]([^`"$]+)/g,
  ];
  const out: { file: string; head: string }[] = [];
  for (const { file, text } of sourceFiles()) {
    for (const pattern of patterns) {
      for (const m of text.matchAll(pattern)) out.push({ file, head: m[1]! });
    }
  }
  return out;
}

const ALL_PREFIXES = [...LIVE_PRICE_PREFIXES, ...Object.keys(DURABLE_PREFIXES)];

describe("every cache key is classified live or durable", () => {
  it("found the keys at all", () => {
    // Without this the scan could silently match nothing — the way a
    // source-scanning test passes hardest.
    const heads = keyHeads();
    expect(heads.length).toBeGreaterThan(15);
    expect(new Set(heads.map((h) => h.file)).size).toBeGreaterThan(4);
  });

  it("names a prefix for each", () => {
    const unclassified = keyHeads()
      .filter(({ head }) => !ALL_PREFIXES.some((p) => head.startsWith(p)))
      .map(({ file, head }) => `${file}: ${head}`);
    // A new key belongs in one of the two lists in `live-prices.ts`. Live if a
    // refresh should fetch it again; durable, with the reason, if it is history
    // or identity rather than a quote.
    expect([...new Set(unclassified)]).toEqual([]);
  });

  it("passes its key through a local the scan reads, when it uses one", () => {
    // The scan above reads string literals plus `const key` / `const widest`.
    // A key built into any other local would be invisible to it — the test
    // would stay green while the key went unclassified — so the names are
    // pinned here rather than relied upon.
    const strays: string[] = [];
    for (const { file, text } of sourceFiles()) {
      for (const m of text.matchAll(/\b(?:cached|put)\(\s*([A-Za-z_$][\w$]*)\s*,/g)) {
        if (m[1] !== "key" && m[1] !== "widest") strays.push(`${file}: ${m[1]}`);
      }
    }
    expect([...new Set(strays)]).toEqual([]);
  });

  it("keeps the two lists disjoint", () => {
    const overlap = Object.keys(DURABLE_PREFIXES).filter((d) =>
      LIVE_PRICE_PREFIXES.some((l) => d.startsWith(l) || l.startsWith(d)),
    );
    // `index:` and `indexmeta:` are distinct on purpose, and neither may
    // swallow a durable key by being its prefix.
    expect(overlap).toEqual([]);
  });

  it("gives every durable prefix a written reason", () => {
    const bare = Object.entries(DURABLE_PREFIXES)
      .filter(([, why]) => why.trim().length < 20)
      .map(([prefix]) => prefix);
    expect(bare).toEqual([]);
  });
});

describe("invalidateLivePrices", () => {
  it("drops a quote and keeps the history beside it", () => {
    invalidate();
    put("prices:BTCUSDT", { BTCUSDT: 20_000 }, 30_000);
    put("daily:BTCUSDT:1", { BTCUSDT: 19_000 }, 300_000);
    put("usd-per:EUR", 1.1, 3_600_000);
    put("klinestore:BTCUSDT:1d", { bars: [1, 2, 3] }, 86_400_000);
    put("histdaily:BTCUSDT", { bars: [1, 2, 3] }, 900_000);
    put("series:p1:1d:EUR:abc", [{ t: 1, value: 2 }], 300_000);

    invalidateLivePrices();

    expect(peek("prices:BTCUSDT")).toBeUndefined();
    expect(peek("daily:BTCUSDT:1")).toBeUndefined();
    expect(peek("usd-per:EUR")).toBeUndefined();
    // The expensive half survives: this is what stops a refresh costing
    // hundreds of kilobytes to redraw the same line.
    expect(peek("klinestore:BTCUSDT:1d")).toEqual({ bars: [1, 2, 3] });
    expect(peek("histdaily:BTCUSDT")).toEqual({ bars: [1, 2, 3] });
    expect(peek("series:p1:1d:EUR:abc")).toEqual([{ t: 1, value: 2 }]);
  });
});
