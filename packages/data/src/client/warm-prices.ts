import type { RangeKey } from "@/core/ranges";
import type { DataClient } from "./data-client";

/**
 * Ask for the figures the portfolio screen is about to ask for, so that by
 * the time it opens they are already answered.
 *
 * Its only product is a warm cache. Every result is discarded: the screen
 * makes its own calls when it mounts, and those are what it draws — this just
 * means they resolve from `cached()` instead of from the network. A warm that
 * does not produce that cache hit is decoration, and
 * `apps/mobile/src/lib/local-client.test.ts` is where that is checked rather
 * than assumed.
 *
 * **A free function, not a `DataClient` method, on purpose.** A method would
 * need a case in `client-contract.ts` and would oblige every implementation to
 * have one — binding the web build, which has a server and no lock, to a
 * capability it does not want. Nothing here is platform-specific: it is two
 * calls through the interface, and the device is simply the only caller with a
 * reason to make them early.
 *
 * **It never rejects.** The device calls this during the launch, before the
 * person has authenticated, and an unhandled rejection there is the one way a
 * warm could cost a cold start. `allSettled` is what makes that true, and it
 * also keeps one leg's failure from cancelling the other: on a flaky
 * connection, half a warm is worth having.
 *
 * The caller passes the portfolio and range rather than reading them from
 * storage, because this package has no `localStorage` on a device and its
 * layer tests forbid reaching for one. `apps/mobile/src/app/providers.tsx`
 * reads the remembered range and takes the portfolio from `warmTarget`.
 */
export async function warmPrices(
  client: DataClient, portfolioId: string, range: RangeKey,
): Promise<void> {
  await Promise.allSettled([
    client.getValuation(portfolioId),
    client.getChanges(portfolioId, range),
  ]);
}

/**
 * Which portfolio to warm: the one the portfolio screen will open.
 *
 * It has to be this and not the remembered one. `PortfolioScreen` selects
 * `rows[0]` and never consults `KEYS.lastPortfolio` — only the ledger and the
 * asset screens do — so warming the remembered portfolio on an install with
 * more than one fetches a holding set the screen will not ask for. The
 * valuation's cache is keyed by the exact set of symbols, so that is a clean
 * miss: the screen still fills in, and the other portfolio's tickers were
 * named to Binance and Yahoo, before the person authenticated, for nothing.
 *
 * Both stores list in `createdAt` order, so "first" is stable across a
 * launch. If the screen's own rule ever changes, this is the other half of
 * that change.
 */
export function warmTarget(portfolios: readonly { id: string }[]): string | null {
  return portfolios[0]?.id ?? null;
}
