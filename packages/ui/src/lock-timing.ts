/**
 * How long the app's own screen stays up before the system's fingerprint
 * sheet covers it.
 *
 * Pure, and in its own module, because there is no component test stack in
 * this repository — no `@testing-library`, no jsdom — and the native path
 * cannot be exercised anywhere but a phone. Keeping the arithmetic here means
 * at least the timing rule is checked by something other than a person
 * watching a launch animation.
 */

/**
 * The entrance, as three numbers that add up — and one that is gone.
 *
 * The mark used to travel. Android's splash leaves it at the screen's centre,
 * the lock wanted it at 14vh, and 900ms of easing carried it between the two.
 * That is no longer what happens: the mark's resting place *is* the centre
 * Android gave it, so there is nothing to carry and nothing that can be
 * carried wrongly. What arrives instead is the world around it — the backdrop
 * fading up, and the disc brightening with it, as one movement rather than two
 * events in a row.
 *
 * The entrance is therefore the hold plus the ground, and the splash is not a
 * number of its own: it *is* that sum. The movement can never overrun the
 * prompt and can never finish early enough to leave a dead pause.
 *
 * What this bought, beyond removing a jump nobody could have seen coming from
 * the code: the whole entrance is over at 740ms instead of 1,120ms, so the
 * fingerprint sheet is asked for a third of a second sooner on every cold
 * start.
 */

/**
 * The canvas Android scales a splash icon's visible content to fill, in dp.
 *
 * Derived from three measured builds, not from documentation: a disc filling
 * its viewport rendered at 188dp, the same disc at 89% of its viewport also
 * rendered at 188dp, and a disc at 59% behind an opaque circle filling the
 * viewport rendered at 172dp. One rule fits all three — the visible content is
 * scaled to fill 288dp and then masked to the inner 192.
 *
 * Which is why `contour_splash_icon.xml` carries an invisible ground circle:
 * it makes the visible content the whole file, so the disc keeps the fraction
 * it declares. Without it the disc is its own content, fills 288, and no
 * declared size has any effect at all.
 */
export const SPLASH_ICON_CANVAS_DP = 288;

/** The disc's diameter at rest, which is `BRAND.md`'s size and `MarkTile`'s. */
export const LOCK_DISC_PX = 112;

/**
 * The disc the app's own splash draws — the same one, at the same size, as the
 * lock screen's.
 *
 * The launch used to show the mark at 188dp and then shrink it by two fifths
 * on arrival, because that was the only size the system splash could be
 * persuaded to draw. It can be persuaded now, so there is nothing left to
 * shrink — and nothing left to move either. The launch window, this screen and
 * the fingerprint prompt draw one disc, at one size, in one place.
 */
export const SPLASH_DISC_PX = LOCK_DISC_PX;

/** A moment held still first, so the splash reads as a splash and not as a start gun. */
export const HOLD_MS = 220;

/**
 * How long the market takes to arrive behind the mark.
 *
 * The backdrop's fade, which was a bare 520 in the component and is the
 * entrance's whole length now that nothing travels.
 *
 * Raised from 520 on a device. The ground it fades over is the same near-black
 * the splash was already showing, so almost nothing about this fade is the
 * ground: what actually appears is the blue wash in the upper middle and the
 * faint line under it. At 520ms, starting from an unpredictable moment, that
 * read as the background *changing colour* rather than as light arriving. The
 * entrance is still shorter than the travelling one it replaced — 940ms
 * against 1,120ms — so this is paid for out of what removing the travel
 * returned, not added to the launch.
 */
export const GROUND_MS = 720;

/**
 * The disc's one beat of extra light, as the ground comes up behind it.
 *
 * Deliberately shorter than `GROUND_MS`, and starting at the same moment — the
 * bloom has to finish inside the ground's arrival or it reads as a third event
 * after it, which is the thing this entrance was chosen over. The first build
 * of this got that wrong in a way the arithmetic could not see: the duration
 * was inside the ground's, but the ground's clock started when the biometry
 * check returned and the bloom's started at mount, so on a device the bloom
 * peaked *after* the wash had finished arriving and read as a flash of its
 * own. Both hang off `HOLD_MS` now, and a test reads the source to keep them
 * there.
 *
 * It is also quieter than it was. 120px of glow at 95% was the brightest thing
 * in the launch by a distance, which at this speed is one event too many. It is drawn as the opacity of a second glow
 * behind the disc rather than by animating the disc's own `box-shadow`: a
 * shadow repaints on the CPU every frame, and the first second of a cold start
 * is the worst moment in the app's life to ask for that. `ContourMark` makes
 * the same argument about its breath.
 */
export const BLOOM_MS = 420;

