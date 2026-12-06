/**
 * The two-tap delete, as numbers and words rather than as markup, so the
 * parts that could be got wrong are checkable without a browser.
 *
 * Deleting a transaction used to be one tap with the failure swallowed. The
 * confirmation that replaced it is only as good as its timing, and both
 * constants below look arbitrary and are not.
 */

/**
 * How long the second tap is inert after the first.
 *
 * Two taps in one place is exactly what a fat-fingered double-tap produces,
 * which is the mistake the whole edit feature exists to fix. Without this the
 * confirmation is defeated by the very person it protects: the first tap arms
 * the button and the stray second one, a few tens of milliseconds later,
 * confirms it. A deliberate second tap takes a person longer than this to
 * make; an accidental one does not. Measured against the clock at the moment
 * of the tap, not by a timer that could be late or unmounted.
 */
export const CONFIRM_ARM_DELAY_MS = 400;

/** How long "Tap again" stays offered before the button goes back to rest. */
export const CONFIRM_REVERT_MS = 5000;

/**
 * The armed label. It names the row so the second tap confirms *this* one. The
 * date is there because the quantity may be masked by privacy mode.
 */
export function armedLabel(quantityText: string, symbol: string, when: string): string {
  return `Tap again to delete ${quantityText} ${symbol} from ${when}`;
}

/** Whether a tap at `now` may confirm a button armed at `armedAt`. */
export function mayConfirm(armedAt: number | null, now: number): boolean {
  return armedAt !== null && now - armedAt >= CONFIRM_ARM_DELAY_MS;
}
