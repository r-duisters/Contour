/**
 * A ledger somebody can load to see the app work, without giving it anything.
 *
 * **Why this exists.** Contour opens empty, and the first thing it asks for is
 * a portfolio — which means the first thing it asks of a stranger is their real
 * positions. Nobody does that to evaluate an app, so what they see instead is
 * an empty screen, and an empty screen demonstrates nothing. A closed test
 * makes that concrete: twelve testers who each open the app once and find
 * nothing in it have tested nothing, and Google reads the engagement rather
 * than the opt-in.
 *
 * **It is a Delta export, deliberately**, rather than a special code path that
 * writes transactions directly. Going in through `importDelta` means the button
 * exercises the importer, the reclassifier, the duplicate check and the
 * valuation maths exactly as a real file would — so it demonstrates the feature
 * instead of bypassing it, and it cannot drift away from the format the app
 * claims to read. It is also idempotent for free: the importer skips rows the
 * portfolio already holds, so a second tap adds nothing.
 *
 * **Two currencies, and the second one is not free.** The dollar trades need no
 * exchange rate at all; the euro ones — Shell and ASML on Euronext Amsterdam —
 * have to be converted at the rate on the trade's own date, which means Binance's
 * `EURUSDT` or the ECB. With neither reachable those rows still import, but at
 * price 0 and with a warning saying so, which is the same zero-cost-basis shape
 * as a real import of a foreign holding made offline.
 *
 * That cost is paid deliberately. A portfolio priced only in dollars cannot
 * demonstrate what `attribution.ts` is for — splitting a gain into what the
 * asset did and what the exchange rate did — so a sample without a foreign
 * holding leaves one of the app's more interesting screens with nothing to say.
 * `sample-import.test.ts` pins both outcomes, priced and unpriced, so the
 * degradation is a known behaviour rather than a surprise.
 *
 * Prices are round numbers for the same reason a sample should look like one.
 *
 * **Obviously not anybody's portfolio.** Round quantities, round prices, and
 * every row says so in its own Notes column. The figures are plausible for
 * their dates so the charts and the insights screens have something honest to
 * draw, and that is the only realism intended.
 */

/** What every row of the sample says about itself, in Delta's Notes column. */
const NOTE = "Sample data, not a real holding";

/**
 * Delta's documented export shape — the same columns as
 * `samples/delta/delta-export-reference.csv`, which is the fixture
 * `parseDeltaCsv` is tested against.
 *
 * Read as a story: ten thousand dollars arrives, some of it buys two coins and
 * two shares over the following months, a dividend and a staking reward turn
 * up, and two partial sells later there is realised P&L to look at alongside
 * the unrealised kind.
 */
export const SAMPLE_PORTFOLIO_CSV = [
  "Date,Way,Base amount,Base currency (name),Base type,Quote amount,Quote currency,Exchange,Sent/Received from,Sent to,Fee amount,Fee currency (name),Broker,Notes",
  `2024-03-04 10:00:00+00:00,DEPOSIT,10000,USD,FIAT,,,,,,,,,${NOTE}`,
  `2024-03-04 10:00:00+00:00,DEPOSIT,5000,EUR,FIAT,,,,,,,,,${NOTE}`,
  `2024-03-05 10:15:00+00:00,BUY,0.05,BTC,CRYPTO,3400,USD,Binance,,,3.4,USD,,${NOTE}`,
  `2024-03-12 09:30:00+00:00,BUY,1.5,ETH,CRYPTO,5850,USD,Binance,,,5.85,USD,,${NOTE}`,
  `2024-04-02 14:30:00-04:00,BUY,12,AAPL,STOCK,2040,USD,Nasdaq,,,1,USD,,${NOTE}`,
  `2024-05-15 09:05:00+02:00,BUY,60,SHELL.AS,STOCK,1830,EUR,Euronext Amsterdam,,,2,EUR,,${NOTE}`,
  `2024-06-03 14:30:00-04:00,BUY,5,MSFT,STOCK,2075,USD,Nasdaq,,,1,USD,,${NOTE}`,
  `2024-06-03 14:30:00-04:00,BUY,16,NVDA,STOCK,1975,USD,Nasdaq,,,1,USD,,${NOTE}`,
  `2024-07-08 09:05:00+02:00,BUY,2,ASML.AS,STOCK,1900,EUR,Euronext Amsterdam,,,2,EUR,,${NOTE}`,
  `2024-08-15 14:30:00-04:00,DIVIDEND,,AAPL,STOCK,3,USD,Nasdaq,,,,,,${NOTE}`,
  `2024-09-10 11:00:00+00:00,BUY,20,SOL (Solana),CRYPTO,2700,USD,Binance,,,2.7,USD,,${NOTE}`,
  `2025-01-20 12:00:00+00:00,STAKING,0.04,ETH,CRYPTO,130,USD,Binance,,,,,,${NOTE}`,
  `2025-03-20 09:05:00+01:00,DIVIDEND,,SHELL.AS,STOCK,20,EUR,Euronext Amsterdam,,,3,EUR,,${NOTE}`,
  `2025-11-14 10:00:00+00:00,SELL,0.02,BTC,CRYPTO,1900,USD,Binance,,,1.9,USD,,${NOTE}`,
  `2026-02-10 11:00:00+00:00,SELL,8,SOL (Solana),CRYPTO,1200,USD,Binance,,,1.2,USD,,${NOTE}`,
  `2026-05-12 09:05:00+02:00,SELL,1,ASML.AS,STOCK,1480,EUR,Euronext Amsterdam,,,2,EUR,,${NOTE}`,
  `2026-09-15 14:30:00-04:00,SELL,8,NVDA,STOCK,1688,USD,Nasdaq,,,1.7,USD,,${NOTE}`,
].join("\n");

/** What to call the portfolio the sample lands in. */
export const SAMPLE_PORTFOLIO_NAME = "Sample portfolio";
