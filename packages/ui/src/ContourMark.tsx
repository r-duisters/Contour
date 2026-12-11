/**
 * The app's mark: a white level curve with a white rise inside it, meant to
 * sit on the brand-blue tile (`#2563eb`).
 *
 * The ring is a closed level curve — what the name "Contour" means — and the
 * line is the price rising inside it. Both are white because the blue has moved
 * from the line to the tile: the colour now carries the identity, and the mark
 * itself is one clean white shape (Direction A, #49).
 *
 * Breathing is opt-in via `breathing`. The entrance surfaces (login, setup,
 * the lock) turn it on, matching the fingerprint lock; the small top-bar mark
 * stays still, because animating a 24px tile spends GPU work on a mark too
 * small to read the motion. The animation is on a wrapper div rather than the
 * SVG: an HTML transform composites on the GPU, where scaling the SVG circle
 * directly is drawn on the CPU each frame and reads as jank.
 *
 * `breathDelayMs` holds it off. A surface where the mark *arrives* — the lock's
 * entrance, and the splash the lock cuts over — needs the mark still and fully
 * opaque until it has landed, or the breath is at an arbitrary phase on the one
 * frame that is supposed to match the picture before it. `BREATH_DELAY_MS` in
 * `lock-timing.ts` is that moment and carries the measurements. A surface where
 * the mark simply sits (login, setup, the device's first run) passes nothing
 * and breathes from mount, which is right: there is no arrival to wait for.
 *
 * This component is the bare mark. The blue tile or disc that carries it is
 * added by each consumer (top bar, login, lock), never here — so the margin
 * baked into the viewBox is margin every consumer inherits and none can undo.
 * It is set to fill 70%; see the note on the viewBox below.
 */
export default function ContourMark({
  size = 48,
  breathing = false,
  breathDelayMs = 0,
}: { size?: number; breathing?: boolean; breathDelayMs?: number }) {
  return (
    <div
      className={breathing ? "breath shrink-0" : "shrink-0"}
      style={{
        width: size,
        height: size,
        // Only when there is one, so the common case emits no inline style at
        // all. Under `prefers-reduced-motion` the animation is `none` and the
        // delay is moot, which is why it is safe to set unconditionally here.
        ...(breathing && breathDelayMs > 0 ? { animationDelay: `${breathDelayMs}ms` } : {}),
      }}
    >
      <svg
        width={size}
        height={size}
        /* The window, not the drawing, is what sets how much room the mark is
           given. The ring is 332 units across including its stroke, so a
           474-wide box fills 70% — against 65% when the box was the full 512,
           where 35% of every consumer's tile was empty margin the consumer
           could not see or override. Strokes scale with the box for free.

           `generate-icons.mjs` carries its own copy of this geometry and
           applies the same 512/474 growth. Change one, change the other. */
        viewBox="19 19 474 474"
        role="img"
        aria-label="Contour"
        className="block"
      >
        <circle cx="256" cy="256" r="160" fill="none" stroke="#ffffff" strokeWidth="12" />
        <path d="M172,302 L228,244 L280,276 L348,190" fill="none" stroke="#ffffff" strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
