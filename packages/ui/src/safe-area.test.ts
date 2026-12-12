import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Every page shell keeps clear of the system bars.
 *
 * The device build draws edge to edge — the WebView's viewport is the whole
 * screen — so the page's own chrome is what has to keep off the status bar and
 * the navigation bar. That padding lives in one place,
 * `apps/mobile/src/app/layout.tsx`'s `<body>`, and this asserts it is still
 * there: it covers the screens *and* the two full-screen states
 * `providers.tsx` renders instead of them, while leaving `position: fixed`
 * overlays alone, which is correct because `BiometricLock`,
 * `TradingBackdrop` and `TabBar` are meant to span the screen.
 *
 * The shells then have to subtract **both** insets from their own minimum
 * height, which is the part that is not obvious. `min-h-screen` is `100vh`,
 * and once the viewport is the screen `100vh` is the *whole* screen — so a
 * `min-h-screen` shell inside a body padded top and bottom is a full screen
 * tall *between* the paddings, and a page with less content than that gains
 * both insets as dead scroll.
 *
 * Both, not just the top: that was measured, not reasoned. Modelling the real
 * structure — body padded by 43px and 48px, the layout's `pb-20` spacer, a
 * short page — gives 128px of dead scroll subtracting only the top and 80px
 * subtracting both. 80px is the `pb-20` spacer itself, which is what the page
 * has today, so subtracting both insets is the expression under which the
 * insets contribute no scroll at all.
 *
 * It costs nothing anywhere the insets are zero, which is every browser:
 * `calc(100dvh - 0px - 0px)` is `100dvh`. That is why `apps/web` renders
 * these same files unchanged.
 *
 * Why `dvh` rather than `vh`: they are the same number here (both are the
 * screen once the viewport is the screen), and `dvh` is the one that stays
 * right if a future shell is ever measured against a viewport the browser
 * shrinks.
 *
 * A source scan rather than a rendering test because this repository has no
 * component test stack — no `@testing-library`, no jsdom — and because the
 * failure this guards against is a shell being added or edited without the
 * token, which is a fact about the source. `page-shell.test.ts` guards the
 * column width the same way, for the same reason.
 */

const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url).pathname, "utf8");

/** The one spelling, so nine files cannot disagree about it. */
const SHELL_MIN_H = "min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))]";

/**
 * Every `<main>` the device renders.
 *
 * The seven shared screens plus the two pages `apps/mobile` keeps to itself.
 * `apps/web`'s own settings, alerts, backtest and more pages are deliberately
 * absent: they are never rendered on a device, their insets are always zero,
 * and changing them would be noise in a diff about a phone.
 */
const SHELLS = [
  "packages/ui/src/screens/PortfolioScreen.tsx",
  "packages/ui/src/screens/InsightsScreen.tsx",
  "packages/ui/src/screens/AssetScreen.tsx",
  "packages/ui/src/screens/LedgerScreen.tsx",
  "packages/ui/src/screens/MarketsScreen.tsx",
  "packages/ui/src/screens/IndexScreen.tsx",
  "packages/ui/src/screens/SettingsScreen.tsx",
  "apps/mobile/src/app/more/page.tsx",
  "apps/mobile/src/app/alerts/page.tsx",
];

describe("the page shells leave room for the system bars", () => {
  it.each(SHELLS)("%s subtracts the top inset from its shell height", (file) => {
    expect(read(file), `${file} does not use ${SHELL_MIN_H} for its shell height`)
      .toContain(SHELL_MIN_H);
  });

  /**
   * The old spelling, asserted gone rather than merely superseded.
   *
   * Both can sit in one className — Tailwind would apply whichever came last —
   * so finding the new token is not evidence the old one left. Scoped to
   * `<main>` because a nested element may legitimately want a full screen.
   */
  it.each(SHELLS)("%s has no bare min-h-screen left on a <main>", (file) => {
    const source = read(file);
    for (const m of source.matchAll(/<main[^>]*className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) {
      expect(m[1] ?? m[2], `${file} still has min-h-screen on a <main> shell`)
        .not.toMatch(/\bmin-h-screen\b/);
    }
  });

  it("the device body pads both insets", () => {
    const body = /<body\s+className="([^"]*)"/.exec(read("apps/mobile/src/app/layout.tsx"))?.[1];
    expect(body, "apps/mobile's <body> has lost its className").toBeTruthy();
    expect(body, "content would draw under the status bar").toContain("pt-[env(safe-area-inset-top)]");
    expect(body, "content would draw under the navigation bar").toContain("pb-[env(safe-area-inset-bottom)]");
  });
});

/**
 * Nothing the device renders may size itself to the raw screen.
 *
 * The list above is hand written, and the `min-h-screen` ban in it is scoped
 * to `<main>`. Both of those exemptions let a real bug through:
 * `SetupScreen.tsx` sizes its own wrapper `div` — not a `<main>` — and is not
 * a page shell, so neither assertion looked at it. On a fresh install at
 * insets 43/48 it stood 91px taller than the body it sits in, scrolled on
 * every step of the wizard, and centred its mark 42px *below* where Android's
 * splash had just drawn it — twice the step this whole change exists to
 * remove, on the one launch a new person is most likely to be watching.
 *
 * So this scan replaces the judgement about which files matter with a rule:
 * inside `packages/ui/src` and `apps/mobile/src`, `100vh` is never the right
 * height, because the body those files render into is inset on all four
 * sides. `apps/web`'s own pages are deliberately not scanned — a browser
 * reports no insets and manages its own chrome.
 */
describe("nothing the device renders measures the raw screen", () => {
  const ROOTS = ["packages/ui/src", "apps/mobile/src"];

  /** Tailwind's `h-screen`/`min-h-screen`, and a hand-written `100vh`. */
  const BANNED = /\b(?:min-)?h-screen\b|height:\s*100vh/;

  function sources(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(new URL(`../../../${dir}`, import.meta.url).pathname, { withFileTypes: true })) {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(path);
      }
    };
    ROOTS.forEach(walk);
    return out;
  }

  it("finds files to check at all", () => {
    expect(sources().length).toBeGreaterThan(40);
  });

  it("never sizes an element to the full screen", () => {
    const offenders = sources().filter((f) => BANNED.test(read(f)));
    expect(offenders, `these measure the screen rather than the usable area: ${offenders.join(", ")}`)
      .toEqual([]);
  });

  /**
   * The exception, asserted as one: the shells' `md:` height is allowed its
   * `100vh` because `md` is a width no phone reaches in portrait, and the
   * desktop it does describe has no insets. Pinned so the regex above is not
   * quietly widened to permit the portrait case too.
   */
  it("allows 100vh only behind the md: breakpoint", () => {
    const shell = read("packages/ui/src/screens/PortfolioScreen.tsx");
    expect(shell).toContain("md:min-h-[calc(100vh-3.5rem)]");
  });
});
