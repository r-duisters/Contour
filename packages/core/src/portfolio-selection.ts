/**
 * Which portfolio a screen shows.
 *
 * **Why this is a function and not four `rows[0]`s.** It was four. The
 * portfolio tab had a switcher whose choice lived in component state, the
 * ledger fell back to the remembered id, and Insights and the Portfolio data
 * screen each took the first portfolio the list happened to return. With one
 * portfolio those all agree, which is why it cost nothing for months. With
 * two they do not: issue #27 recorded a sample portfolio showing $31,240 of
 * holdings on one tab while Insights reported `Priced positions 0` and the
 * ledger `COST BASIS $0.00`, because both were reading a different portfolio
 * than the one on screen. A tab change then reverted the switcher, since
 * nothing had written the choice down.
 *
 * One rule, in one place, so the four screens cannot drift apart again.
 */

/**
 * The portfolio to show, given what was last chosen and what exists now.
 *
 * `remembered` wins when it still exists. It will not always: a portfolio can
 * be deleted on another screen, or on another device, and a remembered id that
 * no longer resolves must not win — a screen would ask for a record that is
 * gone and read the 404 as "no data yet". Falling back to the first is what
 * every screen already did, and is right for the case that matters, a first
 * run with exactly one portfolio.
 *
 * `null` only when there are none, which is a real state: a fresh install
 * before the wizard has finished.
 */
export function pickPortfolio(remembered: string | null, ids: readonly string[]): string | null {
  if (remembered !== null && ids.includes(remembered)) return remembered;
  return ids[0] ?? null;
}
