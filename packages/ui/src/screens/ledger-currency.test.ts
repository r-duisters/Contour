import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The rows a screen formats with `money()` must already be in the currency it
 * is drawing in.
 *
 * `client.getPortfolio` is storage in, storage out: its transactions carry
 * USD prices and fees. `money()` only labels a number with the display
 * currency's sign, it never converts. So a EUR 2,500 Bitcoin buy came back as
 * 2,661.76 and was drawn as "EUR 2.661,76" on the ledger and the asset page —
 * a dollar figure wearing a euro sign, and nothing on either screen looked
 * wrong, because the sign was the only thing that said which currency it was.
 * The trade markers on the asset chart were off by the same rate, against bars
 * that had been converted all along.
 *
 * The fix lives behind the seam: `getDisplayTransactions` answers in the
 * currency it names. What this pins is that no screen goes back. A screen that
 * calls `getPortfolio` again would compile, pass its own tests and print the
 * same wrong figure, so the rule is written against the source.
 *
 * The ledger also takes its sign from the ledger's own `currency`, not the
 * valuation's, so the rows and the sign in front of them are one answer.
 */

const read = (file: string) =>
  readFileSync(new URL(`./${file}`, import.meta.url).pathname, "utf8");

const SCREENS = ["LedgerScreen.tsx", "AssetScreen.tsx", "PortfolioScreen.tsx"];

describe("transaction rows in the display currency", () => {
  it.each(SCREENS)("%s does not read the stored rows", (file) => {
    expect(read(file)).not.toMatch(/\.getPortfolio\(/);
    expect(read(file)).toMatch(/\.getDisplayTransactions\(/);
  });

  it("the ledger takes its currency sign from the ledger", () => {
    expect(read("LedgerScreen.tsx")).toMatch(/setDisplayCurrency\(\(detail\?\.currency/);
  });
});