/** The name, arriving only once the world has. */
export const TITLE_MS = 560;

/**
 * The moment the entrance is over, which three things are hung on: the title's
 * fade, the breath, and the request for the fingerprint sheet.
 *
 * One name for it, because the arithmetic was written out three times and the
 * three readers have to agree. They are not three coincidences — they are one
 * event with three consequences, and a change to the entrance has to move all
 * of them or none.
 */
export const ARRIVAL_MS = HOLD_MS + GROUND_MS;

/**
 * The easing of the entrance, as a CSS timing function.
 *
 * Eased in as well as out. Whatever moves here, the screen is already still
 * when it starts — it has been the splash for a moment — so a curve that
 * begins at full speed reads as a jump. This one leaves slowly, covers the
 * middle, and settles. It eased the travel; it eases the ground now.
 */
export const ENTRANCE_EASE = "cubic-bezier(0.45, 0, 0.15, 1)";

/** When the name begins to fade in: the moment the mark has arrived. */
export const TITLE_DELAY_MS = ARRIVAL_MS;

/**
 * When the mark may start breathing: once it has stopped moving, and not
 * before.
 *
 * `breathe` is a 2.6s loop that takes the mark to 1.09 scale and 0.72 opacity
 * at its midpoint, and it used to start when the component mounted — the same
 * instant the entrance's clock started. Two clocks ran together and never
 * looked at each other, so the frame the entrance treated as its full stop
 * landed wherever the breath happened to be: when the entrance ended at
 * 1,120ms that was 86% of the way into the breath's first half, about 1.086
 * scale and 0.73 opacity — the dimmest, largest frame the mark has, deflating
 * under the title as it faded in. Nothing chose that frame, and at 740ms
 * nothing would choose the new one either.
 *
 * Delaying it to the arrival buys a second thing for free. `docs/android-launch.md`
 * says the handover from Android's splash is invisible because it is "a cut
 * between identical frames" — true only while the breath is at its first frame,
 * `scale(1) opacity(1)`, which is the one that matches the system's static
 * icon. A splash released late (a slow first paint, or the 2.5s cap) used to cut
 * into a mark mid-breath. Now there is nothing to cut into for the whole of the
 * entrance.
 */
export const BREATH_DELAY_MS = ARRIVAL_MS;

/**
 * How long the app's own screen is owed before the prompt is *requested*.
 *
 * Derived, not chosen: the hold plus the ground — the moment the entrance is
 * over. It used to also wait out the title fade and a beat of rest before
 * asking, and only then did the system sheet spend its own quarter second
 * sliding up: ~800ms of finished animation admired in silence, every cold
 * start. Now the request goes out as the entrance lands and the title fades in
 * *while* the sheet rises.
 *
 * The invariant it guards is the same one, with less to guard: nothing can be
 * half-arrived when the sheet appears, because the whole arrival is inside the
 * sum. It is 380ms shorter than the travelling entrance it replaced, and that
 * is 380ms sooner that a thumb can do anything.
 */
export const MIN_SPLASH_MS = ARRIVAL_MS;

/**
 * The wait that is actually served, given what the person has asked for.
 *
 * `MIN_SPLASH_MS` buys two things: the sheet cannot cover an entrance still
 * arriving, and the app says who it is before the system takes the screen.
 * Under `prefers-reduced-motion` the first is vacuous — `.lock-anim` and
 * `.breath` are both `animation: none`, so nothing is arriving — and the full
 * delay was a person looking at a finished, static screen. None of the motion,
 * all of the cost.
 *
 * What is left is the second reason, and `HOLD_MS` is already the project's
 * number for it: the beat that makes a splash read as a splash rather than a
 * start gun. So the reduced floor is that beat, not a new constant and not
 * zero — at zero the sheet can arrive in the same breath as the first paint,
 * which is the black flash the delay was introduced to stop.
 */
export function splashFloor(reducedMotion: boolean): number {
  return reducedMotion ? HOLD_MS : MIN_SPLASH_MS;
}

/**
 * Milliseconds still owed to the splash, given when it started.
 *
 * The wait is measured from the moment the lock mounted, not from the moment
 * the biometry check returned — so a slow device that already spent a second
 * deciding does not then spend another one waiting. On a fast device the check
 * resolves almost immediately and nearly the whole second is still owed.
 *
 * A negative elapsed time means the clock moved backwards under us (a manual
 * change, an NTP correction). That is not a reason to skip the splash, so the
 * full delay is owed rather than none of it.
 */
export function remainingSplash(startedAt: number, now: number, min = MIN_SPLASH_MS): number {
  const elapsed = now - startedAt;
  if (!Number.isFinite(elapsed) || elapsed < 0) return min;
  return Math.max(0, min - elapsed);
}
