import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { heldChanges } from "./useCachedChanges";

const hit = { at: 1000, changes: { BTC: 2 } };

describe("which remembered figures a screen may draw", () => {
  it("draws the ones read for the pair being rendered", () => {
    expect(heldChanges({ id: "p1", range: "1d", hit }, "p1", "1d", 1000)).toEqual({ BTC: 2 });
  });

  it("draws nothing for another portfolio or another range", () => {
    // The hazard the blanking existed to prevent: a figure computed for one
    // window read against a different one.
    expect(heldChanges({ id: "p1", range: "1d", hit }, "p2", "1d", 1000)).toBeNull();
    expect(heldChanges({ id: "p1", range: "1d", hit }, "p1", "1w", 1000)).toBeNull();
  });

  it("draws nothing before the read has landed, and nothing when none was stored", () => {
    expect(heldChanges(null, "p1", "1d", 1000)).toBeNull();
    expect(heldChanges({ id: "p1", range: "1d", hit: null }, "p1", "1d", 1000)).toBeNull();
  });

  it("draws nothing once the figures are too old", () => {
    expect(heldChanges({ id: "p1", range: "1d", hit }, "p1", "1d", 1000 + 900_000)).toBeNull();
  });
});

const screen = readFileSync(join(__dirname, "screens/PortfolioScreen.tsx"), "utf8");
const hook = readFileSync(join(__dirname, "useCachedChanges.ts"), "utf8");

describe("when the ceiling is evaluated", () => {
  it("re-stamps on every refresh cycle rather than once per read", () => {
    // The failure this pins: stamping the age at the moment the entry was
    // read freezes it. A phone backgrounded at 17:00 and resumed at 08:00
    // offline does not unmount the screen, so the read never happens again —
    // the fetch fails, the rows fall back to the remembered figures, and
    // yesterday's day change is drawn as today's for as long as refreshes
    // keep failing. Fifteen minutes has to be measured from the attempt.
    expect(hook).not.toContain("readAt");
    expect(screen).toContain("setChangesAsOf(Date.now())");
    expect(screen).toContain("useCachedChanges(selectedId, range, changesAsOf)");
  });
});

describe("the portfolio screen's row figures", () => {
  it("no longer clears the row figures before fetching", () => {
    expect(screen).not.toContain("setAssetChanges({})");
  });

  it("draws the fresh figures, then the cached ones, then nothing", () => {
    // `{}` is a legitimate fresh answer — a portfolio with no period changes
    // available — so the fresh value is distinguished by null, not by being
    // empty. `??` is what makes that distinction; `||` would not.
    expect(screen).toContain("assetChanges ?? cachedChanges ?? {}");
  });
});
